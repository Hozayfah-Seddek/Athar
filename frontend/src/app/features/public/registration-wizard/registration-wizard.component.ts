import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OnboardingRequest, OnboardingResult, Tier } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';

const DEFAULT_TIERS: Tier[] = [
  {
    id: 1,
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 0,
    benefitsAr: 'نشرة شهرية، حضور الفعاليات العامة',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
  {
    id: 2,
    code: 'AMBASSADOR',
    nameAr: 'سفير',
    nameEn: 'Ambassador',
    annualFeeHalalas: 30000,
    benefitsAr: 'أولوية التسجيل في الورش، شارة سفير، فرص تطوع',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
  {
    id: 3,
    code: 'SUPPORTER',
    nameAr: 'داعم',
    nameEn: 'Supporter',
    annualFeeHalalas: 100000,
    benefitsAr: 'جميع مزايا السفير، ظهور في تقرير الأثر السنوي، مقعد في اللقاء السنوي',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
  },
];

@Component({
  selector: 'athar-registration-wizard',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div class="text-start">
        <span class="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          عضوية جمعية تجربة العميل السعودية
        </span>
        <h1 class="mt-2 text-3xl font-bold text-slate-900">التسجيل وإصدار العضوية</h1>
        <p class="mt-1 text-sm text-slate-600">
          أكمل الخطوات الثلاث للانضمام إلى منصة أثر وإصدار رقم عضويتك الرسمي.
        </p>
      </div>

      <!-- Qistas-inspired Wizard Progress Stepper -->
      <nav aria-label="مراحل التسجيل" class="mt-6">
        <ol class="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
          <li>
            <button
              type="button"
              [disabled]="step() === 1 || step() === 3 || submitting()"
              [attr.aria-current]="step() === 1 ? 'step' : null"
              (click)="step() === 2 && !submitting() && goToStep(1)"
              class="flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 transition disabled:cursor-default"
              [class.border-emerald-700]="step() === 1"
              [class.bg-emerald-50]="step() === 1"
              [class.text-emerald-900]="step() === 1"
              [class.border-emerald-200]="step() > 1"
              [class.bg-white]="step() > 1"
              [class.text-emerald-700]="step() > 1"
              [class.hover:bg-emerald-50]="step() === 2"
            >
              @if (step() > 1) {
                <span aria-hidden="true">✓</span>
              } @else {
                <span aria-hidden="true" class="font-mono">01</span>
              }
              <span>البيانات الشخصية</span>
            </button>
          </li>
          <li
            class="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 transition"
            [attr.aria-current]="step() === 2 ? 'step' : null"
            [class.border-emerald-700]="step() === 2"
            [class.bg-emerald-50]="step() === 2"
            [class.text-emerald-900]="step() === 2"
            [class.border-emerald-200]="step() === 3"
            [class.bg-white]="step() === 3"
            [class.text-emerald-700]="step() === 3"
            [class.border-slate-200]="step() < 2"
            [class.bg-white]="step() < 2"
            [class.text-slate-500]="step() < 2"
          >
            @if (step() === 3) {
              <span aria-hidden="true">✓</span>
            } @else {
              <span aria-hidden="true" class="font-mono">02</span>
            }
            <span>فئة العضوية</span>
          </li>
          <li
            class="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 transition"
            [attr.aria-current]="step() === 3 ? 'step' : null"
            [class.border-emerald-700]="step() === 3"
            [class.bg-emerald-50]="step() === 3"
            [class.text-emerald-900]="step() === 3"
            [class.border-slate-200]="step() < 3"
            [class.bg-white]="step() < 3"
            [class.text-slate-500]="step() < 3"
          >
            <span aria-hidden="true" class="font-mono">03</span>
            <span>التأكيد والعضوية</span>
          </li>
        </ol>
      </nav>

      <!-- Step 1: Personal Info -->
      @if (step() === 1) {
        <form
          #step1Form
          (submit)="continueToTierStep($event, step1Form)"
          novalidate
          class="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div class="border-b border-slate-100 pb-3">
            <h2 #step1Heading tabindex="-1" class="text-lg font-bold text-slate-900">
              1. البيانات الشخصية للمتقدم
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              الحقول المميزة بعلامة <span aria-hidden="true">*</span> مطلوبة لإصدار العضوية.
            </p>
          </div>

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
              يظهر هذا الاسم في الشهادة وبطاقة العضوية الرقمية.
            </span>
            <input
              id="reg-name-ar"
              name="fullNameAr"
              type="text"
              required
              maxlength="160"
              autocomplete="name"
              aria-describedby="reg-name-ar-hint"
              [ngModel]="fullNameAr()"
              (ngModelChange)="fullNameAr.set($event)"
              (input)="onFieldInput($event)"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span aria-hidden="true">✕</span> يرجى إدخال الاسم الكامل بالعربية.
            </div>
          </div>

          <div>
            <label for="reg-name-en" class="block text-sm font-semibold text-slate-800">
              الاسم بالإنجليزية (اختياري)
            </label>
            <span id="reg-name-en-hint" class="mb-1 block text-xs text-slate-500">
              مثال: Khalid Alharbi — يُستخدم اختيارياً في بطاقة لينكدإن.
            </span>
            <input
              id="reg-name-en"
              name="fullNameEn"
              type="text"
              dir="ltr"
              maxlength="160"
              autocomplete="name"
              aria-describedby="reg-name-en-hint"
              [ngModel]="fullNameEn()"
              (ngModelChange)="fullNameEn.set($event)"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div class="grid gap-5 sm:grid-cols-2">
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
                maxlength="254"
                autocomplete="email"
                inputmode="email"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                aria-describedby="reg-email-hint"
                [ngModel]="email()"
                (ngModelChange)="email.set($event)"
                (input)="onFieldInput($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> أدخل بريداً إلكترونياً صحيحاً مثل you&#64;example.sa.
              </div>
            </div>

            <div>
              <label for="reg-phone" class="block text-sm font-semibold text-slate-800">
                رقم الجوال السعودي <span aria-hidden="true">*</span>
              </label>
              <span id="reg-phone-hint" class="mb-1 block text-xs text-slate-500">
                الصيغة: 05XXXXXXXX أو +9665XXXXXXXX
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
                pattern="^(\\+9665|05)\\d{8}$"
                aria-describedby="reg-phone-hint"
                [ngModel]="phone()"
                (ngModelChange)="phone.set($event)"
                (input)="onFieldInput($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> أدخل رقم جوال سعودي يبدأ بـ 05 أو +9665 متبوعاً بـ 8 أرقام.
              </div>
            </div>
          </div>

          <div>
            <label for="reg-national-id" class="block text-sm font-semibold text-slate-800">
              رقم الهوية الوطنية أو الإقامة (اختياري)
            </label>
            <span id="reg-national-id-hint" class="mb-1 block text-xs text-slate-500">
              اختياري — 10 أرقام تبدأ بـ 1 أو 2 (يُفحص التنسيق فقط ولا يُرسل أو يُخزّن).
            </span>
            <input
              id="reg-national-id"
              name="nationalId"
              type="text"
              dir="ltr"
              inputmode="numeric"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              pattern="^[12]\\d{9}$"
              maxlength="10"
              aria-describedby="reg-national-id-hint"
              [ngModel]="nationalId()"
              (ngModelChange)="nationalId.set($event)"
              (input)="onFieldInput($event)"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span aria-hidden="true">✕</span> أدخل رقم هوية وطنية أو إقامة صحيحاً (10 أرقام تبدأ بـ 1 أو 2).
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between">
              <label for="reg-password" class="block text-sm font-semibold text-slate-800">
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
            <ul id="reg-password-rules" class="mb-1.5 list-disc ps-5 text-xs text-slate-500">
              <li>10 أحرف على الأقل (حتى 72 حرفاً)</li>
            </ul>
            <input
              id="reg-password"
              name="password"
              [type]="showPassword() ? 'text' : 'password'"
              required
              minlength="10"
              maxlength="72"
              autocomplete="new-password"
              aria-describedby="reg-password-rules"
              [ngModel]="password()"
              (ngModelChange)="password.set($event)"
              (input)="onFieldInput($event)"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div class="error-msg">
              <span aria-hidden="true">✕</span> يجب أن تكون كلمة المرور 10 أحرف على الأقل.
            </div>
          </div>

          <button
            type="submit"
            class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
          >
            التالي: مراجعة واختيار الفئة
          </button>
        </form>
      }

      <!-- Step 2: Qistas-inspired Tier Selection Cards & Review Summary -->
      @if (step() === 2) {
        <form
          (submit)="submitRegistration($event)"
          class="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div class="border-b border-slate-100 pb-3">
            <h2 #step2Heading tabindex="-1" class="text-lg font-bold text-slate-900">
              2. مراجعة البيانات واختيار فئة العضوية
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              اختر الفئة المناسبة وراجع ملخص طلبك قبل التأكيد أو الدفع.
            </p>
          </div>

          @if (errorMsg()) {
            <div role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
              {{ errorMsg() }}
            </div>
          }

          <fieldset [disabled]="submitting()" class="space-y-3">
            <legend class="mb-2 text-base font-bold text-slate-900">فئة العضوية السنوية</legend>
            @if (tiers().length === 0) {
              <div role="status" class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                لا توجد فئات عضوية متاحة للتسجيل حالياً. يرجى المحاولة لاحقاً.
              </div>
            }
            @for (tier of tiers(); track tier.code) {
              <label
                class="block cursor-pointer rounded-xl border p-4 transition"
                [class.border-emerald-700]="selectedTier() === tier.code"
                [class.bg-emerald-50]="selectedTier() === tier.code"
                [class.ring-1]="selectedTier() === tier.code"
                [class.ring-emerald-700]="selectedTier() === tier.code"
                [class.border-slate-200]="selectedTier() !== tier.code"
                [class.hover:border-slate-300]="selectedTier() !== tier.code"
              >
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <span class="flex items-center gap-3">
                    <input
                      type="radio"
                      name="tierCode"
                      [value]="tier.code"
                      [checked]="selectedTier() === tier.code"
                      [disabled]="submitting()"
                      (change)="selectTier(tier.code)"
                      class="accent-emerald-700"
                    />
                    <span class="font-bold text-slate-900">{{ tier.nameAr }}</span>
                    <span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {{ tier.nameEn }}
                    </span>
                    @if (tier.code === 'AMBASSADOR') {
                      <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        الأكثر شيوعاً
                      </span>
                    }
                  </span>
                  <span class="text-sm font-bold text-emerald-800">
                    {{ tier.annualFeeHalalas === 0 ? 'مجاناً' : (tier.annualFeeHalalas / 100) + ' ر.س / سنوياً' }}
                  </span>
                </div>

                @if (tierBenefits()[tier.code]?.length) {
                  <ul class="mt-2.5 space-y-1 ps-7 text-xs text-slate-600">
                    @for (benefit of tierBenefits()[tier.code]; track benefit) {
                      <li class="flex items-start gap-1.5">
                        <span aria-hidden="true" class="text-emerald-700">✓</span>
                        <span>{{ benefit }}</span>
                      </li>
                    }
                  </ul>
                }
              </label>
            }
          </fieldset>

          <!-- Qistas-style Applicant & Order Review Summary -->
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div class="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 class="text-sm font-bold text-slate-900">ملخص الطلب</h3>
              <button
                type="button"
                [disabled]="submitting()"
                (click)="goToStep(1)"
                class="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50"
              >
                تعديل البيانات
              </button>
            </div>
            <dl class="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt class="text-slate-500">المتقدم</dt>
                <dd class="font-semibold text-slate-900">{{ fullNameAr() }}</dd>
              </div>
              <div>
                <dt class="text-slate-500">البريد الإلكتروني</dt>
                <dd class="font-mono text-slate-900" dir="ltr">{{ email() }}</dd>
              </div>
              <div>
                <dt class="text-slate-500">رقم الجوال</dt>
                <dd class="font-mono text-slate-900" dir="ltr">{{ phone() }}</dd>
              </div>
              <div>
                <dt class="text-slate-500">الرسوم السنوية</dt>
                <dd class="font-bold text-emerald-800">
                  @if (selectedTierObj(); as tier) {
                    @if (tier.annualFeeHalalas === 0) {
                      مجاناً (تفعيل فوري)
                    } @else {
                      {{ tier.annualFeeHalalas / 100 }} ر.س (الدفع عبر Tap)
                    }
                  } @else {
                    غير محددة
                  }
                </dd>
              </div>
            </dl>
          </div>

          <div class="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              [disabled]="submitting()"
              (click)="goToStep(1)"
              class="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              السابق
            </button>
            <button
              type="submit"
              [disabled]="submitting() || !selectedTierObj()"
              class="flex-1 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              @if (submitting()) {
                جاري تسجيل العضوية...
              } @else if (selectedTierObj()?.annualFeeHalalas === 0) {
                إتمام التسجيل وتفعيل العضوية
              } @else {
                إتمام التسجيل والمتابعة للدفع
              }
            </button>
          </div>
        </form>
      }

      <!-- Step 3: Confirmation / Tap Checkout Redirect -->
      @if (step() === 3 && result(); as res) {
        <div class="mt-6 space-y-5 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
          @if (safeCheckoutUrl(); as checkoutUrl) {
            <h2 #step3Heading tabindex="-1" class="text-xl font-bold text-slate-900">
              جاري التحويل إلى بوابة الدفع...
            </h2>
            <p class="text-sm text-slate-600">
              تم إنشاء طلب عضويتك برقم
              <span class="font-mono font-bold text-slate-900" dir="ltr">{{ res.membershipNumber }}</span>
              وبحالة <span class="font-semibold">{{ statusLabel() }}</span>. إذا لم يتم تحويلك تلقائياً، استخدم الرابط أدناه.
            </p>
            <a
              [href]="checkoutUrl"
              class="inline-flex rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
            >
              الانتقال إلى الدفع الآن
            </a>
          } @else if (res.status === 'PENDING_PAYMENT' || res.checkoutUrl) {
            <div role="alert" class="space-y-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
              <h2 #step3Heading tabindex="-1" class="text-lg font-bold text-amber-950">
                تعذر فتح رابط الدفع تلقائياً
              </h2>
              <p>
                تم إنشاء طلب عضويتك مسبقاً برقم
                <span class="font-mono font-bold text-slate-900" dir="ltr">{{ res.membershipNumber }}</span>
                — لا تقم بإعادة التسجيل بالبريد نفسه. سجّل الدخول لإكمال الدفع من لوحة العضو.
              </p>
              <dl class="grid gap-2 rounded-lg bg-white/70 p-3 text-xs sm:grid-cols-2">
                <div>
                  <dt class="text-slate-500">الفئة والحالة</dt>
                  <dd class="mt-0.5 font-bold text-slate-900">
                    {{ confirmedTier()?.nameAr }} — {{ statusLabel() }}
                  </dd>
                </div>
                <div>
                  <dt class="text-slate-500">المرجع المالي</dt>
                  <dd class="mt-0.5 font-mono text-slate-800" dir="ltr">{{ res.paymentReference }}</dd>
                </div>
              </dl>
            </div>
            <div class="flex flex-wrap gap-3">
              <a
                routerLink="/login"
                [queryParams]="{ returnUrl: '/member' }"
                class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                تسجيل الدخول لإكمال الدفع
              </a>
            </div>
          } @else {
            <div class="flex items-center gap-3">
              <span
                aria-hidden="true"
                class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-emerald-700"
              >
                ✓
              </span>
              <div>
                <h2 #step3Heading tabindex="-1" class="text-xl font-bold text-emerald-800">
                  تم تسجيل عضويتك بنجاح
                </h2>
                <p class="text-xs text-slate-600">مرحباً بك في جمعية تجربة العميل السعودية.</p>
              </div>
            </div>

            <dl class="grid gap-3 rounded-xl bg-emerald-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt class="text-slate-500">رقم العضوية</dt>
                <dd class="mt-0.5 font-mono text-base font-bold text-slate-900" dir="ltr">
                  {{ res.membershipNumber }}
                </dd>
              </div>
              <div>
                <dt class="text-slate-500">الفئة والحالة</dt>
                <dd class="mt-0.5 font-bold text-emerald-800">
                  {{ confirmedTier()?.nameAr }} — {{ statusLabel() }}
                </dd>
              </div>
              <div class="sm:col-span-2">
                <dt class="text-slate-500">المرجع المالي</dt>
                <dd class="mt-0.5 font-mono text-xs text-slate-700" dir="ltr">
                  {{ res.paymentReference }}
                </dd>
              </div>
            </dl>

            <div class="flex flex-wrap gap-3">
              <a
                routerLink="/login"
                class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                تسجيل الدخول للوحة العضو
              </a>
              <a
                routerLink="/studio"
                class="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                إنشاء بطاقة لينكدإن
              </a>
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class RegistrationWizardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  private readonly step1Heading = viewChild<ElementRef<HTMLElement>>('step1Heading');
  private readonly step2Heading = viewChild<ElementRef<HTMLElement>>('step2Heading');
  private readonly step3Heading = viewChild<ElementRef<HTMLElement>>('step3Heading');

  protected readonly step = signal<1 | 2 | 3>(1);
  protected readonly tiers = signal<Tier[]>(DEFAULT_TIERS);
  protected readonly selectedTier = signal('AMBASSADOR');
  protected readonly submittedTier = signal<Tier | null>(null);
  protected readonly submitting = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly result = signal<OnboardingResult | null>(null);
  private tierTouched = false;

  protected readonly fullNameAr = signal('');
  protected readonly fullNameEn = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly nationalId = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);

  protected readonly selectedTierObj = computed<Tier | undefined>(
    () => this.tiers().find((t) => t.code === this.selectedTier()),
  );
  protected readonly confirmedTier = computed(() => this.submittedTier() ?? this.selectedTierObj());
  protected readonly safeCheckoutUrl = computed(() =>
    this.resolveSafeCheckoutUrl(this.result()?.checkoutUrl),
  );

  protected readonly tierBenefits = computed<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {};
    for (const t of this.tiers()) {
      map[t.code] = (t.benefitsAr ?? '')
        .split(/[،,\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }
    return map;
  });

  protected readonly statusLabel = computed(() => {
    const st = this.result()?.status;
    if (st === 'ACTIVE') return 'نشطة';
    if (st === 'PENDING_PAYMENT') return 'بانتظار الدفع';
    return st ?? '';
  });

  async ngOnInit(): Promise<void> {
    const queryTier = this.route.snapshot.queryParamMap.get('tier');
    this.selectedTier.set(this.resolveTierCode(this.tiers(), queryTier));
    try {
      const list = await firstValueFrom(this.api.getPublicTiers());
      this.tiers.set(list);
      const preferred = this.tierTouched ? this.selectedTier() : (queryTier ?? this.selectedTier());
      this.selectedTier.set(this.resolveTierCode(list, preferred));
    } catch {
      this.tiers.set(DEFAULT_TIERS);
      const preferred = this.tierTouched ? this.selectedTier() : (queryTier ?? this.selectedTier());
      this.selectedTier.set(this.resolveTierCode(DEFAULT_TIERS, preferred));
    }
  }

  protected selectTier(code: string): void {
    if (this.submitting()) return;
    this.tierTouched = true;
    this.selectedTier.set(code);
  }

  private resolveTierCode(available: Tier[], preferred?: string | null): string {
    if (available.length === 0) {
      return '';
    }
    const normalized = preferred?.trim().toUpperCase();
    if (normalized) {
      const match = available.find((t) => t.code.toUpperCase() === normalized);
      if (match) {
        return match.code;
      }
    }
    const defaultTier = available.find((t) => t.code.toUpperCase() === 'AMBASSADOR');
    return defaultTier ? defaultTier.code : available[0].code;
  }

  private syncPasswordValidity(el: HTMLInputElement): void {
    if (el.value.length === 0) {
      el.setCustomValidity('');
    } else if (el.value.trim().length === 0 || el.value.length < 10 || el.value.length > 72) {
      el.setCustomValidity('يجب أن تكون كلمة المرور بين 10 و72 حرفاً.');
    } else {
      el.setCustomValidity('');
    }
  }

  protected onFieldInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    if (el.name === 'password') {
      this.syncPasswordValidity(el);
    }
    if (el.validity.valid) {
      el.classList.remove('user-invalid-fallback');
    }
  }

  protected continueToTierStep(event: Event, formEl: HTMLFormElement): void {
    event.preventDefault();
    this.errorMsg.set(null);

    const controls = Array.from(formEl.querySelectorAll<HTMLInputElement>('input'));
    for (const el of controls) {
      if (el.name === 'password') {
        this.syncPasswordValidity(el);
      }
      el.classList.toggle('user-invalid-fallback', !el.validity.valid);
    }
    const firstInvalid = controls.find((el) => !el.validity.valid);
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    this.goToStep(2);
  }

  protected goToStep(next: 1 | 2 | 3): void {
    if (this.submitting()) return;
    this.errorMsg.set(null);
    this.step.set(next);
    queueMicrotask(() => {
      if (next === 1) this.step1Heading()?.nativeElement.focus();
      if (next === 2) this.step2Heading()?.nativeElement.focus();
      if (next === 3) this.step3Heading()?.nativeElement.focus();
    });
  }

  protected async submitRegistration(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;

    const tierSnapshot = this.selectedTierObj();
    if (!tierSnapshot) {
      this.errorMsg.set('لا توجد فئة عضوية متاحة للتسجيل حالياً.');
      return;
    }

    const payload: OnboardingRequest = {
      fullNameAr: this.fullNameAr().trim(),
      fullNameEn: this.fullNameEn().trim() || undefined,
      email: this.email().trim(),
      phone: this.phone().trim(),
      password: this.password(),
      tierCode: tierSnapshot.code,
    };

    this.errorMsg.set(null);
    this.submitting.set(true);

    try {
      await this.auth.ensureCsrf();
      const res = await this.postOnboardingWithCsrfRetry(payload);
      this.submittedTier.set(tierSnapshot);
      this.result.set(res);
      this.step.set(3);
      const safeUrl = this.resolveSafeCheckoutUrl(res.checkoutUrl);
      if (safeUrl) {
        this.redirectToCheckout(safeUrl);
        return;
      }
      queueMicrotask(() => this.step3Heading()?.nativeElement.focus());
    } catch (err) {
      this.errorMsg.set(this.mapError(err));
    } finally {
      this.submitting.set(false);
    }
  }

  private async postOnboardingWithCsrfRetry(payload: OnboardingRequest): Promise<OnboardingResult> {
    try {
      return await firstValueFrom(this.api.onboard(payload));
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 403) {
        await this.auth.ensureCsrf(true);
        return await firstValueFrom(this.api.onboard(payload));
      }
      throw err;
    }
  }

  protected redirectToCheckout(url: string): void {
    window.location.assign(url);
  }

  private resolveSafeCheckoutUrl(rawUrl: string | null | undefined): string | null {
    const trimmed = rawUrl?.trim();
    if (!trimmed) return null;
    try {
      if (trimmed.startsWith('/')) {
        const origin = window.location.origin;
        if (!origin || origin === 'null') {
          return null;
        }
        const resolved = new URL(trimmed, origin);
        if (
          resolved.origin === origin &&
          (resolved.protocol === 'https:' || resolved.protocol === 'http:')
        ) {
          return resolved.href;
        }
        return null;
      }
      const resolved = new URL(trimmed);
      return resolved.protocol === 'https:' ? resolved.href : null;
    } catch {
      return null;
    }
  }

  private mapError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409) {
        return 'البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو استخدام بريد آخر.';
      }
      if (err.status === 502) {
        return 'بوابة الدفع غير متاحة حالياً. يرجى المحاولة مرة أخرى لاحقاً.';
      }
      if (err.status === 400) {
        return 'يرجى التحقق من صحة البيانات المدخلة (الاسم، البريد، الجوال، الفئة).';
      }
    }
    return 'تعذر إتمام التسجيل. تحقق من عدم تكرار البريد الإلكتروني وصحة البيانات.';
  }
}
