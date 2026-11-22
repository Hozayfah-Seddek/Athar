import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { LoginComponent } from './login.component';

function setInputValue(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let httpMock: HttpTestingController;
  let router: Router;
  let authService: AuthService;

  async function setup(queryParams: Record<string, string> = {}): Promise<void> {
    TestBed.resetTestingModule();
    const paramMap = convertToParamMap(queryParams);
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: paramMap },
            queryParamMap: of(paramMap),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authService = TestBed.inject(AuthService);
    fixture.detectChanges();
  }

  afterEach(() => {
    httpMock?.verify();
  });

  it('toggles password visibility, shows neutral guidance for ?payment=captured, and omits hardcoded demo credentials', async () => {
    await setup({ payment: 'captured' });
    const root = fixture.nativeElement as HTMLElement;

    const bannerText = root.querySelector('[role="status"]')?.textContent ?? '';
    expect(bannerText).toContain('سجّل الدخول');
    expect(bannerText).toContain('حالة الدفع');
    expect(bannerText).not.toContain('تم تأكيد الدفع');
    expect(bannerText).not.toContain('تفعيل عضويتك بنجاح');
    expect(root.textContent).not.toContain('Athar2026!');
    expect(root.textContent).not.toContain('حسابات التجربة المحلية');

    const pwInput = root.querySelector('#login-password') as HTMLInputElement;
    const toggleBtn = root.querySelector('button[aria-pressed]') as HTMLButtonElement;
    expect(pwInput.type).toBe('password');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

    toggleBtn.click();
    fixture.detectChanges();
    expect(pwInput.type).toBe('text');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('validates empty fields on submit without hitting /api/auth/login', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.querySelector('#login-email')?.classList.contains('user-invalid-fallback')).toBe(true);
    expect(root.querySelector('#login-password')?.classList.contains('user-invalid-fallback')).toBe(true);
    httpMock.expectNone('/api/auth/login');
  });

  it('routes ROLE_STAFF to /admin on successful login', async () => {
    await setup();
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#login-email') as HTMLInputElement, 'staff@athar.cx.sa');
    setInputValue(root.querySelector('#login-password') as HTMLInputElement, 'Athar2026!');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const postReq = httpMock.expectOne('/api/auth/login');
    postReq.flush(null, { status: 204, statusText: 'No Content' });

    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'staff@athar.cx.sa',
      roles: ['ROLE_STAFF'],
    });
    await fixture.whenStable();

    expect(navSpy).toHaveBeenCalledWith('/admin');
  });

  it('honors a valid internal returnUrl distinct from /member and /admin', async () => {
    await setup({ returnUrl: '/checkin?a=7&t=abc' });
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#login-email') as HTMLInputElement, 'member@athar.cx.sa');
    setInputValue(root.querySelector('#login-password') as HTMLInputElement, 'Athar2026!');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await fixture.whenStable();

    expect(navSpy).toHaveBeenCalledWith('/checkin?a=7&t=abc');
  });

  it('ignores unsafe protocol-relative returnUrl and falls back to /member', async () => {
    await setup({ returnUrl: '//evil.example/phish' });
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#login-email') as HTMLInputElement, 'member@athar.cx.sa');
    setInputValue(root.querySelector('#login-password') as HTMLInputElement, 'Athar2026!');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await fixture.whenStable();

    expect(navSpy).toHaveBeenCalledWith('/member');
  });

  it('clears password and resets showPassword after login and before signed-out form renders again', async () => {
    await setup();
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#login-email') as HTMLInputElement, 'member@athar.cx.sa');
    setInputValue(root.querySelector('#login-password') as HTMLInputElement, 'SecretPass99!');
    (root.querySelector('button[aria-pressed]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((root.querySelector('#login-password') as HTMLInputElement).type).toBe('text');

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const logoutBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تسجيل الخروج'),
    ) as HTMLButtonElement;
    logoutBtn.click();
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    const returningPwInput = root.querySelector('#login-password') as HTMLInputElement;
    const toggleBtn = root.querySelector('button[aria-pressed]') as HTMLButtonElement;
    expect(returningPwInput.value).toBe('');
    expect(returningPwInput.type).toBe('password');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows 401 error alert when credentials are rejected', async () => {
    await setup();
    const root = fixture.nativeElement as HTMLElement;

    setInputValue(root.querySelector('#login-email') as HTMLInputElement, 'member@athar.cx.sa');
    setInputValue(root.querySelector('#login-password') as HTMLInputElement, 'WrongPass123!');
    fixture.detectChanges();

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('غير صحيحة');
  });

  it('renders signed-in card and supports logout when already authenticated', async () => {
    await setup();
    const p = authService.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await p;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('member@athar.cx.sa');
    const logoutBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تسجيل الخروج'),
    ) as HTMLButtonElement;
    expect(logoutBtn).toBeTruthy();

    logoutBtn.click();
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('#login-email')).toBeTruthy();
  });

  it('shows retry alert in signed-in view when logout fails and clears it on retry', async () => {
    await setup();
    const p = authService.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await p;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const logoutBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('تسجيل الخروج'),
    ) as HTMLButtonElement;
    logoutBtn.click();
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/logout').flush('Error', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    httpMock.expectNone('/api/auth/me');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('تعذر تسجيل الخروج');
    expect(root.textContent).toContain('member@athar.cx.sa');

    logoutBtn.click();
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await flushMicrotasks();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('#login-email')).toBeTruthy();
  });
});
