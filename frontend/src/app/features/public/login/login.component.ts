import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'athar-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-emerald-800/10 bg-emerald-700 px-6 py-5 text-white">
          <h1 class="text-2xl font-bold">تسجيل الدخول</h1>
          <p class="mt-1 text-sm text-emerald-100">
            ادخل إلى لوحة العضو أو لوحة العمليات لموظفي الجمعية.
          </p>
        </div>

        <div class="p-6">
          @if (paymentStatus() === 'captured') {
            <div
              role="status"
              class="mb-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-800 ring-1 ring-slate-200"
            >
              تمت العودة من بوابة الدفع. سجّل الدخول للتحقق من حالة الدفع وتفعيل عضويتك من لوحة العضو.
            </div>
          } @else if (paymentStatus() === 'failed') {
            <div
              role="alert"
              class="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200"
            >
              لم تكتمل عملية الدفع. سجّل الدخول لإعادة المحاولة من لوحة العضو.
            </div>
          } @else if (paymentStatus() === 'initiated') {
            <div
              role="status"
              class="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200"
            >
              عملية الدفع قيد المعالجة. سجّل الدخول لمتابعة حالة عضويتك.
            </div>
          }

          @if (errorMsg()) {
            <div role="alert" class="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
              {{ errorMsg() }}
            </div>
          }

          @if (auth.isLoggedIn()) {
            <div class="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <div>
                <p class="text-xs text-slate-600">أنت مسجل الدخول حالياً بالحساب:</p>
                <p class="mt-1 font-mono font-bold text-slate-900" dir="ltr">{{ auth.me().username }}</p>
              </div>
              <div class="flex flex-wrap gap-2">
                <a
                  [routerLink]="auth.isStaff() ? '/admin' : '/member'"
                  class="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                >
                  {{ auth.isStaff() ? 'الانتقال إلى لوحة العمليات' : 'الانتقال إلى لوحة العضو' }}
                </a>
                <button
                  type="button"
                  (click)="logout()"
                  [disabled]="submitting()"
                  class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  تسجيل الخروج
                </button>
              </div>
            </div>
          } @else {

            <form #loginForm (submit)="submit($event, loginForm)" novalidate class="space-y-4">
              <div>
                <label for="login-email" class="block text-sm font-semibold text-slate-800">
                  البريد الإلكتروني <span aria-hidden="true">*</span>
                </label>
                <span id="login-email-hint" class="mb-1 block text-xs text-slate-500">
                  البريد المستخدم أثناء تسجيل العضوية
                </span>
                <input
                  id="login-email"
                  name="username"
                  type="email"
                  dir="ltr"
                  required
                  autocomplete="username"
                  inputmode="email"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  aria-describedby="login-email-hint"
                  [ngModel]="email()"
                  (ngModelChange)="email.set($event)"
                  (input)="onFieldInput($event)"
                  class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                />
                <div class="error-msg">
                  <span aria-hidden="true">✕</span> يرجى إدخال بريد إلكتروني صحيح.
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between">
                  <label for="login-password" class="block text-sm font-semibold text-slate-800">
                    كلمة المرور <span aria-hidden="true">*</span>
                  </label>
                  <button
                    type="button"
                    [attr.aria-pressed]="showPassword()"
                    (click)="showPassword.set(!showPassword())"
                    class="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    {{ showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور' }}
                  </button>
                </div>
                <span id="login-password-hint" class="mb-1 block text-xs text-slate-500">
                  أدخل كلمة المرور الخاصة بحسابك
                </span>
                <input
                  id="login-password"
                  name="password"
                  [type]="showPassword() ? 'text' : 'password'"
                  required
                  autocomplete="current-password"
                  aria-describedby="login-password-hint"
                  [ngModel]="password()"
                  (ngModelChange)="password.set($event)"
                  (input)="onFieldInput($event)"
                  class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                />
                <div class="error-msg">
                  <span aria-hidden="true">✕</span> يرجى إدخال كلمة المرور.
                </div>
              </div>

              <button
                type="submit"
                [disabled]="submitting()"
                class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
              >
                {{ submitting() ? 'جاري الدخول...' : 'دخول' }}
              </button>
            </form>
          }

          <p class="mt-4 text-center text-sm text-slate-600">
            ليس لديك حساب؟
            <a routerLink="/register" class="ms-1 font-semibold text-emerald-700 hover:underline">
              سجّل عضوية جديدة
            </a>
          </p>
        </div>
      </div>
    </section>
  `,
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly paymentParam = toSignal(
    this.route.queryParamMap.pipe(map((q) => q.get('payment')?.toLowerCase() ?? null)),
    { initialValue: this.route.snapshot.queryParamMap.get('payment')?.toLowerCase() ?? null },
  );

  protected readonly paymentStatus = computed(() => this.paymentParam());
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMsg = signal<string | null>(null);

  protected onFieldInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    if (el.validity.valid) {
      el.classList.remove('user-invalid-fallback');
    }
  }

  protected async submit(event: Event, formEl: HTMLFormElement): Promise<void> {
    event.preventDefault();
    this.errorMsg.set(null);

    const controls = Array.from(formEl.querySelectorAll<HTMLInputElement>('input[required]'));
    const firstInvalid = controls.find((el) => !el.validity.valid);
    for (const el of controls) {
      el.classList.toggle('user-invalid-fallback', !el.validity.valid);
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    this.submitting.set(true);
    try {
      const me = await this.auth.login(this.email().trim(), this.password());
      this.password.set('');
      this.showPassword.set(false);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      if (
        returnUrl &&
        returnUrl.startsWith('/') &&
        !returnUrl.startsWith('//') &&
        !returnUrl.startsWith('/\\')
      ) {
        await this.router.navigateByUrl(returnUrl);
      } else if (me.roles.includes('ROLE_STAFF')) {
        await this.router.navigateByUrl('/admin');
      } else {
        await this.router.navigateByUrl('/member');
      }
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this.errorMsg.set('البريد الإلكتروني أو كلمة المرور غير صحيحة، أو أن الحساب موقوف.');
      } else {
        this.errorMsg.set('تعذر تسجيل الدخول حالياً. تحقق من الاتصال وحاول مجدداً.');
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected async logout(): Promise<void> {
    this.errorMsg.set(null);
    this.submitting.set(true);
    try {
      await this.auth.logout();
      this.password.set('');
      this.showPassword.set(false);
    } catch {
      this.errorMsg.set('تعذر تسجيل الخروج حالياً. يرجى المحاولة مرة أخرى.');
    } finally {
      this.submitting.set(false);
    }
  }
}
