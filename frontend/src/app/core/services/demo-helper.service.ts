import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthMe } from '../models/athar.models';
import { AuthService } from './auth.service';

export type DemoPersona =
  | 'GUEST'
  | 'ACTIVE_MEMBER'
  | 'PENDING_PAYMENT'
  | 'GRACE_PERIOD'
  | 'COMPANY_MEMBER'
  | 'STAFF';

export type RegistrationPreset =
  | 'INDIVIDUAL_AMBASSADOR'
  | 'INDIVIDUAL_AFFILIATE'
  | 'COMPANY_SUPPORTER';

export interface CheckInLinkResponse {
  activityId: string;
  token: string;
  titleAr: string;
}

export function generateValidSaudiNationalId(prefix: '10' | '20' = '10'): string {
  let base = prefix;
  for (let i = 0; i < 7; i++) {
    base += String(Math.floor(Math.random() * 10));
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const digit = base.charCodeAt(i) - 48;
    if (i % 2 === 0) {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    } else {
      sum += digit;
    }
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return base + String(checkDigit);
}

@Injectable({ providedIn: 'root' })
export class DemoHelperService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private nonce = 0;

  readonly enabled = signal(false);
  readonly busy = signal(false);

  readonly registrationFillRequest = signal<{ preset: RegistrationPreset; nonce: number } | null>(
    null,
  );
  readonly aiPromptRequest = signal<{ prompt: string; autoSend: boolean; nonce: number } | null>(
    null,
  );

  async checkEnabled(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{ enabled: boolean }>('/api/public/demo/status'),
      );
      this.enabled.set(Boolean(res?.enabled));
    } catch {
      this.enabled.set(false);
    }
  }

  async seed(): Promise<{ membersCount: number; activitiesCount: number }> {
    this.busy.set(true);
    try {
      await this.auth.ensureCsrf(true);
      return await firstValueFrom(
        this.http.post<{ membersCount: number; activitiesCount: number }>(
          '/api/public/demo/seed',
          {},
        ),
      );
    } finally {
      this.busy.set(false);
    }
  }

  async impersonate(persona: DemoPersona): Promise<AuthMe> {
    this.busy.set(true);
    try {
      await this.auth.ensureCsrf(true);
      await firstValueFrom(
        this.http.post<AuthMe>('/api/public/demo/impersonate', { persona }),
      );
      return await this.auth.loadMe();
    } finally {
      this.busy.set(false);
    }
  }

  async createCheckInLink(): Promise<CheckInLinkResponse> {
    this.busy.set(true);
    try {
      await this.auth.ensureCsrf(true);
      return await firstValueFrom(
        this.http.post<CheckInLinkResponse>('/api/public/demo/checkin-link', {}),
      );
    } finally {
      this.busy.set(false);
    }
  }

  requestRegistrationFill(preset: RegistrationPreset): void {
    this.registrationFillRequest.set({ preset, nonce: ++this.nonce });
  }

  requestAiPrompt(prompt: string, autoSend = true): void {
    this.aiPromptRequest.set({ prompt, autoSend, nonce: ++this.nonce });
  }
}
