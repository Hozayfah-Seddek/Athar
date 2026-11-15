import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { AuthMe } from '../models/athar.models';

const GUEST: AuthMe = { authenticated: false, username: null, roles: [] };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  readonly me = signal<AuthMe>(GUEST);
  readonly isLoggedIn = computed(() => this.me().authenticated);
  readonly isStaff = computed(() => this.me().roles.includes('ROLE_STAFF'));

  async loadMe(): Promise<AuthMe> {
    const res = await firstValueFrom(
      this.http.get<AuthMe>('/api/auth/me').pipe(
        catchError(() => of(GUEST)),
        tap((state) => this.me.set(state)),
      ),
    );
    return res;
  }

  async login(email: string, password: string): Promise<AuthMe> {
    // Ensure XSRF-TOKEN cookie is present before submitting formLogin POST.
    await this.loadMe();
    const body = new HttpParams().set('username', email.trim()).set('password', password);
    const headers = new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' });
    return firstValueFrom(
      this.http.post<void>('/api/auth/login', body.toString(), { headers }).pipe(
        switchMap(() => this.http.get<AuthMe>('/api/auth/me')),
        tap((state) => this.me.set(state)),
      ),
    );
  }

  async logout(): Promise<void> {
    await firstValueFrom(
      this.http.post<void>('/api/auth/logout', {}).pipe(
        catchError(() => of(void 0)),
        tap(() => this.me.set(GUEST)),
      ),
    );
  }
}
