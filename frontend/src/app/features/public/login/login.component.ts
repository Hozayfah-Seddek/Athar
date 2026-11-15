import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'athar-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 class="text-2xl font-bold text-slate-900">تسجيل الدخول</h1>
        <p class="mt-1 text-sm text-slate-600">ادخل إلى لوحة العضو أو لوحة العمليات لموظفي الجمعية.</p>

        @if (errorMsg()) {
          <div role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
            {{ errorMsg() }}
          </div>
        }

        <form (submit)="submit($event)" class="mt-6 space-y-4">
          <div>
            <label for="login-email" class="block text-sm font-semibold text-slate-800">البريد الإلكتروني</label>
            <input
              id="login-email"
              name="username"
              type="email"
              dir="ltr"
              required
              autocomplete="username"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              [(ngModel)]="email"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <div class="flex items-center justify-between">
              <label for="login-password" class="block text-sm font-semibold text-slate-800">كلمة المرور</label>
              <button
                type="button"
                [attr.aria-pressed]="showPassword()"
                (click)="showPassword.set(!showPassword())"
                class="text-xs font-semibold text-emerald-700 hover:underline"
              >
                {{ showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور' }}
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              [type]="showPassword() ? 'text' : 'password'"
              required
              autocomplete="current-password"
              [(ngModel)]="password"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <button
            type="submit"
            [disabled]="submitting()"
            class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            {{ submitting() ? 'جاري الدخول...' : 'دخول' }}
          </button>
        </form>

        <div class="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <p class="font-semibold text-slate-800">حسابات التجربة المحلية (بعد تشغيل seed-data.sh):</p>
          <p class="mt-1 font-mono" dir="ltr">member&#64;athar.cx.sa / Athar2026!</p>
          <p class="font-mono" dir="ltr">staff&#64;athar.cx.sa / Athar2026!</p>
        </div>

        <p class="mt-4 text-center text-sm text-slate-600">
          ليس لديك حساب؟
          <a routerLink="/register" class="font-semibold text-emerald-700 hover:underline">سجّل عضوية جديدة</a>
        </p>
      </div>
    </section>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMsg = signal<string | null>(null);

  protected email = '';
  protected password = '';

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMsg.set(null);
    this.submitting.set(true);
    try {
      const me = await this.auth.login(this.email, this.password);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      if (returnUrl) {
        await this.router.navigateByUrl(returnUrl);
      } else if (me.roles.includes('ROLE_STAFF')) {
        await this.router.navigateByUrl('/admin');
      } else {
        await this.router.navigateByUrl('/member');
      }
    } catch {
      this.errorMsg.set('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    } finally {
      this.submitting.set(false);
    }
  }
}
