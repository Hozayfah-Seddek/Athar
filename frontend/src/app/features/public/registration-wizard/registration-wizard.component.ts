import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OnboardingResult, Tier } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';

const DEFAULT_TIERS: Tier[] = [
  { id: 1, code: 'AFFILIATE', nameAr: 'منتسب', nameEn: 'Affiliate', annualFeeHalalas: 0, benefitsAr: '', status: 'PUBLISHED', visibility: 'PUBLIC' },
  { id: 2, code: 'AMBASSADOR', nameAr: 'سفير', nameEn: 'Ambassador', annualFeeHalalas: 30000, benefitsAr: '', status: 'PUBLISHED', visibility: 'PUBLIC' },
  { id: 3, code: 'SUPPORTER', nameAr: 'داعم', nameEn: 'Supporter', annualFeeHalalas: 100000, benefitsAr: '', status: 'PUBLISHED', visibility: 'PUBLIC' },
];

@Component({
  selector: 'athar-registration-wizard',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 class="text-3xl font-bold text-slate-900">التسجيل وإصدار العضوية</h1>
      <p class="mt-2 text-sm text-slate-600">أكمل الخطوات التالية للانضمام إلى جمعية تجربة العميل السعودية.</p>

      <nav aria-label="مراحل التسجيل" class="mt-6">
        <ol class="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
          <li
            class="rounded-xl border px-3 py-2.5"
            [attr.aria-current]="step() === 1 ? 'step' : null"
            [class.border-emerald-700]="step() === 1"
            [class.bg-emerald-50]="step() === 1"
            [class.text-emerald-900]="step() === 1"
          >
            1. اختيار الفئة
          </li>
          <li
            class="rounded-xl border px-3 py-2.5"
            [attr.aria-current]="step() === 2 ? 'step' : null"
            [class.border-emerald-700]="step() === 2"
            [class.bg-emerald-50]="step() === 2"
            [class.text-emerald-900]="step() === 2"
          >
            2. البيانات الشخصية
          </li>
          <li
            class="rounded-xl border px-3 py-2.5"
            [attr.aria-current]="step() === 3 ? 'step' : null"
            [class.border-emerald-700]="step() === 3"
            [class.bg-emerald-50]="step() === 3"
            [class.text-emerald-900]="step() === 3"
          >
            3. التأكيد والعضوية
          </li>
        </ol>
      </nav>

      @if (step() === 1) {
        <form (submit)="$event.preventDefault(); goToStep(2)" class="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <fieldset class="space-y-3">
            <legend class="mb-2 text-base font-bold text-slate-900">اختر فئة العضوية</legend>
            @for (tier of tiers(); track tier.code) {
              <label
                class="flex cursor-pointer items-center justify-between gap-4 rounded-xl border p-4 transition"
                [class.border-emerald-700]="selectedTier() === tier.code"
                [class.bg-emerald-50]="selectedTier() === tier.code"
              >
                <span class="flex items-center gap-3">
                  <input
                    type="radio"
                    name="tierCode"
                    [value]="tier.code"
                    [checked]="selectedTier() === tier.code"
                    (change)="selectedTier.set(tier.code)"
                    class="accent-emerald-700"
                  />
                  <span class="font-bold text-slate-900">{{ tier.nameAr }} ({{ tier.nameEn }})</span>
                </span>
                <span class="text-sm font-semibold text-emerald-800">
                  {{ tier.annualFeeHalalas === 0 ? 'مجاناً' : (tier.annualFeeHalalas / 100) + ' ر.س' }}
                </span>
              </label>
            }
          </fieldset>

          <button
            type="submit"
            class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
          >
            التالي: البيانات الشخصية
          </button>
        </form>
      }

      @if (step() === 2) {
        <form
          #detailsForm
          (submit)="submitRegistration($event, detailsForm)"
          novalidate
          class="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 #step2Heading tabindex="-1" class="text-lg font-bold text-slate-900">بيانات المتقدم</h2>

          @if (errorMsg()) {
            <div role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
              {{ errorMsg() }}
            </div>
          }

          <div>
            <label for="reg-name-ar" class="block text-sm font-semibold text-slate-800">
              الاسم الكامل بالعربية <span aria-hidden="true">*</span>
            </label>
            <span id="reg-name-ar-hint" class="mb-1 block text-xs text-slate-500">
              يظهر هذا الاسم في بطاقة العضوية الرقمية.
            </span>
            <input
              id="reg-name-ar"
              name="fullNameAr"
              type="text"
              required
              maxlength="160"
              autocomplete="name"
              aria-describedby="reg-name-ar-hint"
              [(ngModel)]="fullNameAr"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span role="img" aria-label="خطأ">❌</span> يرجى إدخال الاسم الكامل بالعربية.
            </div>
          </div>

          <div>
            <label for="reg-name-en" class="block text-sm font-semibold text-slate-800">
              الاسم بالإنجليزية (اختياري)
            </label>
            <input
              id="reg-name-en"
              name="fullNameEn"
              type="text"
              dir="ltr"
              maxlength="160"
              autocomplete="name"
              [(ngModel)]="fullNameEn"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label for="reg-email" class="block text-sm font-semibold text-slate-800">
              البريد الإلكتروني <span aria-hidden="true">*</span>
            </label>
            <span id="reg-email-hint" class="mb-1 block text-xs text-slate-500">
              مثال: name&#64;example.sa
            </span>
            <input
              id="reg-email"
              name="email"
              type="email"
              dir="ltr"
              required
              autocomplete="email"
              inputmode="email"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              aria-describedby="reg-email-hint"
              [(ngModel)]="email"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span role="img" aria-label="خطأ">❌</span> أدخل بريداً إلكترونياً صحيحاً مثل you&#64;example.com.
            </div>
          </div>

          <div>
            <label for="reg-phone" class="block text-sm font-semibold text-slate-800">
              رقم الجوال السعودي <span aria-hidden="true">*</span>
            </label>
            <span id="reg-phone-hint" class="mb-1 block text-xs text-slate-500">
              الصيغة المطلوبة: 05XXXXXXXX أو +9665XXXXXXXX
            </span>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              dir="ltr"
              required
              inputmode="tel"
              autocomplete="tel"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              pattern="^(\+9665|05)\d{8}$"
              aria-describedby="reg-phone-hint"
              [(ngModel)]="phone"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span role="img" aria-label="خطأ">❌</span> أدخل رقم جوال سعودي يبدأ بـ 05 أو +9665 متبوعاً بـ 8 أرقام.
            </div>
          </div>

          <div>
            <label for="reg-password" class="block text-sm font-semibold text-slate-800">
              كلمة المرور <span aria-hidden="true">*</span>
            </label>
            <ul id="reg-password-rules" class="mb-1.5 list-disc ps-5 text-xs text-slate-500">
              <li>10 أحرف على الأقل (حتى 72 حرفاً)</li>
            </ul>
            <input
              id="reg-password"
              name="password"
              type="password"
              required
              minlength="10"
              maxlength="72"
              autocomplete="new-password"
              aria-describedby="reg-password-rules"
              [(ngModel)]="password"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span role="img" aria-label="خطأ">❌</span> يجب أن تكون كلمة المرور 10 أحرف على الأقل.
            </div>
          </div>

          <div class="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              (click)="goToStep(1)"
              class="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              السابق
            </button>
            <button
              type="submit"
              [disabled]="submitting()"
              class="flex-1 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {{ submitting() ? 'جاري إصدار العضوية...' : 'إتمام التسجيل' }}
            </button>
          </div>
        </form>
      }

      @if (step() === 3 && result()) {
        <div class="mt-6 space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
          <h2 class="text-xl font-bold text-emerald-800">تم تسجيل عضويتك بنجاح</h2>
          <dl class="grid gap-3 rounded-xl bg-emerald-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-slate-500">رقم العضوية</dt>
              <dd class="mt-0.5 font-mono text-base font-bold text-slate-900" dir="ltr">{{ result()!.membershipNumber }}</dd>
            </div>
            <div>
              <dt class="text-slate-500">الحالة</dt>
              <dd class="mt-0.5 font-bold text-emerald-800">{{ result()!.status }}</dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="text-slate-500">المرجع المالي</dt>
              <dd class="mt-0.5 font-mono text-xs text-slate-700" dir="ltr">{{ result()!.paymentReference }}</dd>
            </div>
          </dl>
          <div class="flex flex-wrap gap-3">
            <a
              routerLink="/studio"
              class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
            >
              إنشاء بطاقة لينكدإن
            </a>
            <a
              routerLink="/login"
              class="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              تسجيل الدخول للوحة العضو
            </a>
          </div>
        </div>
      }
    </section>
  `,
})
export class RegistrationWizardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly step2Heading = viewChild<ElementRef<HTMLElement>>('step2Heading');

  protected readonly step = signal<1 | 2 | 3>(1);
  protected readonly tiers = signal<Tier[]>(DEFAULT_TIERS);
  protected readonly selectedTier = signal('AMBASSADOR');
  protected readonly submitting = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly result = signal<OnboardingResult | null>(null);

  protected fullNameAr = '';
  protected fullNameEn = '';
  protected email = '';
  protected phone = '';
  protected password = '';

  async ngOnInit(): Promise<void> {
    const queryTier = this.route.snapshot.queryParamMap.get('tier');
    if (queryTier) {
      this.selectedTier.set(queryTier.toUpperCase());
    }
    try {
      const list = await firstValueFrom(this.api.getPublicTiers());
      if (list.length > 0) {
        this.tiers.set(list);
      }
    } catch {
      // Keep default tiers offline.
    }
  }

  protected goToStep(next: 1 | 2 | 3): void {
    this.errorMsg.set(null);
    this.step.set(next);
    if (next === 2) {
      queueMicrotask(() => this.step2Heading()?.nativeElement.focus());
    }
  }

  protected async submitRegistration(event: Event, formEl: HTMLFormElement): Promise<void> {
    event.preventDefault();
    this.errorMsg.set(null);

    const controls = Array.from(formEl.querySelectorAll<HTMLInputElement>('input[required]'));
    const firstInvalid = controls.find((el) => !el.validity.valid);
    if (firstInvalid) {
      for (const el of controls) {
        el.classList.toggle('user-invalid-fallback', !el.validity.valid);
      }
      firstInvalid.focus();
      return;
    }

    this.submitting.set(true);
    try {
      const res = await firstValueFrom(
        this.api.onboard({
          fullNameAr: this.fullNameAr.trim(),
          fullNameEn: this.fullNameEn.trim() || undefined,
          email: this.email.trim(),
          phone: this.phone.trim(),
          password: this.password,
          tierCode: this.selectedTier(),
        }),
      );
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      this.result.set(res);
      this.step.set(3);
    } catch {
      this.errorMsg.set('تعذر إتمام التسجيل. تحقق من عدم تكرار البريد الإلكتروني وصحة البيانات.');
    } finally {
      this.submitting.set(false);
    }
  }
}
