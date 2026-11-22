import { HttpClient, HttpHeaders, HttpParams, HttpXsrfTokenExtractor } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, switchMap, tap } from 'rxjs';
import { AuthMe } from '../models/athar.models';

const GUEST: AuthMe = { authenticated: false, username: null, roles: [] };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly xsrf = inject(HttpXsrfTokenExtractor);
  private csrfPrimed = false;
  private primedCsrfToken: string | null = null;
  private authEpoch = 0;
  private logoutInFlight = 0;

  readonly me = signal<AuthMe>(GUEST);
  readonly isLoggedIn = computed(() => this.me().authenticated);
  readonly isStaff = computed(() => this.me().roles.includes('ROLE_STAFF'));

  private async fetchMe(): Promise<AuthMe> {
    const epoch = this.authEpoch;
    try {
      const state = await firstValueFrom(this.http.get<AuthMe>('/api/auth/me'));
      if (epoch !== this.authEpoch || this.logoutInFlight > 0) {
        return this.me();
      }
      this.csrfPrimed = true;
      this.primedCsrfToken = this.xsrf.getToken();
      this.me.set(state);
      return state;
    } catch (err) {
      if (epoch === this.authEpoch && this.logoutInFlight === 0) {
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
            this.me.set(state);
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
      this.me.set(GUEST);
    } finally {
      this.logoutInFlight--;
    }
    await this.loadMe();
  }
}
