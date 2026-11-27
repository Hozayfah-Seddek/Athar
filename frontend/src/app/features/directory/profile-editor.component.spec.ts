import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProfileEditorComponent } from './profile-editor.component';

function setXsrfCookie(val: string | null): void {
  document.cookie = val
    ? `XSRF-TOKEN=${encodeURIComponent(val)}; path=/`
    : 'XSRF-TOKEN=; Max-Age=0; path=/';
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('ProfileEditorComponent', () => {
  let fixture: ComponentFixture<ProfileEditorComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    setXsrfCookie(null);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ProfileEditorComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileEditorComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    for (const req of httpMock.match('/api/public/domains')) {
      req.flush([
        { id: 'd1', nameAr: 'تصميم الرحلات', nameEn: 'Journey Design', category: 'تجربة العميل', active: true, sortOrder: 1 },
      ]);
    }
  });

  afterEach(() => {
    setXsrfCookie(null);
    httpMock?.verify();
  });

  it('keeps editor and save unavailable after failed load and enables them after retry succeeds', async () => {
    const root = fixture.nativeElement as HTMLElement;

    httpMock.expectOne('/api/member/profile').flush('Error', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('تعذر تحميل بيانات ملفك.');
    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('#dir-bio')).toBeNull();
    expect(root.querySelector('button[type="submit"]')).toBeNull();

    const retryBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('إعادة المحاولة'),
    ) as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();

    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne('/api/member/profile').flush({
      bioAr: 'مستشارة تجربة العميل',
      specialties: ['تصميم الرحلة'],
      showInDirectory: true,
      speakerAvailable: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('form')).toBeTruthy();
    expect((root.querySelector('#dir-bio') as HTMLTextAreaElement).value).toBe('مستشارة تجربة العميل');
    expect((root.querySelector('#dir-specs') as HTMLInputElement).value).toBe('تصميم الرحلة');
    expect((root.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('disables all editable controls during ensureCsrf and PUT, then re-enables them after settle', async () => {
    const root = fixture.nativeElement as HTMLElement;

    httpMock.expectOne('/api/member/profile').flush({
      bioAr: 'نبذة أولية',
      specialties: ['تحليل'],
      showInDirectory: false,
      speakerAvailable: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const bioEl = root.querySelector('#dir-bio') as HTMLTextAreaElement;
    const specsEl = root.querySelector('#dir-specs') as HTMLInputElement;
    const showCheckbox = root.querySelector('input[name="showInDirectory"]') as HTMLInputElement;
    const speakerCheckbox = root.querySelector('input[name="speakerAvailable"]') as HTMLInputElement;
    const fieldset = root.querySelector('fieldset') as HTMLFieldSetElement;
    const submitBtn = root.querySelector('button[type="submit"]') as HTMLButtonElement;

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    // While ensureCsrf (/api/auth/me) is pending, all controls are disabled
    expect(bioEl.disabled).toBe(true);
    expect(specsEl.disabled).toBe(true);
    expect(fieldset.disabled).toBe(true);
    expect(showCheckbox.disabled).toBe(true);
    expect(speakerCheckbox.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    httpMock.expectOne('/api/auth/me').flush({ authenticated: true, username: 'member@athar.cx.sa', roles: ['ROLE_MEMBER'] });
    await flushMicrotasks();
    fixture.detectChanges();

    // While PUT /api/member/profile is pending, all controls remain disabled
    const putReq = httpMock.expectOne('/api/member/profile');
    expect(putReq.request.method).toBe('PUT');
    expect(bioEl.disabled).toBe(true);
    expect(specsEl.disabled).toBe(true);
    expect(fieldset.disabled).toBe(true);
    expect(showCheckbox.disabled).toBe(true);
    expect(speakerCheckbox.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    putReq.flush({
      bioAr: 'نبذة محدثة',
      specialties: ['تحليل'],
      showInDirectory: true,
      speakerAvailable: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(bioEl.disabled).toBe(false);
    expect(specsEl.disabled).toBe(false);
    expect(fieldset.disabled).toBe(false);
    expect(showCheckbox.disabled).toBe(false);
    expect(speakerCheckbox.disabled).toBe(false);
    expect(submitBtn.disabled).toBe(false);
    expect(bioEl.value).toBe('نبذة محدثة');

    // Error during PUT also re-enables all controls
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(bioEl.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    httpMock.expectOne('/api/auth/me').flush({ authenticated: true, username: 'member@athar.cx.sa', roles: ['ROLE_MEMBER'] });
    await flushMicrotasks();
    fixture.detectChanges();

    const failReq = httpMock.expectOne('/api/member/profile');
    failReq.flush('Error', { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(bioEl.disabled).toBe(false);
    expect(specsEl.disabled).toBe(false);
    expect(fieldset.disabled).toBe(false);
    expect(showCheckbox.disabled).toBe(false);
    expect(speakerCheckbox.disabled).toBe(false);
    expect(submitBtn.disabled).toBe(false);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('تعذر حفظ الملف');
  });

  it('preserves approved domain name containing Arabic comma as one specialty when toggling and saving', async () => {
    const root = fixture.nativeElement as HTMLElement;

    httpMock.expectOne('/api/member/profile').flush({
      bioAr: 'نبذة',
      specialties: [],
      showInDirectory: false,
      speakerAvailable: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    // Inject domain whose name contains an Arabic comma to verify atomic specialty handling
    (fixture.componentInstance as unknown as { domains: { set: (v: unknown[]) => void } }).domains.set([
      { id: 'd-comma', nameAr: 'تصميم الخدمات، وتجربة العميل', nameEn: null, category: 'تجربة العميل', active: true, sortOrder: 1 },
      { id: 'd2', nameAr: 'قياس الأثر', nameEn: null, category: 'تجربة العميل', active: true, sortOrder: 2 },
    ]);
    fixture.detectChanges();

    const domainButtons = Array.from(root.querySelectorAll('div[role="group"] button')) as HTMLButtonElement[];
    domainButtons[0].click();
    domainButtons[1].click();
    fixture.detectChanges();

    expect((root.querySelector('#dir-specs') as HTMLInputElement).value).toBe(
      'تصميم الخدمات، وتجربة العميل، قياس الأثر',
    );
    expect(domainButtons[0].textContent).toContain('✓');
    expect(domainButtons[1].textContent).toContain('✓');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: true, username: 'member@athar.cx.sa', roles: ['ROLE_MEMBER'] });
    await flushMicrotasks();

    const putReq = httpMock.expectOne('/api/member/profile');
    expect(putReq.request.body.specialties).toEqual(['تصميم الخدمات، وتجربة العميل', 'قياس الأثر']);
    putReq.flush({
      bioAr: 'نبذة',
      specialties: ['تصميم الخدمات، وتجربة العميل', 'قياس الأثر'],
      showInDirectory: false,
      speakerAvailable: false,
    });
    await fixture.whenStable();
  });

  it('preserves separate specialties even when joined display text matches a comma-containing domain name', async () => {
    const root = fixture.nativeElement as HTMLElement;

    // Set approved domains including a comma-containing name before profile load completes
    (fixture.componentInstance as unknown as { domains: { set: (v: unknown[]) => void } }).domains.set([
      { id: 'd-comma', nameAr: 'تصميم الخدمات، وتجربة العميل', nameEn: null, category: 'تجربة العميل', active: true, sortOrder: 1 },
      { id: 'd2', nameAr: 'قياس الأثر', nameEn: null, category: 'تجربة العميل', active: true, sortOrder: 2 },
    ]);

    httpMock.expectOne('/api/member/profile').flush({
      bioAr: 'نبذة',
      specialties: ['تصميم الخدمات', 'وتجربة العميل'],
      showInDirectory: false,
      speakerAvailable: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const domainButtons = Array.from(root.querySelectorAll('div[role="group"] button')) as HTMLButtonElement[];
    expect(domainButtons[0].textContent).not.toContain('✓');

    domainButtons[1].click();
    fixture.detectChanges();
    expect(domainButtons[1].textContent).toContain('✓');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: true, username: 'member@athar.cx.sa', roles: ['ROLE_MEMBER'] });
    await flushMicrotasks();

    const putReq = httpMock.expectOne('/api/member/profile');
    expect(putReq.request.body.specialties).toEqual(['تصميم الخدمات', 'وتجربة العميل', 'قياس الأثر']);
    putReq.flush({
      bioAr: 'نبذة',
      specialties: ['تصميم الخدمات', 'وتجربة العميل', 'قياس الأثر'],
      showInDirectory: false,
      speakerAvailable: false,
    });
    await fixture.whenStable();
  });
});
