import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'athar-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto grid min-h-[calc(100dvh-76px)] max-w-[1400px] items-center gap-10 bg-[#FAF8F5] px-4 py-10 sm:px-8 lg:grid-cols-2">
      <!-- Form Column (Right in RTL) -->
      <div class="mx-auto w-full max-w-md">
        <div class="mb-6">
          <img
            src="/brand/cxa-logo-indigo.svg"
            alt="جمعية تجربة العميل السعودية"
            class="h-11 min-w-[120px] w-auto object-contain"
          />
          <h1 class="mt-6 text-3xl font-bold text-[#23224E]">تسجيل الدخول</h1>
          <p class="mt-2 text-sm text-[#63616E]">
            ادخل إلى لوحة العضو أو لوحة العمليات لموظفي الجمعية.
          </p>
        </div>

        <div class="rounded-2xl border border-[#E4E1DB] bg-white p-6 shadow-sm sm:p-8">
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
            <div class="space-y-4 rounded-xl border border-[#3D3D96]/20 bg-[#EDEDF7] p-4 text-sm">
              <div>
                <p class="text-xs text-[#63616E]">أنت مسجل الدخول حالياً بالحساب:</p>
                <p class="mt-1 font-mono font-bold text-[#23224E]" dir="ltr">{{ auth.me().username }}</p>
              </div>
              <div class="flex flex-wrap gap-2">
                <a
                  [routerLink]="auth.isStaff() ? '/admin' : '/member'"
                  class="rounded-lg bg-[#3D3D96] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#32327D]"
                >
                  {{ auth.isStaff() ? 'الانتقال إلى لوحة العمليات' : 'الانتقال إلى لوحة العضو' }}
                </a>
                <button
                  type="button"
                  (click)="logout()"
                  [disabled]="submitting()"
                  class="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  تسجيل الخروج
                </button>
              </div>
            </div>
          } @else {
            <form #loginForm (submit)="submit($event, loginForm)" novalidate class="space-y-5">
              <div>
                <label for="login-email" class="block text-sm font-semibold text-[#23224E]">
                  البريد الإلكتروني <span aria-hidden="true">*</span>
                </label>
                <span id="login-email-hint" class="mb-1.5 block text-xs text-[#6b7280]">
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
                  class="w-full rounded-lg border border-gray-300 px-3.5 py-2.5 text-[#23224E]"
                />
                <div class="error-msg">
                  <span aria-hidden="true">✕</span> يرجى إدخال بريد إلكتروني صحيح.
                </div>
              </div>

              <div>
                <label for="login-password" class="block text-sm font-semibold text-[#23224E]">
                  كلمة المرور <span aria-hidden="true">*</span>
                </label>
                <span id="login-password-hint" class="mb-1.5 block text-xs text-[#6b7280]">
                  أدخل كلمة المرور الخاصة بحسابك
                </span>
                <div class="ui-field relative">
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
                  class="w-full rounded-lg border border-gray-300 py-2.5 ps-3.5 pe-12 text-[#23224E]"
                />
                  <button
                    type="button"
                    [attr.aria-pressed]="showPassword()"
                    [attr.aria-label]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                    [title]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                    (click)="showPassword.set(!showPassword())"
                    class="absolute inset-y-0 end-1 my-auto inline-grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#23224E]"
                  >
                    @if (showPassword()) { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.1M6.6 6.6A17.3 17.3 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></svg> } @else { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg> }
                  </button>
                </div>
                <div class="error-msg">
                  <span aria-hidden="true">✕</span> يرجى إدخال كلمة المرور.
                </div>
                <div class="mt-2 text-end">
                  <button type="button" (click)="forgotDialog.showModal()" class="text-sm font-semibold text-[#3D3D96] underline-offset-4 hover:underline">
                    نسيت كلمة المرور؟
                  </button>
                </div>
                <dialog #forgotDialog closedby="any" aria-labelledby="forgot-title" class="m-auto w-[min(92vw,26rem)] rounded-2xl border border-[#E4E1DB] p-6 shadow-2xl">
                  <h2 id="forgot-title" class="text-lg font-bold text-[#23224E]">استعادة كلمة المرور</h2>
                  <p class="mt-2 text-sm leading-relaxed text-[#63616E]">
                    لاستعادة كلمة المرور، تواصل مع فريق خدمة الأعضاء في الجمعية عبر البريد
                    <span class="font-semibold text-[#23224E]" dir="ltr">Care&#64;cxa.sa</span>
                    وسيساعدك في إعادة تعيينها.
                  </p>
                  <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button type="button" (click)="forgotDialog.close()" class="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">إغلاق</button>
                    <a [href]="forgotMailto()" class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#3D3D96] px-4 text-sm font-bold text-white hover:bg-[#32327D]">مراسلة الجمعية</a>
                  </div>
                </dialog>
              </div>

              <button
                type="submit"
                [disabled]="submitting()"
                class="w-full rounded-lg bg-[#3D3D96] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#32327D] disabled:opacity-50"
              >
                {{ submitting() ? 'جاري الدخول...' : 'دخول' }}
              </button>
            </form>
          }

          <p class="mt-5 text-center text-sm text-[#63616E]">
            ليس لديك حساب؟
            <a routerLink="/register" class="ms-1 font-semibold text-[#3D3D96] hover:underline">
              سجّل عضوية جديدة
            </a>
          </p>
        </div>
      </div>

      <!-- CXA Visual Showcase Column (Left in RTL, Desktop) -->
      <div class="hidden h-full items-center justify-center lg:flex">
        <img
          src="/cxa/login-members.png"
          alt="مجتمع جمعية تجربة العميل السعودية"
          class="max-h-[640px] w-full rounded-3xl object-cover shadow-2xl"
        />
      </div>
    </section>
  `,
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  private readonly paymentParam = toSignal(
    this.route.queryParamMap.pipe(map((q) => q.get('payment')?.toLowerCase() ?? null)),
    { initialValue: this.route.snapshot.queryParamMap.get('payment')?.toLowerCase() ?? null },
  );

  protected readonly paymentStatus = computed(() => this.paymentParam());
  protected readonly email = signal(this.route.snapshot.queryParamMap.get('email') ?? '');
  protected readonly forgotMailto = computed(() => {
    const subject = encodeURIComponent('استعادة كلمة المرور - منصة أثر');
    const body = encodeURIComponent(
      `السلام عليكم،\nأرغب في استعادة كلمة المرور لحسابي في منصة أثر.\nالبريد المسجل: ${this.email() || '-'}`,
    );
    return `mailto:Care@cxa.sa?subject=${subject}&body=${body}`;
  });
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
      this.toast.success('تم تسجيل الدخول', 'مرحباً بعودتك إلى منصة أثر.');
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
        const msg = 'البريد الإلكتروني أو كلمة المرور غير صحيحة، أو أن الحساب موقوف.';
        this.errorMsg.set(msg);
        this.toast.error('فشل تسجيل الدخول', msg);
      } else {
        const msg = 'تعذر تسجيل الدخول حالياً. تحقق من الاتصال وحاول مجدداً.';
        this.errorMsg.set(msg);
        this.toast.error('تعذر تسجيل الدخول', msg);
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
      this.toast.info('تم تسجيل الخروج', 'تم إنهاء جلستك بنجاح.');
    } catch {
      const msg = 'تعذر تسجيل الخروج حالياً. يرجى المحاولة مرة أخرى.';
      this.errorMsg.set(msg);
      this.toast.error('تعذر تسجيل الخروج', msg);
    } finally {
      this.submitting.set(false);
    }
  }
}
