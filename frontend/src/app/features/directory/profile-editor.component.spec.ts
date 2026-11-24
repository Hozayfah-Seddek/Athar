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
});
