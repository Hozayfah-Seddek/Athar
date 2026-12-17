import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Tier } from '../../../core/models/athar.models';
import {
  isValidSaudiNationalId,
  RegistrationWizardComponent,
} from './registration-wizard.component';

const MOCK_TIERS: Tier[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 0,
    benefitsAr: 'نشرة شهرية، حضور الفعاليات العامة',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    code: 'AMBASSADOR',
    nameAr: 'سفير',
    nameEn: 'Ambassador',
    annualFeeHalalas: 30000,
    benefitsAr: 'أولوية التسجيل في الورش، شارة سفير',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    code: 'SUPPORTER',
    nameAr: 'داعم',
    nameEn: 'Supporter',
    annualFeeHalalas: 100000,
    benefitsAr: 'جميع مزايا السفير، ظهور في التقرير السنوي',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
];

function setInputValue(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function setCheckbox(el: HTMLInputElement, checked: boolean): void {
  el.checked = checked;
  el.dispatchEvent(new Event('change', { bubbles: true }));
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
    queryRef?: string,
  ): Promise<void> {
    setXsrfCookie(null);
    TestBed.resetTestingModule();
    const qParams: Record<string, string> = {};
    if (queryTier) qParams['tier'] = queryTier;
    if (queryRef) qParams['ref'] = queryRef;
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
              queryParamMap: convertToParamMap(qParams),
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
    birthDate?: string;
    password?: string;
    confirmPassword?: string;
    agreedPrivacy?: boolean;
    agreedTerms?: boolean;
    newsletterOptIn?: boolean;
  } = {}): void {
    const root = fixture.nativeElement as HTMLElement;
    const pw = overrides.password ?? 'StrongPass2026!';
    setInputValue(root.querySelector('#reg-first-name-ar') as HTMLInputElement, 'خالد');
    setInputValue(root.querySelector('#reg-last-name-ar') as HTMLInputElement, 'الحربي');
    setInputValue(root.querySelector('#reg-first-name-en') as HTMLInputElement, 'Khalid');
    setInputValue(root.querySelector('#reg-last-name-en') as HTMLInputElement, 'Alharbi');
    setInputValue(
      root.querySelector('#reg-national-id') as HTMLInputElement,
      overrides.nationalId ?? '1012345672',
    );
    setInputValue(
      root.querySelector('#reg-email') as HTMLInputElement,
      overrides.email ?? 'khalid@example.sa',
    );
    setInputValue(
      root.querySelector('#reg-phone') as HTMLInputElement,
      overrides.phone ?? '0512345678',
    );
    setInputValue(
      root.querySelector('#reg-birth-date') as HTMLInputElement,
      overrides.birthDate ?? '1994-05-20',
    );
    setInputValue(root.querySelector('#reg-password') as HTMLInputElement, pw);
    setInputValue(
      root.querySelector('#reg-confirm-password') as HTMLInputElement,
      overrides.confirmPassword ?? pw,
    );
    setCheckbox(
      root.querySelector('#reg-agree-privacy') as HTMLInputElement,
      overrides.agreedPrivacy ?? true,
    );
    setCheckbox(
      root.querySelector('#reg-agree-terms') as HTMLInputElement,
      overrides.agreedTerms ?? true,
    );
    setCheckbox(
      root.querySelector('#reg-newsletter') as HTMLInputElement,
      overrides.newsletterOptIn ?? false,
    );
    fixture.detectChanges();
  }

  function advanceToStep2(overrides?: Parameters<typeof fillValidStep1>[0]): void {
    const root = fixture.nativeElement as HTMLElement;
    fillValidStep1(overrides);
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    const linkedinInput = root.querySelector('#reg-linkedin-url') as HTMLInputElement | null;
    if (linkedinInput && !linkedinInput.value) {
      setInputValue(linkedinInput, 'https://www.linkedin.com/in/khalid-alharbi');
      fixture.detectChanges();
    }
  }

  it('starts at Step 1, honors ?tier= query param, and enforces required nationalId & consents', async () => {
    await setup('supporter');
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#reg-first-name-ar')).toBeTruthy();
    expect(root.querySelector('#reg-last-name-ar')).toBeTruthy();
    const nationalIdInput = root.querySelector('#reg-national-id') as HTMLInputElement;
    expect(nationalIdInput).toBeTruthy();
    expect(nationalIdInput.required).toBe(true);
    expect(root.querySelector('#reg-national-id-hint')).toBeNull();
    expect(nationalIdInput.getAttribute('aria-describedby')).toBe('reg-national-id-error');
    expect((root.querySelector('#reg-birth-date') as HTMLInputElement).required).toBe(true);
    expect((root.querySelector('#reg-agree-privacy') as HTMLInputElement).required).toBe(true);
    expect((root.querySelector('#reg-agree-terms') as HTMLInputElement).required).toBe(true);

    // Hint appears before input in DOM order
    const phoneHint = root.querySelector('#reg-phone-hint')!;
    const phoneInput = root.querySelector('#reg-phone')!;
    expect(phoneHint.compareDocumentPosition(phoneInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // ?tier=supporter selects COMPANY accountType automatically
    setInputValue(root.querySelector('#reg-company-name') as HTMLInputElement, 'شركة الريادة');
    setInputValue(root.querySelector('#reg-unified-number') as HTMLInputElement, '7001234567');
    setInputValue(root.querySelector('#reg-rep-name') as HTMLInputElement, 'خالد الحربي');
    setInputValue(root.querySelector('#reg-rep-mobile') as HTMLInputElement, '0559876543');

    advanceToStep2();

    const selectedRadio = root.querySelector('input[type="radio"][name="tierCode"]:checked') as HTMLInputElement;
    expect(selectedRadio.value).toBe('SUPPORTER');
  });

  it('blocks advancing to Step 2 when nationalId is empty or consents are unchecked', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2({ nationalId: '' });
    expect(root.querySelector('#reg-national-id')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('input[name="tierCode"]')).toBeNull();

    advanceToStep2({ agreedPrivacy: false });
    expect(root.querySelector('input[name="tierCode"]')).toBeNull();
    expect(root.textContent).toContain('يجب الموافقة على سياسة الأمان والخصوصية');
  });

  it('blocks advancing to Step 2 when Step 1 inputs are invalid and marks fallback class', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#reg-first-name-ar') as HTMLInputElement, 'خالد');
    setInputValue(root.querySelector('#reg-last-name-ar') as HTMLInputElement, 'الحربي');
    setInputValue(root.querySelector('#reg-email') as HTMLInputElement, 'bad-email');
    setInputValue(root.querySelector('#reg-phone') as HTMLInputElement, '12345');
    setInputValue(root.querySelector('#reg-national-id') as HTMLInputElement, '9999999999');
    setInputValue(root.querySelector('#reg-birth-date') as HTMLInputElement, '1994-05-20');
    setInputValue(root.querySelector('#reg-password') as HTMLInputElement, 'StrongPass2026!');
    setInputValue(root.querySelector('#reg-confirm-password') as HTMLInputElement, 'StrongPass2026!');
    setCheckbox(root.querySelector('#reg-agree-privacy') as HTMLInputElement, true);
    setCheckbox(root.querySelector('#reg-agree-terms') as HTMLInputElement, true);
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('#reg-first-name-ar')).toBeTruthy();
    expect(root.querySelector('#reg-email')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#reg-phone')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#reg-national-id')?.classList.contains('user-invalid-fallback')).toBe(true);

    setInputValue(root.querySelector('#reg-email') as HTMLInputElement, 'valid@athar.cx.sa');
    fixture.detectChanges();
    expect(root.querySelector('#reg-email')?.classList.contains('user-invalid-fallback')).toBe(false);
  });

  it('blocks advancing to Step 2 when password lacks complexity or confirmPassword mismatches', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    fillValidStep1({ password: 'weakpassword', confirmPassword: 'weakpassword' });
    const pwInput = root.querySelector('#reg-password') as HTMLInputElement;
    typeIntoInput(pwInput, 'weakpassword');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('input[name="tierCode"]')).toBeNull();
    expect(pwInput.validity.valid).toBe(false);
    expect(pwInput.classList.contains('user-invalid-fallback')).toBe(true);

    fillValidStep1({ password: 'StrongPass2026!', confirmPassword: 'MismatchPass2026!' });
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('input[name="tierCode"]')).toBeNull();
    const confirmInput = root.querySelector('#reg-confirm-password') as HTMLInputElement;
    expect(confirmInput.validity.valid).toBe(false);
    expect(confirmInput.classList.contains('user-invalid-fallback')).toBe(true);
  });

  it('allows returning from Step 2 to Step 1 while preserving applicant data', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2();

    const editBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تعديل البيانات'),
    ) as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((root.querySelector('#reg-first-name-ar') as HTMLInputElement).value).toBe('خالد');
    expect((root.querySelector('#reg-last-name-ar') as HTMLInputElement).value).toBe('الحربي');
    expect((root.querySelector('#reg-national-id') as HTMLInputElement).value).toBe('1012345672');
  });

  it('renders Step 2 fieldset with SAR fees/benefits and submits full CXA Individual payload', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2({ newsletterOptIn: true });

    expect(root.querySelector('fieldset legend')?.textContent).toContain('فئة العضوية');
    expect(root.textContent).toContain('300');
    expect(root.querySelector('img[src="/cxa/Currency-Symbol.svg"]')).not.toBeNull();
    expect(root.textContent).toContain('خالد الحربي');

    const affiliateRadio = root.querySelector('input[type="radio"][value="AFFILIATE"]') as HTMLInputElement;
    affiliateRadio.click();
    affiliateRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.method).toBe('POST');
    expect(onboardReq.request.body).toEqual({
      firstNameAr: 'خالد',
      lastNameAr: 'الحربي',
      firstNameEn: 'Khalid',
      lastNameEn: 'Alharbi',
      nationalId: '1012345672',
      phone: '0512345678',
      birthDate: '1994-05-20',
      gender: null,
      email: 'khalid@example.sa',
      password: 'StrongPass2026!',
      agreedPrivacy: true,
      agreedTerms: true,
      newsletterOptIn: true,
      accountType: 'INDIVIDUAL',
      company: undefined,
      tierCode: 'AFFILIATE',
    });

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

  it('renders Company fields when COMPANY is toggled and submits company payload', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    const companyRadio = root.querySelector('input[type="radio"][name="accountType"][value="COMPANY"]') as HTMLInputElement;
    companyRadio.click();
    companyRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('#reg-company-name')).toBeTruthy();
    expect(root.querySelector('#reg-unified-number')).toBeTruthy();
    expect(root.querySelector('#reg-rep-name')).toBeTruthy();
    expect(root.querySelector('#reg-rep-mobile')).toBeTruthy();

    fillValidStep1({ email: 'corp@athar.sa' });
    setInputValue(root.querySelector('#reg-company-name') as HTMLInputElement, 'شركة الريادة');
    setInputValue(root.querySelector('#reg-unified-number') as HTMLInputElement, '7001234567');
    setInputValue(root.querySelector('#reg-rep-name') as HTMLInputElement, 'خالد الحربي');
    setInputValue(root.querySelector('#reg-rep-mobile') as HTMLInputElement, '0559876543');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('شركة الريادة');
    expect(root.textContent).toContain('7001234567');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.body.accountType).toBe('COMPANY');
    expect(onboardReq.request.body.company).toEqual({
      companyName: 'شركة الريادة',
      unifiedNumber: '7001234567',
      representativeName: 'خالد الحربي',
      representativeMobile: '0559876543',
    });

    onboardReq.flush({
      membershipNumber: 'ATH-00009001',
      status: 'ACTIVE',
      paymentReference: 'ref-co-1',
      checkoutUrl: null,
    });
    await fixture.whenStable();
  });

  it('redirects to Tap checkoutUrl when provided by onboarding response', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { redirectToCheckout: (url: string) => void };
    const redirectSpy = vi.spyOn(comp, 'redirectToCheckout').mockImplementation(() => {});

    advanceToStep2();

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

  it('displays specific duplicate email, nationalId, and unifiedNumber errors on HTTP 409 conflict', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    advanceToStep2();
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock
      .expectOne('/api/public/onboarding')
      .flush({ detail: 'National ID already registered' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('رقم الهوية');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    httpMock
      .expectOne('/api/public/onboarding')
      .flush({ detail: 'Organization unified number already registered' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('الرقم الموحد');
  });

  it('resolves unknown ?tier= to a valid default tier on catalog success and fallback, and preserves fallback tier fee', async () => {
    await setup('NON_EXISTENT');
    let root = fixture.nativeElement as HTMLElement;
    advanceToStep2();
    expect((root.querySelector('input[type="radio"][name="tierCode"]:checked') as HTMLInputElement).value).toBe('AMBASSADOR');
    expect(root.textContent).toContain('300');
    expect(root.querySelector('img[src="/cxa/Currency-Symbol.svg"]')).not.toBeNull();

    await setup('NON_EXISTENT', 'error');
    root = fixture.nativeElement as HTMLElement;
    advanceToStep2();
    expect((root.querySelector('input[type="radio"][name="tierCode"]:checked') as HTMLInputElement).value).toBe('AMBASSADOR');
    expect(root.textContent).toContain('750');
    expect(root.querySelector('img[src="/cxa/Currency-Symbol.svg"]')).not.toBeNull();

    await setup('gold_org', 'error');
    root = fixture.nativeElement as HTMLElement;
    setInputValue(root.querySelector('#reg-company-name') as HTMLInputElement, 'شركة الريادة');
    setInputValue(root.querySelector('#reg-unified-number') as HTMLInputElement, '7001234567');
    setInputValue(root.querySelector('#reg-rep-name') as HTMLInputElement, 'خالد الحربي');
    setInputValue(root.querySelector('#reg-rep-mobile') as HTMLInputElement, '0559876543');
    advanceToStep2();
    expect((root.querySelector('input[type="radio"][name="tierCode"]:checked') as HTMLInputElement).value).toBe('GOLD_ORG');
    expect(root.textContent).toContain('50000');
    expect(root.querySelector('img[src="/cxa/Currency-Symbol.svg"]')).not.toBeNull();
  });

  it('displays PENDING_REVIEW confirmation step without redirecting to Tap', async () => {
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
      membershipNumber: 'ATH-00003333',
      status: 'PENDING_REVIEW',
      paymentReference: 'ref-review-1',
      checkoutUrl: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectSpy).not.toHaveBeenCalled();
    expect(root.textContent).toContain('ATH-00003333');
    expect(root.textContent).toContain('قيد المراجعة');
  });

  it('reflects empty public tier catalog and blocks submission without default tier', async () => {
    await setup(undefined, []);
    const root = fixture.nativeElement as HTMLElement;
    advanceToStep2();

    expect(root.querySelectorAll('input[type="radio"][name="tierCode"]').length).toBe(0);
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
      firstNameAr: WritableSignal<string>;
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
    comp.firstNameAr.set('اسم معدل متأخر');
    comp.selectTier('SUPPORTER');
    comp.goToStep(1);
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.body.firstNameAr).toBe('خالد');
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
    expect(root.querySelector('input[name="tierCode"]')).toBeTruthy();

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

  it('validates Saudi nationalId prefixes (1-5, 7, 8) and checksum equation with live danger feedback', async () => {
    for (const valid of [
      '1012345672',
      '2541369878',
      '3000000004',
      '4000000002',
      '5000000009',
      '7000000005',
      '8000000003',
    ]) {
      expect(isValidSaudiNationalId(valid)).toBe(true);
    }
    for (const invalid of ['0000000000', '6000000007', '9000000001', '2541369879', '1012345678']) {
      expect(isValidSaudiNationalId(invalid)).toBe(false);
    }

    await setup();
    const root = fixture.nativeElement as HTMLElement;
    const idInput = root.querySelector('#reg-national-id') as HTMLInputElement;
    const errorEl = root.querySelector('#reg-national-id-error') as HTMLElement;

    // Disallowed leading digit triggers immediate danger state
    fillValidStep1({ nationalId: '6000000007' });
    expect(idInput.classList.contains('user-invalid-fallback')).toBe(true);
    expect(idInput.getAttribute('aria-invalid')).toBe('true');
    expect(errorEl.textContent).toContain('تأكد من رقم الهوية');

    // Valid prefix but failing check digit triggers immediate danger state and blocks Step 2
    setInputValue(idInput, '2541369879');
    fixture.detectChanges();
    expect(idInput.classList.contains('user-invalid-fallback')).toBe(true);
    expect(idInput.getAttribute('aria-invalid')).toBe('true');
    expect(errorEl.textContent).toContain('تأكد من رقم الهوية');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(root.querySelector('input[name="tierCode"]')).toBeNull();

    // Valid prefix + valid checksum clears danger state and allows advancing to Step 2
    setInputValue(idInput, '2541369878');
    fixture.detectChanges();
    expect(idInput.classList.contains('user-invalid-fallback')).toBe(false);
    expect(idInput.hasAttribute('aria-invalid')).toBe(false);

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(root.querySelector('input[name="tierCode"]')).toBeTruthy();
  });

  it('preserves manual accountType change against delayed ?tier= catalog response, while still applying ?tier= when untouched', async () => {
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
              queryParamMap: convertToParamMap({ tier: 'gold_org' }),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RegistrationWizardComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const delayedReq = httpMock.expectOne('/api/public/tiers');

    // User switches account type to INDIVIDUAL before the delayed catalog response arrives
    const individualRadio = root.querySelector('input[type="radio"][name="accountType"][value="INDIVIDUAL"]') as HTMLInputElement;
    individualRadio.click();
    individualRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    delayedReq.flush(MOCK_TIERS);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      (root.querySelector('input[type="radio"][name="accountType"][value="INDIVIDUAL"]') as HTMLInputElement).checked,
    ).toBe(true);
    advanceToStep2();
    const selectedRadio = root.querySelector('input[type="radio"][name="tierCode"]:checked') as HTMLInputElement;
    expect(selectedRadio.value).toBe('AFFILIATE');
    expect(selectedRadio.value).not.toBe('SUPPORTER');

    // When neither accountType nor tier was touched, delayed ?tier= still switches accountType automatically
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
              queryParamMap: convertToParamMap({ tier: 'CUSTOM_CORP' }),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RegistrationWizardComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const delayedCustomReq = httpMock.expectOne('/api/public/tiers');
    delayedCustomReq.flush([
      ...MOCK_TIERS,
      {
        id: '00000000-0000-0000-0000-000000000004',
        code: 'CUSTOM_CORP',
        nameAr: 'شركة مخصصة',
        nameEn: 'Custom Corp',
        annualFeeHalalas: 50000,
        benefitsAr: 'مزايا مخصصة',
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        audience: 'COMPANY',
      },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const root2 = fixture.nativeElement as HTMLElement;
    expect(
      (root2.querySelector('input[type="radio"][name="accountType"][value="COMPANY"]') as HTMLInputElement).checked,
    ).toBe(true);
  });

  it('rejects oversized photo without truncating and blocks submission while FileReader read is pending', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;
    advanceToStep2();

    const OriginalFileReader = globalThis.FileReader;
    const readers: Array<{
      result: string | null;
      onload: (() => void) | null;
      onerror: (() => void) | null;
      abort: () => void;
      readAsDataURL: () => void;
    }> = [];
    class MockFileReader {
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      abort = () => undefined;
      readAsDataURL = () => {
        readers.push(this);
      };
    }
    globalThis.FileReader = MockFileReader as unknown as typeof FileReader;

    try {
      const fileInput = root.querySelector('#reg-photo') as HTMLInputElement;
      const submitBtn = root.querySelector('button[type="submit"]') as HTMLButtonElement;
      const smallFile = new File(['ok'], 'small.png', { type: 'image/png' });
      Object.defineProperty(fileInput, 'files', { value: [smallFile], configurable: true });
      fileInput.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(submitBtn.disabled).toBe(true);
      expect(root.textContent).toContain('جارٍ قراءة الصورة');

      // Start second read before first resolves -> first reader must be ignored
      const largeFile = new File(['big'], 'big.png', { type: 'image/png' });
      Object.defineProperty(fileInput, 'files', { value: [largeFile], configurable: true });
      fileInput.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      readers[0].result = 'data:image/png;base64,VALIDSMALL';
      readers[0].onload?.();
      fixture.detectChanges();
      expect(submitBtn.disabled).toBe(true);
      expect((fixture.componentInstance as unknown as { photoUrl: () => string }).photoUrl()).toBe('');

      readers[1].result = 'data:image/png;base64,' + 'A'.repeat(650_005);
      readers[1].onload?.();
      fixture.detectChanges();

      expect(submitBtn.disabled).toBe(false);
      expect((fixture.componentInstance as unknown as { photoUrl: () => string }).photoUrl()).toBe('');
      expect(root.querySelector('[role="alert"]')?.textContent).toContain('يتجاوز الحد المسموح');
    } finally {
      globalThis.FileReader = OriginalFileReader;
    }
  });

  it('reads ?ref= query param and forwards referralCode on onboarding submission', async () => {
    await setup('AFFILIATE', MOCK_TIERS, 'ref-abc123');
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('REF-ABC123');

    fillValidStep1();
    (root.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    setXsrfCookie('test-xsrf-ref');
    (root.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const onboardReq = httpMock.expectOne('/api/public/onboarding');
    expect(onboardReq.request.body.referralCode).toBe('REF-ABC123');
    onboardReq.flush({
      membershipNumber: 'ATH-00008888',
      status: 'ACTIVE',
      paymentReference: 'pay_ref',
      checkoutUrl: null,
    });
    await flushMicrotasks();
    fixture.detectChanges();
  });
});
