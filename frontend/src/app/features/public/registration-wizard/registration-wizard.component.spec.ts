import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Tier } from '../../../core/models/athar.models';
import { RegistrationWizardComponent } from './registration-wizard.component';

const MOCK_TIERS: Tier[] = [
  {
    id: 1,
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 0,
    benefitsAr: 'نشرة شهرية، حضور الفعاليات العامة',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
  {
    id: 2,
    code: 'AMBASSADOR',
    nameAr: 'سفير',
    nameEn: 'Ambassador',
    annualFeeHalalas: 30000,
    benefitsAr: 'أولوية التسجيل في الورش، شارة سفير',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
  {
    id: 3,
    code: 'SUPPORTER',
    nameAr: 'داعم',
    nameEn: 'Supporter',
    annualFeeHalalas: 100000,
    benefitsAr: 'جميع مزايا السفير، ظهور في التقرير السنوي',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
];

function setInputValue(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function typeIntoInput(el: HTMLInputElement, value: string): void {
  el.focus();
  el.setRangeText('', 0, el.value.length, 'end');
  for (const ch of value) {
    el.setRangeText(ch, el.value.length, el.value.length, 'end');
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' }));
  }
}

function setXsrfCookie(val: string | null): void {
  document.cookie = val
    ? `XSRF-TOKEN=${encodeURIComponent(val)}; path=/`
    : 'XSRF-TOKEN=; Max-Age=0; path=/';
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('RegistrationWizardComponent', () => {
  let fixture: ComponentFixture<RegistrationWizardComponent>;
  let httpMock: HttpTestingController;

  async function setup(
    queryTier?: string,
    tiersResponse: Tier[] | 'error' = MOCK_TIERS,
  ): Promise<void> {
    setXsrfCookie(null);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RegistrationWizardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryTier ? { tier: queryTier } : {}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RegistrationWizardComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const tiersReq = httpMock.expectOne('/api/public/tiers');
    if (tiersResponse === 'error') {
      tiersReq.flush('Error', { status: 503, statusText: 'Service Unavailable' });
    } else {
      tiersReq.flush(tiersResponse);
    }
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    setXsrfCookie(null);
    httpMock?.verify();
  });

  function fillValidStep1(overrides: {
    email?: string;
    phone?: string;
    nationalId?: string;
    password?: string;
  } = {}): void {
    const root = fixture.nativeElement as HTMLElement;
    setInputValue(root.querySelector('#reg-name-ar') as HTMLInputElement, 'خالد الحربي');
    setInputValue(root.querySelector('#reg-name-en') as HTMLInputElement, 'Khalid Alharbi');
    setInputValue(
      root.querySelector('#reg-email') as HTMLInputElement,
      overrides.email ?? 'khalid@example.sa',
    );
    setInputValue(
      root.querySelector('#reg-phone') as HTMLInputElement,
      overrides.phone ?? '0512345678',
    );
    setInputValue(
      root.querySelector('#reg-national-id') as HTMLInputElement,
      overrides.nationalId ?? '1012345678',
    );
    setInputValue(
      root.querySelector('#reg-password') as HTMLInputElement,
      overrides.password ?? 'StrongPass2026!',
    );
    fixture.detectChanges();
  }

  function advanceToStep2(overrides?: {
    email?: string;
    phone?: string;
    nationalId?: string;
    password?: string;
  }): void {
    const root = fixture.nativeElement as HTMLElement;
    fillValidStep1(overrides);
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('starts at Step 1, honors ?tier= query param, and shows optional format-only national ID hint', async () => {
    await setup('supporter');
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#reg-name-ar')).toBeTruthy();
    const nationalIdInput = root.querySelector('#reg-national-id') as HTMLInputElement;
    expect(nationalIdInput).toBeTruthy();
    expect(nationalIdInput.required).toBe(false);
    expect(root.querySelector('#reg-national-id-hint')?.textContent).toContain('يُفحص التنسيق فقط');

    // Hint appears before input in DOM order
    const phoneHint = root.querySelector('#reg-phone-hint')!;
    const phoneInput = root.querySelector('#reg-phone')!;
    expect(phoneHint.compareDocumentPosition(phoneInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    advanceToStep2();

    const selectedRadio = root.querySelector('input[type="radio"]:checked') as HTMLInputElement;
    expect(selectedRadio.value).toBe('SUPPORTER');
  });

  it('allows advancing to Step 2 when optional nationalId is empty while validating malformed input', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2({ nationalId: '' });
    expect(root.querySelector('fieldset')).toBeTruthy();

    const editBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تعديل البيانات'),
    ) as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();

    setInputValue(root.querySelector('#reg-national-id') as HTMLInputElement, '9999999999');
    fixture.detectChanges();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('#reg-national-id')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('fieldset')).toBeNull();
  });

  it('blocks advancing to Step 2 when Step 1 inputs are invalid and marks fallback class', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#reg-name-ar') as HTMLInputElement, 'خالد');
    setInputValue(root.querySelector('#reg-email') as HTMLInputElement, 'bad-email');
    setInputValue(root.querySelector('#reg-phone') as HTMLInputElement, '12345');
    setInputValue(root.querySelector('#reg-national-id') as HTMLInputElement, '9999999999');
    setInputValue(root.querySelector('#reg-password') as HTMLInputElement, 'StrongPass2026!');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    // Still on Step 1
    expect(root.querySelector('#reg-name-ar')).toBeTruthy();
    expect(root.querySelector('#reg-email')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#reg-phone')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#reg-national-id')?.classList.contains('user-invalid-fallback')).toBe(true);

    // Typing valid email clears fallback class
    setInputValue(root.querySelector('#reg-email') as HTMLInputElement, 'valid@athar.cx.sa');
    fixture.detectChanges();
    expect(root.querySelector('#reg-email')?.classList.contains('user-invalid-fallback')).toBe(false);
  });

  it('blocks advancing to Step 2 when only password is too short via real input', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#reg-name-ar') as HTMLInputElement, 'خالد الحربي');
    setInputValue(root.querySelector('#reg-name-en') as HTMLInputElement, 'Khalid Alharbi');
    setInputValue(root.querySelector('#reg-email') as HTMLInputElement, 'khalid@example.sa');
    setInputValue(root.querySelector('#reg-phone') as HTMLInputElement, '0512345678');
    setInputValue(root.querySelector('#reg-national-id') as HTMLInputElement, '1012345678');

    const pwInput = root.querySelector('#reg-password') as HTMLInputElement;
    typeIntoInput(pwInput, 'short');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('#reg-password')).toBeTruthy();
    expect(root.querySelector('fieldset')).toBeNull();
    expect(pwInput.validity.valid).toBe(false);
    expect(pwInput.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#reg-email')?.classList.contains('user-invalid-fallback')).toBe(false);
    expect(root.querySelector('#reg-phone')?.classList.contains('user-invalid-fallback')).toBe(false);
  });

  it('allows returning from Step 2 to Step 1 while preserving applicant data', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    fillValidStep1();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const editBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تعديل البيانات'),
    ) as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((root.querySelector('#reg-name-ar') as HTMLInputElement).value).toBe('خالد الحربي');
    expect((root.querySelector('#reg-national-id') as HTMLInputElement).value).toBe('1012345678');
  });

  it('renders Step 2 fieldset with SAR fees/benefits and completes free onboarding to Step 3 without sending nationalId', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    fillValidStep1();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    // Step 2 fieldset & legend + review box
    expect(root.querySelector('fieldset legend')?.textContent).toContain('فئة العضوية');
    expect(root.textContent).toContain('300 ر.س');
    expect(root.textContent).toContain('خالد الحربي');

    // Select free AFFILIATE tier
    const affiliateRadio = root.querySelector('input[type="radio"][value="AFFILIATE"]') as HTMLInputElement;
    affiliateRadio.click();
    affiliateRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    // Expect CSRF priming first
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.method).toBe('POST');
    expect(onboardReq.request.body).toEqual({
      fullNameAr: 'خالد الحربي',
      fullNameEn: 'Khalid Alharbi',
      email: 'khalid@example.sa',
      phone: '0512345678',
      password: 'StrongPass2026!',
      tierCode: 'AFFILIATE',
    });
    expect(onboardReq.request.body.nationalId).toBeUndefined();

    onboardReq.flush({
      membershipNumber: 'ATH-00004242',
      status: 'ACTIVE',
      paymentReference: 'ref-free-1',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('ATH-00004242');
    expect(root.textContent).toContain('نشطة');
    expect(root.textContent).toContain('ref-free-1');
  });

  it('redirects to Tap checkoutUrl when provided by onboarding response', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { redirectToCheckout: (url: string) => void };
    const redirectSpy = vi.spyOn(comp, 'redirectToCheckout').mockImplementation(() => {});

    fillValidStep1();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    onboardReq.flush({
      membershipNumber: 'ATH-00009999',
      status: 'PENDING_PAYMENT',
      paymentReference: 'ref-tap-99',
      checkoutUrl: 'https://checkout.tap.company/pay/123',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectSpy).toHaveBeenCalledWith('https://checkout.tap.company/pay/123');
    expect(root.textContent).toContain('ATH-00009999');
  });

  it('displays duplicate email error on HTTP 409 conflict', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    fillValidStep1();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    onboardReq.flush({ detail: 'Email already registered' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('مسجل مسبقاً');
  });

  it('resolves unknown ?tier= to a valid default tier on catalog success and fallback, and preserves fallback tier fee', async () => {
    await setup('NON_EXISTENT');
    let root = fixture.nativeElement as HTMLElement;
    advanceToStep2();
    expect((root.querySelector('input[type="radio"]:checked') as HTMLInputElement).value).toBe('AMBASSADOR');
    expect(root.textContent).toContain('300 ر.س');

    await setup('NON_EXISTENT', 'error');
    root = fixture.nativeElement as HTMLElement;
    advanceToStep2();
    expect((root.querySelector('input[type="radio"]:checked') as HTMLInputElement).value).toBe('AMBASSADOR');
    expect(root.textContent).toContain('300 ر.س');

    await setup('supporter', 'error');
    root = fixture.nativeElement as HTMLElement;
    advanceToStep2();
    expect((root.querySelector('input[type="radio"]:checked') as HTMLInputElement).value).toBe('SUPPORTER');
    expect(root.textContent).toContain('1000 ر.س');
  });

  it('reflects empty public tier catalog and blocks submission without default tier', async () => {
    await setup(undefined, []);
    const root = fixture.nativeElement as HTMLElement;
    advanceToStep2();

    expect(root.querySelectorAll('input[type="radio"]').length).toBe(0);
    expect(root.textContent).toContain('لا توجد فئات عضوية متاحة');
    const submitBtn = root.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectNone('/api/auth/me');
    httpMock.expectNone('/api/public/onboarding');
  });

  it('resolves relative checkoutUrl against app origin for redirect and manual link', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { redirectToCheckout: (url: string) => void };
    const redirectSpy = vi.spyOn(comp, 'redirectToCheckout').mockImplementation(() => {});

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const expectedUrl = new URL('/checkout/mock?ref=1', window.location.origin).href;
    httpMock.expectOne('/api/public/onboarding').flush({
      membershipNumber: 'ATH-00009998',
      status: 'PENDING_PAYMENT',
      paymentReference: 'ref-rel-1',
      checkoutUrl: '/checkout/mock?ref=1',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectSpy).toHaveBeenCalledWith(expectedUrl);
    const manualLink = Array.from(root.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('الانتقال إلى الدفع الآن'),
    ) as HTMLAnchorElement;
    expect(manualLink.href).toBe(expectedUrl);
  });

  it('rejects unsafe checkoutUrl and shows recovery guidance without raw checkout link', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { redirectToCheckout: (url: string) => void };
    const redirectSpy = vi.spyOn(comp, 'redirectToCheckout').mockImplementation(() => {});

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock.expectOne('/api/public/onboarding').flush({
      membershipNumber: 'ATH-00009997',
      status: 'PENDING_PAYMENT',
      paymentReference: 'ref-bad-url',
      checkoutUrl: '/\\evil.example/phish',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectSpy).not.toHaveBeenCalled();
    expect(root.querySelector('a[href*="evil.example"]')).toBeNull();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('ATH-00009997');
    expect(root.querySelector('a[href*="/login"]')).toBeTruthy();
  });

  it('shows payment recovery guidance when paid onboarding returns PENDING_PAYMENT without checkoutUrl', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock.expectOne('/api/public/onboarding').flush({
      membershipNumber: 'ATH-00009996',
      status: 'PENDING_PAYMENT',
      paymentReference: 'ref-no-url',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('ATH-00009996');
    expect(root.textContent).toContain('سفير');
    expect(root.textContent).toContain('ref-no-url');
    expect(root.textContent).not.toContain('تم تسجيل عضويتك بنجاح');
    expect(root.querySelector('a[href*="/login"]')).toBeTruthy();
  });

  it('displays submitted tier name in Step 3 when Ambassador completes ACTIVE without checkoutUrl', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as {
      selectedTier: WritableSignal<string>;
    };

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    comp.selectedTier.set('SUPPORTER');
    httpMock.expectOne('/api/public/onboarding').flush({
      membershipNumber: 'ATH-00007777',
      status: 'ACTIVE',
      paymentReference: 'ref-amb-mock',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('ATH-00007777');
    expect(root.textContent).toContain('سفير');
    expect(root.textContent).not.toContain('داعم');
  });

  it('blocks onboarding POST when ensureCsrf fails and restores controls', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush('Error', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    httpMock.expectNone('/api/public/onboarding');
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
    expect((root.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('retries onboarding once after refreshing CSRF cookie on HTTP 403', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    setXsrfCookie('tab1-token');
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock.expectOne('/api/public/onboarding').flush('Forbidden', { status: 403, statusText: 'Forbidden' });
    await flushMicrotasks();

    setXsrfCookie('tab2-token');
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock.expectOne('/api/public/onboarding').flush({
      membershipNumber: 'ATH-00008888',
      status: 'ACTIVE',
      paymentReference: 'ref-retry-403',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('ATH-00008888');
  });

  it('captures payload before ensureCsrf resolves and disables navigation/edit/submit while submitting', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as {
      fullNameAr: WritableSignal<string>;
      selectTier: (code: string) => void;
      goToStep: (next: 1 | 2 | 3) => void;
    };

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const step1NavBtn = root.querySelector('nav button') as HTMLButtonElement;
    const editBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تعديل البيانات'),
    ) as HTMLButtonElement;
    const prevBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('السابق'),
    ) as HTMLButtonElement;
    const submitBtn = root.querySelector('button[type="submit"]') as HTMLButtonElement;
    const fieldset = root.querySelector('fieldset') as HTMLFieldSetElement;

    expect(step1NavBtn.disabled).toBe(true);
    expect(editBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);
    expect(fieldset.disabled).toBe(true);

    // Attempt mutations while ensureCsrf() is pending
    comp.fullNameAr.set('اسم معدل متأخر');
    comp.selectTier('SUPPORTER');
    comp.goToStep(1);
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.body.fullNameAr).toBe('خالد الحربي');
    expect(onboardReq.request.body.tierCode).toBe('AMBASSADOR');

    onboardReq.flush('Error', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(step1NavBtn.disabled).toBe(false);
    expect(editBtn.disabled).toBe(false);
    expect(prevBtn.disabled).toBe(false);
    expect(submitBtn.disabled).toBe(false);
    expect(fieldset.disabled).toBe(false);
  });

  it('allows retrying with the same email after HTTP 502 payment gateway failure', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2({ email: 'retry502@example.sa' });
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    setXsrfCookie('csrf-1');
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const firstReq = httpMock.expectOne('/api/public/onboarding');
    expect(firstReq.request.body.email).toBe('retry502@example.sa');
    firstReq.flush({ detail: 'Gateway unavailable' }, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('بوابة الدفع غير متاحة');
    expect(root.querySelector('fieldset')).toBeTruthy();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    const retryReq = httpMock.expectOne('/api/public/onboarding');
    expect(retryReq.request.body.email).toBe('retry502@example.sa');
    retryReq.flush({
      membershipNumber: 'ATH-00005020',
      status: 'ACTIVE',
      paymentReference: 'ref-502-ok',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('ATH-00005020');
  });

  it('accepts and submits both 05XXXXXXXX and +9665XXXXXXXX Saudi phone formats with separate emails', async () => {
    await setup();
    let root = fixture.nativeElement as HTMLElement;
    advanceToStep2({ email: 'local-phone@example.sa', phone: '0512345678' });
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    const localReq = httpMock.expectOne('/api/public/onboarding');
    expect(localReq.request.body.email).toBe('local-phone@example.sa');
    expect(localReq.request.body.phone).toBe('0512345678');
    localReq.flush({
      membershipNumber: 'ATH-00001111',
      status: 'ACTIVE',
      paymentReference: 'ref-local-phone',
      checkoutUrl: null,
    });
    await fixture.whenStable();

    await setup();
    root = fixture.nativeElement as HTMLElement;
    advanceToStep2({ email: 'intl-phone@example.sa', phone: '+966512345678' });
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    const intlReq = httpMock.expectOne('/api/public/onboarding');
    expect(intlReq.request.body.email).toBe('intl-phone@example.sa');
    expect(intlReq.request.body.phone).toBe('+966512345678');
    intlReq.flush({
      membershipNumber: 'ATH-00002222',
      status: 'ACTIVE',
      paymentReference: 'ref-intl-phone',
      checkoutUrl: null,
    });
    await fixture.whenStable();
  });
});
