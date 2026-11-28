import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard } from '../guards/auth.guard';
import { roleGuard } from '../guards/role.guard';
import { AuthService } from './auth.service';

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function setXsrfCookie(val: string | null): void {
  document.cookie = val
    ? `XSRF-TOKEN=${encodeURIComponent(val)}; path=/`
    : 'XSRF-TOKEN=; Max-Age=0; path=/';
}

describe('AuthService & Route Guards', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    setXsrfCookie(null);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    setXsrfCookie(null);
    httpMock.verify();
  });

  it('loadMe() updates me signal and ensureCsrf() avoids redundant call once primed', async () => {
    setXsrfCookie('primed-token');
    const loadPromise = service.loadMe();
    const req = httpMock.expectOne('/api/auth/me');
    expect(req.request.method).toBe('GET');
    req.flush({ authenticated: false, username: null, roles: [] });

    const me = await loadPromise;
    expect(me.authenticated).toBe(false);
    expect(service.isLoggedIn()).toBe(false);

    const csrfPromise = service.ensureCsrf();
    httpMock.expectNone('/api/auth/me');
    await csrfPromise;
  });

  it('loadMe() falls back to GUEST on HTTP error and resets an already-primed CSRF flag', async () => {
    setXsrfCookie('primed-token');
    const okLoad = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await okLoad;

    const noRedundant = service.ensureCsrf();
    httpMock.expectNone('/api/auth/me');
    await noRedundant;

    const failLoad = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush('Error', { status: 500, statusText: 'Server Error' });
    const res = await failLoad;
    expect(res).toEqual({ authenticated: false, username: null, roles: [] });

    const retryPromise = service.ensureCsrf();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await retryPromise;
  });

  it('preserves established authenticated me on /api/auth/me error while invalidating CSRF cache and clears only on guest response', async () => {
    setXsrfCookie('auth-token');
    const authLoad = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await authLoad;
    expect(service.isLoggedIn()).toBe(true);

    const ensureFail = service.ensureCsrf(true);
    httpMock.expectOne('/api/auth/me').flush('Error', { status: 500, statusText: 'Server Error' });
    await expect(ensureFail).rejects.toBeTruthy();
    expect(service.isLoggedIn()).toBe(true);
    expect(service.me().username).toBe('member@athar.cx.sa');

    const loadFail = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush('Error', { status: 503, statusText: 'Service Unavailable' });
    const preserved = await loadFail;
    expect(preserved.authenticated).toBe(true);
    expect(preserved.username).toBe('member@athar.cx.sa');

    const reprimePromise = service.ensureCsrf();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await reprimePromise;
    expect(service.isLoggedIn()).toBe(false);
    expect(service.me().username).toBeNull();
  });

  it('ensureCsrf() rejects on /api/auth/me failure and resolves on a guest response', async () => {
    const failPromise = service.ensureCsrf();
    httpMock.expectOne('/api/auth/me').flush('Error', { status: 500, statusText: 'Server Error' });
    await expect(failPromise).rejects.toBeTruthy();

    setXsrfCookie('guest-token');
    const okPromise = service.ensureCsrf();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await expect(okPromise).resolves.toBeUndefined();
  });

  it('ensureCsrf() re-primes when the shared XSRF-TOKEN cookie is cleared or rotated', async () => {
    setXsrfCookie('tab1-token');
    const initialLoad = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await initialLoad;

    // Another tab signed out and cleared the cookie
    setXsrfCookie(null);
    const missingCookiePromise = service.ensureCsrf();
    setXsrfCookie('tab2-token');
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await missingCookiePromise;

    // Another tab rotated the cookie value
    setXsrfCookie('tab2-rotated');
    const rotatedCookiePromise = service.ensureCsrf();
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await rotatedCookiePromise;

    const cachedPromise = service.ensureCsrf();
    httpMock.expectNone('/api/auth/me');
    await cachedPromise;
  });

  it('login() primes CSRF, posts form-urlencoded credentials, and loads user profile', async () => {
    const loginPromise = service.login('  staff@athar.cx.sa ', 'Athar2026!');

    const primeReq = httpMock.expectOne('/api/auth/me');
    primeReq.flush({ authenticated: false, username: null, roles: [] });
    await flushMicrotasks();

    const postReq = httpMock.expectOne('/api/auth/login');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(postReq.request.body).toBe('username=staff@athar.cx.sa&password=Athar2026!');
    postReq.flush(null, { status: 204, statusText: 'No Content' });

    const meReq = httpMock.expectOne('/api/auth/me');
    meReq.flush({ authenticated: true, username: 'staff@athar.cx.sa', roles: ['ROLE_STAFF'] });

    const result = await loginPromise;
    expect(result.authenticated).toBe(true);
    expect(service.isLoggedIn()).toBe(true);
    expect(service.isStaff()).toBe(true);
  });

  it('logout() resets state to GUEST and re-primes CSRF', async () => {
    const loadPromise = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await loadPromise;
    expect(service.isLoggedIn()).toBe(true);

    const logoutPromise = service.logout();
    const logoutReq = httpMock.expectOne('/api/auth/logout');
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush(null, { status: 204, statusText: 'No Content' });
    await flushMicrotasks();

    const reprimeReq = httpMock.expectOne('/api/auth/me');
    reprimeReq.flush({ authenticated: false, username: null, roles: [] });
    await logoutPromise;

    expect(service.isLoggedIn()).toBe(false);
    expect(service.me().username).toBeNull();
  });

  it('logout() propagates failed POST without resetting signed-in state or issuing /api/auth/me', async () => {
    const loadPromise = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await loadPromise;

    const logoutPromise = service.logout();
    httpMock.expectOne('/api/auth/logout').flush('Server Error', { status: 500, statusText: 'Server Error' });

    await expect(logoutPromise).rejects.toBeTruthy();
    httpMock.expectNone('/api/auth/me');
    expect(service.isLoggedIn()).toBe(true);
    expect(service.me().username).toBe('member@athar.cx.sa');
  });

  it('prevents an in-flight authenticated loadMe() from overwriting GUEST across logout', async () => {
    const staleLoad = service.loadMe();
    const staleReq = httpMock.expectOne('/api/auth/me');

    const logoutPromise = service.logout();
    staleReq.flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await staleLoad;
    expect(service.isLoggedIn()).toBe(false);

    httpMock.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await flushMicrotasks();

    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    await logoutPromise;

    expect(service.isLoggedIn()).toBe(false);
    expect(service.me().username).toBeNull();
  });

  it('authGuard redirects unauthenticated users to /login with returnUrl', async () => {
    const route = {} as ActivatedRouteSnapshot;
    const state = { url: '/member' } as RouterStateSnapshot;

    const guardPromise = TestBed.runInInjectionContext(() => authGuard(route, state));
    httpMock.expectOne('/api/auth/me').flush({ authenticated: false, username: null, roles: [] });
    const res = await guardPromise;

    expect(res).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(res as UrlTree)).toBe('/login?returnUrl=%2Fmember');
  });

  it('roleGuard enforces authentication and required role without issuing a duplicate GET', async () => {
    const route = {} as ActivatedRouteSnapshot;
    const state = { url: '/admin' } as RouterStateSnapshot;
    const guard = roleGuard('ROLE_STAFF');

    // Member without ROLE_STAFF is redirected to /member
    const p1 = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
    });
    await p1;

    const memberGuardPromise = TestBed.runInInjectionContext(() => guard(route, state));
    httpMock.expectNone('/api/auth/me');
    const memberRes = await memberGuardPromise;
    expect(memberRes).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(memberRes as UrlTree)).toBe('/member');

    // Staff with ROLE_STAFF is allowed
    const p2 = service.loadMe();
    httpMock.expectOne('/api/auth/me').flush({
      authenticated: true,
      username: 'staff@athar.cx.sa',
      roles: ['ROLE_STAFF'],
    });
    await p2;

    const staffGuardPromise = TestBed.runInInjectionContext(() => guard(route, state));
    httpMock.expectNone('/api/auth/me');
    const staffRes = await staffGuardPromise;
    expect(staffRes).toBe(true);
  });

  it('ignores an older loadMe() response resolving after a newer loadMe() in the same authEpoch', async () => {
    const first = service.loadMe();
    const second = service.loadMe();

    const reqs = httpMock.match('/api/auth/me');
    expect(reqs.length).toBe(2);

    // Newer request finishes first with member B
    reqs[1].flush({
      authenticated: true,
      username: 'new-member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'ACTIVE',
    });
    await second;
    expect(service.me().username).toBe('new-member@athar.cx.sa');

    // Older request finishes later with member A -> must be ignored
    reqs[0].flush({
      authenticated: true,
      username: 'stale-member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'EXPIRED',
    });
    await first;

    expect(service.me().username).toBe('new-member@athar.cx.sa');
    expect(service.memberStatus()).toBe('ACTIVE');
  });
});
