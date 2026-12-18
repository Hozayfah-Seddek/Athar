import { HttpClient, HttpHeaders, HttpParams, HttpXsrfTokenExtractor } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, switchMap, tap } from 'rxjs';
import { AuthMe } from '../models/athar.models';

const GUEST: AuthMe = { authenticated: false, username: null, roles: [], memberStatus: null, accountType: null };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly xsrf = inject(HttpXsrfTokenExtractor);
  private csrfPrimed = false;
  private primedCsrfToken: string | null = null;
  private hasLoadedMe = false;
  private authEpoch = 0;
  private fetchSeq = 0;
  private lastAppliedFetchSeq = 0;
  private logoutInFlight = 0;

  readonly me = signal<AuthMe>(GUEST);
  readonly sessionVersion = signal(0);
  readonly isLoggedIn = computed(() => this.me().authenticated);
  readonly isStaff = computed(() => this.me().roles.includes('ROLE_STAFF'));
  readonly memberStatus = computed(() => this.me().memberStatus ?? null);
  readonly isOrganization = computed(() => this.me().accountType === 'COMPANY');
  readonly hasUnlockedPortal = computed(
    () =>
      this.isStaff() ||
      (this.isLoggedIn() &&
        (this.memberStatus() == null || ['ACTIVE', 'GRACE_PERIOD'].includes(this.memberStatus()!))),
  );

  private async fetchMe(): Promise<AuthMe> {
    const epoch = this.authEpoch;
    const seq = ++this.fetchSeq;
    try {
      const state = await firstValueFrom(this.http.get<AuthMe>('/api/auth/me'));
      if (epoch !== this.authEpoch || this.logoutInFlight > 0 || seq <= this.lastAppliedFetchSeq) {
        return this.me();
      }
      this.lastAppliedFetchSeq = seq;
      this.csrfPrimed = true;
      this.primedCsrfToken = this.xsrf.getToken();
      const hadLoaded = this.hasLoadedMe;
      this.hasLoadedMe = true;
      this.applyMe(state, hadLoaded);
      return state;
    } catch (err) {
      if (epoch === this.authEpoch && this.logoutInFlight === 0 && seq > this.lastAppliedFetchSeq) {
        this.csrfPrimed = false;
        this.primedCsrfToken = null;
      }
      throw err;
    }
  }

  async loadMe(): Promise<AuthMe> {
    try {
      return await this.fetchMe();
    } catch {
      return this.me();
    }
  }

  async ensureCsrf(force = false): Promise<void> {
    const currentToken = this.xsrf.getToken();
    if (force || !this.csrfPrimed || !currentToken || currentToken !== this.primedCsrfToken) {
      await this.fetchMe();
    }
  }

  async login(email: string, password: string): Promise<AuthMe> {
    // Ensure XSRF-TOKEN cookie is present before submitting formLogin POST.
    await this.fetchMe();
    const loginEpoch = ++this.authEpoch;
    const body = new HttpParams().set('username', email.trim()).set('password', password);
    const headers = new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' });
    return firstValueFrom(
      this.http.post<void>('/api/auth/login', body.toString(), { headers }).pipe(
        switchMap(() => this.http.get<AuthMe>('/api/auth/me')),
        tap((state) => {
          if (loginEpoch === this.authEpoch && this.logoutInFlight === 0) {
            this.csrfPrimed = true;
            this.primedCsrfToken = this.xsrf.getToken();
            this.hasLoadedMe = true;
            this.applyMe(state, true);
          }
        }),
      ),
    );
  }

  async logout(): Promise<void> {
    this.authEpoch++;
    this.logoutInFlight++;
    try {
      await firstValueFrom(this.http.post<void>('/api/auth/logout', {}));
      this.authEpoch++;
      this.csrfPrimed = false;
      this.primedCsrfToken = null;
      this.hasLoadedMe = true;
      this.applyMe(GUEST, true);
    } finally {
      this.logoutInFlight--;
    }
    await this.loadMe();
  }

  private applyMe(next: AuthMe, allowNotify: boolean): void {
    const prev = this.me();
    const changed =
      prev.authenticated !== next.authenticated ||
      prev.username !== next.username ||
      prev.memberStatus !== next.memberStatus ||
      prev.accountType !== next.accountType ||
      prev.roles.join(',') !== next.roles.join(',');
    this.me.set(next);
    if (allowNotify && changed) {
      this.sessionVersion.update((v) => v + 1);
    }
  }
}
