import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, ElementRef, inject, OnInit, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AccountType,
  Gender,
  OnboardingRequest,
  OnboardingResult,
  Tier,
} from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { CesPulseComponent } from '../../../shared/components/ces-pulse/ces-pulse.component';
import {
  DemoHelperService,
  generateValidSaudiNationalId,
  RegistrationPreset,
} from '../../../core/services/demo-helper.service';

const DEFAULT_TIERS: Tier[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 25000,
    benefitsAr:
      'بطاقة عضوية المنتسب، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000007',
    code: 'PRACTITIONER',
    nameAr: 'ممارس',
    nameEn: 'Practitioner',
    annualFeeHalalas: 50000,
    durationMonths: 12,
    benefitsAr:
      'الحصول على بطاقة عضوية الممارس، المشاركة في أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض للأعضاء من شركاء الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    code: 'AMBASSADOR',
    nameAr: 'سفير',
    nameEn: 'Ambassador',
    annualFeeHalalas: 75000,
    benefitsAr:
      'بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض من شركاء الجمعية، ترحيب شخصي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    code: 'STARTUP_ORG',
    nameAr: 'المنشآت الناشئة',
    nameEn: 'Startup Organization',
    annualFeeHalalas: 1500000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    code: 'GOLD_ORG',
    nameAr: 'المنشآت الذهبية',
    nameEn: 'Gold Organization',
    annualFeeHalalas: 5000000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، أولوية في رعاية الفعاليات',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
  {
    id: '00000000-0000-0000-0000-000000000006',
    code: 'DIAMOND_ORG',
    nameAr: 'المنشآت الماسية',
    nameEn: 'Diamond Organization',
    annualFeeHalalas: 10000000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، شراكة وأولوية استراتيجية في رعاية الفعاليات',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
];

const COMPLEX_PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,72}$/;
const SAUDI_NATIONAL_ID_RE = /^[1234578]\d{9}$/;
/** One neutral message: never reveal which validation rule failed. */
const ID_CHECK_MSG = 'تأكد من رقم الهوية الوطنية أو الإقامة.';

export function isValidSaudiNationalId(raw: string): boolean {
  const id = raw.trim();
  if (!SAUDI_NATIONAL_ID_RE.test(id)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const digit = id.charCodeAt(i) - 48;
    if (i % 2 === 0) {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    } else {
      sum += digit;
    }
  }
  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  return id.charCodeAt(9) - 48 === expectedCheckDigit;
}

@Component({
  selector: 'athar-registration-wizard',
  standalone: true,
  imports: [FormsModule, RouterLink, CesPulseComponent],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto max-w-2xl text-start">
          <h1 class="text-3xl font-extrabold text-white sm:text-4xl">التسجيل وإصدار العضوية</h1>
          <p class="mt-2 text-sm text-white/75 sm:text-base">
            أكمل الخطوات الثلاث للانضمام إلى منصة أثر وإصدار رقم عضويتك الرسمي.
          </p>
        </div>
      </div>

      <section class="mx-auto max-w-2xl px-4 pt-8 sm:px-6">
        <!-- Wizard Progress Stepper -->
        <nav aria-label="مراحل التسجيل">
        <div class="mb-1 sm:hidden" aria-hidden="true">
          <p class="flex items-center justify-between text-xs font-semibold text-[var(--cxa-slate)]">
            <span>الخطوة {{ step() }} من 3</span>
            <span class="font-bold text-[var(--cxa-ink)]">{{ step() === 1 ? 'البيانات الشخصية' : step() === 2 ? 'فئة العضوية' : 'التأكيد والعضوية' }}</span>
          </p>
          <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--cxa-line)]">
            <div class="h-full rounded-full bg-[var(--cxa-indigo)] transition-[width] duration-300" [style.width.%]="(step() / 3) * 100"></div>
          </div>
        </div>
        <ol class="grid grid-cols-3 gap-2 text-center text-xs font-semibold max-sm:visually-hidden">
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

      <!-- Step 1: Personal & Organization Info -->
      @if (step() === 1) {
        <p class="mt-5 text-sm text-[var(--cxa-slate)]">
          لديك عضوية بالفعل؟
          <a routerLink="/login" class="font-bold text-[var(--cxa-indigo)] underline underline-offset-4 hover:text-[var(--cxa-ink)]">سجّل الدخول</a>
        </p>
        <form
          #step1Form
          (submit)="continueToTierStep($event, step1Form)"
          novalidate
          class="registration-fields mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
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

          <!-- Account Type -->
          <fieldset class="space-y-2">
            <legend class="text-sm font-semibold text-slate-800">
              نوع التسجيل <span aria-hidden="true">*</span>
            </legend>
            <div class="grid gap-3 sm:grid-cols-2">
              <label
                class="flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm font-semibold transition"
                [class.border-emerald-700]="accountType() === 'INDIVIDUAL'"
                [class.bg-emerald-50]="accountType() === 'INDIVIDUAL'"
                [class.border-slate-300]="accountType() !== 'INDIVIDUAL'"
              >
                <input
                  type="radio"
                  name="accountType"
                  value="INDIVIDUAL"
                  [checked]="accountType() === 'INDIVIDUAL'"
                  (change)="setAccountType('INDIVIDUAL')"
                  class="accent-emerald-700"
                />
                <span>فرد (عضوية شخصية)</span>
              </label>
              <label
                class="flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm font-semibold transition"
                [class.border-emerald-700]="accountType() === 'COMPANY'"
                [class.bg-emerald-50]="accountType() === 'COMPANY'"
                [class.border-slate-300]="accountType() !== 'COMPANY'"
              >
                <input
                  type="radio"
                  name="accountType"
                  value="COMPANY"
                  [checked]="accountType() === 'COMPANY'"
                  (change)="setAccountType('COMPANY')"
                  class="accent-emerald-700"
                />
                <span>شركة أو جهة</span>
              </label>
            </div>
          </fieldset>

          <!-- Arabic First & Last Name -->
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label for="reg-first-name-ar" class="block text-sm font-semibold text-slate-800">
                الاسم الأول (بالعربية) <span aria-hidden="true">*</span>
              </label>
              <span id="reg-first-name-ar-hint" class="mb-1 block text-xs text-slate-500">
                مثال: خالد
              </span>
              <input
                id="reg-first-name-ar"
                name="firstNameAr"
                type="text"
                required
                maxlength="80"
                autocomplete="given-name"
                aria-describedby="reg-first-name-ar-hint"
                [ngModel]="firstNameAr()"
                (ngModelChange)="firstNameAr.set($event)"
                (input)="onFieldInput($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> يرجى إدخال الاسم الأول بالعربية.
              </div>
            </div>

            <div>
              <label for="reg-last-name-ar" class="block text-sm font-semibold text-slate-800">
                اسم العائلة (بالعربية) <span aria-hidden="true">*</span>
              </label>
              <span id="reg-last-name-ar-hint" class="mb-1 block text-xs text-slate-500">
                مثال: الحربي — يظهر مع الاسم الأول في الشهادة.
              </span>
              <input
                id="reg-last-name-ar"
                name="lastNameAr"
                type="text"
                required
                maxlength="80"
                autocomplete="family-name"
                aria-describedby="reg-last-name-ar-hint"
                [ngModel]="lastNameAr()"
                (ngModelChange)="lastNameAr.set($event)"
                (input)="onFieldInput($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> يرجى إدخال اسم العائلة بالعربية.
              </div>
            </div>
          </div>

          <!-- English First & Last Name (Optional) -->
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label for="reg-first-name-en" class="block text-sm font-semibold text-slate-800">
                الاسم الأول بالإنجليزية (اختياري)
              </label>
              <span id="reg-first-name-en-hint" class="mb-1 block text-xs text-slate-500">
                مثال: Khalid — لبطاقة لينكدإن
              </span>
              <input
                id="reg-first-name-en"
                name="firstNameEn"
                type="text"
                dir="ltr"
                maxlength="80"
                autocomplete="given-name"
                aria-describedby="reg-first-name-en-hint"
                [ngModel]="firstNameEn()"
                (ngModelChange)="firstNameEn.set($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label for="reg-last-name-en" class="block text-sm font-semibold text-slate-800">
                اسم العائلة بالإنجليزية (اختياري)
              </label>
              <span id="reg-last-name-en-hint" class="mb-1 block text-xs text-slate-500">
                مثال: Alharbi
              </span>
              <input
                id="reg-last-name-en"
                name="lastNameEn"
                type="text"
                dir="ltr"
                maxlength="80"
                autocomplete="family-name"
                aria-describedby="reg-last-name-en-hint"
                [ngModel]="lastNameEn()"
                (ngModelChange)="lastNameEn.set($event)"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <!-- National ID (Mandatory) -->
          <div>
            <label for="reg-national-id" class="block text-sm font-semibold text-slate-800">
              رقم الهوية الوطنية أو الإقامة <span aria-hidden="true">*</span>
            </label>
            <input
              id="reg-national-id"
              name="nationalId"
              type="text"
              dir="ltr"
              required
              inputmode="numeric"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              pattern="^[1234578]\\d{9}$"
              maxlength="10"
              aria-describedby="reg-national-id-error"
              [ngModel]="nationalId()"
              (ngModelChange)="nationalId.set($event)"
              (input)="onFieldInput($event)"
              (blur)="onFieldBlur($event)"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
            <div id="reg-national-id-error" class="error-msg" aria-live="polite">
              <span aria-hidden="true">✕</span> {{ nationalIdErrorMsg() }}
            </div>
          </div>

          <!-- Email & Phone -->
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
                رقم الجوال (+966) <span aria-hidden="true">*</span>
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

          <!-- Birth Date & Gender -->
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label id="reg-birth-date-label" for="reg-birth-day" class="block text-sm font-semibold text-slate-800">
                تاريخ الميلاد <span aria-hidden="true">*</span>
              </label>
              <span id="reg-birth-date-hint" class="mb-1 block text-xs text-slate-500">
                بالتقويم الميلادي
              </span>
              <div class="ui-date-group grid grid-cols-[1fr_1.6fr_1.3fr] gap-2" role="group" aria-labelledby="reg-birth-date-label" aria-describedby="reg-birth-date-hint">
                <div class="select-wrapper">
                  <select id="reg-birth-day" required aria-label="اليوم" autocomplete="bday-day" (change)="setBirthPart('d', $any($event.target).value); onFieldInput($event)" class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900">
                    <option value="" [selected]="!bdValue('d')">اليوم</option>
                    @for (d of birthDays; track d) {
                      <option [value]="d" [selected]="bdValue('d') === d">{{ +d }}</option>
                    }
                  </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
                <div class="select-wrapper">
                  <select id="reg-birth-month" required aria-label="الشهر" autocomplete="bday-month" (change)="setBirthPart('m', $any($event.target).value); onFieldInput($event)" class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900">
                    <option value="" [selected]="!bdValue('m')">الشهر</option>
                    @for (m of birthMonths; track m.value) {
                      <option [value]="m.value" [selected]="bdValue('m') === m.value">{{ m.label }}</option>
                    }
                  </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
                <div class="select-wrapper">
                  <select id="reg-birth-year" required aria-label="السنة" autocomplete="bday-year" (change)="setBirthPart('y', $any($event.target).value); onFieldInput($event)" class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900">
                    <option value="" [selected]="!bdValue('y')">السنة</option>
                    @for (y of birthYears; track y) {
                      <option [value]="y" [selected]="bdValue('y') === y">{{ y }}</option>
                    }
                  </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>
              <input
                id="reg-birth-date"
                name="birthDate"
                type="hidden"
                required
                [ngModel]="birthDate()"
                (ngModelChange)="birthDate.set($event)"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> يرجى إدخال تاريخ ميلاد صحيح.
              </div>
            </div>

            <div>
              <label for="reg-gender" class="block text-sm font-semibold text-slate-800">
                الجنس (اختياري)
              </label>
              <span id="reg-gender-hint" class="mb-1 block text-xs text-slate-500">
                يساعد الجمعية في تخصيص المبادرات
              </span>
              <div class="select-wrapper">
                <select
                id="reg-gender"
                name="gender"
                aria-describedby="reg-gender-hint"
                [ngModel]="gender()"
                (ngModelChange)="gender.set($event)"
                class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="">غير محدد</option>
                <option value="MALE">ذكر</option>
                <option value="FEMALE">أنثى</option>
              </select>
                <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </div>
            </div>
          </div>

          <!-- Conditional Company Details -->
          @if (accountType() === 'COMPANY') {
            <fieldset class="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <legend class="px-1 text-sm font-bold text-emerald-950">بيانات الشركة أو الجهة</legend>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label for="reg-company-name" class="block text-sm font-semibold text-slate-800">
                    اسم الشركة / الجهة <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-company-name"
                    name="companyName"
                    type="text"
                    required
                    maxlength="200"
                    autocomplete="organization"
                    [ngModel]="companyName()"
                    (ngModelChange)="companyName.set($event)"
                    (input)="onFieldInput($event)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                  <div class="error-msg">
                    <span aria-hidden="true">✕</span> يرجى إدخال اسم الشركة أو الجهة.
                  </div>
                </div>

                <div>
                  <label for="reg-unified-number" class="block text-sm font-semibold text-slate-800">
                    الرقم الموحد (10 أرقام) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-unified-number"
                    name="unifiedNumber"
                    type="text"
                    dir="ltr"
                    required
                    inputmode="numeric"
                    pattern="^\\d{10}$"
                    maxlength="10"
                    [ngModel]="unifiedNumber()"
                    (ngModelChange)="unifiedNumber.set($event)"
                    (input)="onFieldInput($event)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                  <div class="error-msg">
                    <span aria-hidden="true">✕</span> أدخل الرقم الموحد المكون من 10 أرقام.
                  </div>
                </div>

                <div>
                  <label for="reg-rep-name" class="block text-sm font-semibold text-slate-800">
                    اسم الممثل <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-rep-name"
                    name="representativeName"
                    type="text"
                    required
                    maxlength="160"
                    [ngModel]="representativeName()"
                    (ngModelChange)="representativeName.set($event)"
                    (input)="onFieldInput($event)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                  <div class="error-msg">
                    <span aria-hidden="true">✕</span> يرجى إدخال اسم ممثل الجهة.
                  </div>
                </div>

                <div>
                  <label for="reg-rep-mobile" class="block text-sm font-semibold text-slate-800">
                    رقم جوال الممثل (+966) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-rep-mobile"
                    name="representativeMobile"
                    type="tel"
                    dir="ltr"
                    required
                    inputmode="tel"
                    pattern="^(\\+9665|05)\\d{8}$"
                    [ngModel]="representativeMobile()"
                    (ngModelChange)="representativeMobile.set($event)"
                    (input)="onFieldInput($event)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                  <div class="error-msg">
                    <span aria-hidden="true">✕</span> أدخل رقم جوال سعودي صحيحاً للممثل.
                  </div>
                </div>

                <div>
                  <label for="reg-org-website" class="block text-sm font-semibold text-slate-800">
                    الموقع الإلكتروني للجهة (اختياري)
                  </label>
                  <input
                    id="reg-org-website"
                    name="websiteUrl"
                    type="url"
                    dir="ltr"
                    maxlength="255"
                    placeholder="https://company.sa"
                    [value]="companyWebsiteUrl()"
                    (input)="companyWebsiteUrl.set($any($event.target).value)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label for="reg-org-desc" class="block text-sm font-semibold text-slate-800">
                    نبذة عن الجهة لدليل المنشآت (اختياري)
                  </label>
                  <input
                    id="reg-org-desc"
                    name="descriptionAr"
                    type="text"
                    maxlength="1000"
                    [value]="companyDescriptionAr()"
                    (input)="companyDescriptionAr.set($any($event.target).value)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </div>

                <div class="sm:col-span-2">
                  <label for="reg-org-products" class="block text-sm font-semibold text-slate-800">
                    ملخص منتجات وخدمات الجهة (اختياري — للذهبية والماسية)
                  </label>
                  <input
                    id="reg-org-products"
                    name="productsSummaryAr"
                    type="text"
                    maxlength="1000"
                    [value]="companyProductsSummaryAr()"
                    (input)="companyProductsSummaryAr.set($any($event.target).value)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </div>
              </div>
            </fieldset>
          }

          <!-- Password & Confirm Password -->
          <div class="space-y-4">
            <div>
              <label for="reg-referral-code" class="block text-sm font-semibold text-slate-800">
                رمز الإحالة (اختياري)
              </label>
              @if (referralCode()) {
                <p class="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#1E7A4D]">
                  ✓ تم تطبيق رمز الإحالة: <span class="font-mono" dir="ltr">{{ referralCode() }}</span>
                </p>
              }
              <input
                id="reg-referral-code"
                name="referralCode"
                type="text"
                maxlength="20"
                dir="ltr"
                placeholder="REF-XXXXXX"
                [ngModel]="referralCode()"
                (ngModelChange)="referralCode.set($event)"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900 uppercase"
              />
            </div>
          </div>

          <!-- Password & Confirm Password -->
          <div class="space-y-4">
            <div>
              <div class="flex items-center justify-between">
                <label for="reg-password" class="block text-sm font-semibold text-slate-800">
                  كلمة المرور <span aria-hidden="true">*</span>
                </label>
              </div>
              <ul id="reg-password-rules" class="mb-2 mt-1.5 grid gap-1.5 text-xs">
                <li class="flex items-center gap-2" [class]="pwMinLen() ? 'font-semibold text-[var(--cxa-success-text)]' : 'text-slate-500'">
                  <span class="inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border" [class]="pwMinLen() ? 'border-[var(--cxa-success)] bg-[var(--cxa-success)] text-white' : 'border-slate-300'" aria-hidden="true">@if (pwMinLen()) {<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                  8 أحرف على الأقل<span class="visually-hidden">{{ pwMinLen() ? ' (تحقق)' : ' (لم يتحقق)' }}</span>
                </li>
                <li class="flex items-center gap-2" [class]="pwHasUpper() ? 'font-semibold text-[var(--cxa-success-text)]' : 'text-slate-500'">
                  <span class="inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border" [class]="pwHasUpper() ? 'border-[var(--cxa-success)] bg-[var(--cxa-success)] text-white' : 'border-slate-300'" aria-hidden="true">@if (pwHasUpper()) {<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                  حرف إنجليزي كبير (A-Z)<span class="visually-hidden">{{ pwHasUpper() ? ' (تحقق)' : ' (لم يتحقق)' }}</span>
                </li>
                <li class="flex items-center gap-2" [class]="pwHasLower() ? 'font-semibold text-[var(--cxa-success-text)]' : 'text-slate-500'">
                  <span class="inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border" [class]="pwHasLower() ? 'border-[var(--cxa-success)] bg-[var(--cxa-success)] text-white' : 'border-slate-300'" aria-hidden="true">@if (pwHasLower()) {<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                  حرف إنجليزي صغير (a-z)<span class="visually-hidden">{{ pwHasLower() ? ' (تحقق)' : ' (لم يتحقق)' }}</span>
                </li>
                <li class="flex items-center gap-2" [class]="pwHasDigit() ? 'font-semibold text-[var(--cxa-success-text)]' : 'text-slate-500'">
                  <span class="inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border" [class]="pwHasDigit() ? 'border-[var(--cxa-success)] bg-[var(--cxa-success)] text-white' : 'border-slate-300'" aria-hidden="true">@if (pwHasDigit()) {<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                  رقم واحد على الأقل (0-9)<span class="visually-hidden">{{ pwHasDigit() ? ' (تحقق)' : ' (لم يتحقق)' }}</span>
                </li>
                <li class="flex items-center gap-2" [class]="pwHasSymbol() ? 'font-semibold text-[var(--cxa-success-text)]' : 'text-slate-500'">
                  <span class="inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border" [class]="pwHasSymbol() ? 'border-[var(--cxa-success)] bg-[var(--cxa-success)] text-white' : 'border-slate-300'" aria-hidden="true">@if (pwHasSymbol()) {<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                  رمز خاص مثل !&#64;#$<span class="visually-hidden">{{ pwHasSymbol() ? ' (تحقق)' : ' (لم يتحقق)' }}</span>
                </li>
              </ul>
              <div class="ui-field relative">
              <input
                id="reg-password"
                name="password"
                [type]="showPassword() ? 'text' : 'password'"
                required
                minlength="8"
                maxlength="72"
                autocomplete="new-password"
                aria-describedby="reg-password-rules"
                [ngModel]="password()"
                (ngModelChange)="password.set($event)"
                (input)="onFieldInput($event)"
                class="w-full rounded-xl border border-slate-300 py-2 ps-3 pe-12 text-slate-900"
              />
                <button
                  type="button"
                  [attr.aria-pressed]="showPassword()"
                  [attr.aria-label]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                  [title]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                  (click)="showPassword.set(!showPassword())"
                  class="absolute inset-y-0 end-1 my-auto inline-grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  @if (showPassword()) { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.1M6.6 6.6A17.3 17.3 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></svg> } @else { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg> }
                </button>
              </div>
              <div class="error-msg">
                <span aria-hidden="true">✕</span> {{ pwErrorMsg() }}
              </div>
            </div>

            <div>
              <label for="reg-confirm-password" class="block text-sm font-semibold text-slate-800">
                تأكيد كلمة المرور <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-confirm-password"
                name="confirmPassword"
                [type]="showPassword() ? 'text' : 'password'"
                required
                maxlength="72"
                autocomplete="new-password"
                [ngModel]="confirmPassword()"
                (ngModelChange)="confirmPassword.set($event)"
                (input)="onFieldInput($event)"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              <div class="error-msg">
                <span aria-hidden="true">✕</span> كلمتا المرور غير متطابقتين.
              </div>
              @if (confirmPassword() && confirmPassword() === password()) {
                <p class="mt-1 text-sm font-semibold text-[var(--cxa-success-text)]" aria-live="polite">✓ كلمتا المرور متطابقتان</p>
              }
            </div>
          </div>

          <!-- Privacy, Terms & Newsletter Checkboxes -->
          <fieldset class="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <legend class="px-1 text-sm font-bold text-slate-900">الموافقات والتواصل</legend>
            <div>
              <label class="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                <input
                  id="reg-agree-privacy"
                  name="agreedPrivacy"
                  type="checkbox"
                  required
                  [ngModel]="agreedPrivacy()"
                  (ngModelChange)="agreedPrivacy.set($event)"
                  (change)="onFieldInput($event)"
                  class="mt-1 h-4 w-4 accent-emerald-700"
                />
                <span>أوافق على سياسة الأمان والخصوصية وحماية البيانات <span aria-hidden="true">*</span></span>
              </label>
              @if (step1Submitted() && !agreedPrivacy()) {
                <p class="mt-1 text-xs font-medium text-red-700">
                  <span aria-hidden="true">✕</span> يجب الموافقة على سياسة الأمان والخصوصية للمتابعة.
                </p>
              }
            </div>

            <div>
              <label class="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                <input
                  id="reg-agree-terms"
                  name="agreedTerms"
                  type="checkbox"
                  required
                  [ngModel]="agreedTerms()"
                  (ngModelChange)="agreedTerms.set($event)"
                  (change)="onFieldInput($event)"
                  class="mt-1 h-4 w-4 accent-emerald-700"
                />
                <span>أوافق على الشروط والأحكام ولوائح جمعية تجربة العميل السعودية <span aria-hidden="true">*</span></span>
              </label>
              @if (step1Submitted() && !agreedTerms()) {
                <p class="mt-1 text-xs font-medium text-red-700">
                  <span aria-hidden="true">✕</span> يجب الموافقة على الشروط والأحكام للمتابعة.
                </p>
              }
            </div>

            <div>
              <label class="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                <input
                  id="reg-newsletter"
                  name="newsletterOptIn"
                  type="checkbox"
                  [ngModel]="newsletterOptIn()"
                  (ngModelChange)="newsletterOptIn.set($event)"
                  class="mt-1 h-4 w-4 accent-emerald-700"
                />
                <span>أرغب بالاشتراك في النشرة الإخبارية وفعاليات الجمعية (اختياري)</span>
              </label>
            </div>
          </fieldset>

          <button
            type="submit"
            class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
          >
            التالي: مراجعة واختيار الفئة
          </button>
          <p class="text-center text-sm text-[var(--cxa-slate)]">
            لديك عضوية بالفعل؟
            <a routerLink="/login" class="font-bold text-[var(--cxa-indigo)] underline underline-offset-4 hover:text-[var(--cxa-ink)]">سجّل الدخول</a>
          </p>
        </form>
      }

      <!-- Step 2: Tier Selection Cards & Review Summary -->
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
            @if (filteredTiers().length === 0) {
              <div role="status" class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                لا توجد فئات عضوية متاحة للتسجيل حالياً. يرجى المحاولة لاحقاً.
              </div>
            }
            @for (tier of filteredTiers(); track tier.code) {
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
                  <span class="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800 tabular-nums">
                    @if (tier.annualFeeHalalas === 0) {
                      <span>مجاناً</span>
                    } @else {
                      <span dir="ltr">{{ tier.annualFeeHalalas / 100 }}</span>
                      <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-3.5 w-auto" />
                      <span>/ سنوياً</span>
                    }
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

          <!-- Ambassador required LinkedIn & photo fields (Q6) -->
          @if (selectedTier() === 'AMBASSADOR') {
            <fieldset class="space-y-4 rounded-xl border border-[#3D3D96]/25 bg-[#3D3D96]/5 p-4">
              <legend class="px-1 text-sm font-bold text-[#3D3D96]">متطلبات عضوية السفير (ترحيب القنوات)</legend>
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label for="reg-linkedin-url" class="block text-sm font-semibold text-slate-800">
                    رابط حساب LinkedIn <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-linkedin-url"
                    name="linkedinUrl"
                    type="url"
                    dir="ltr"
                    required
                    maxlength="255"
                    placeholder="https://www.linkedin.com/in/username"
                    dir="ltr"
                    [value]="linkedinUrl()"
                    (input)="linkedinUrl.set($any($event.target).value)"
                    class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-start text-slate-900"
                  />
                </div>
                <div>
                  <label for="reg-photo" class="block text-sm font-semibold text-slate-800">
                    الصورة الشخصية لبطاقة الترحيب (اختياري)
                  </label>
                  <label class="mt-1 flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-[var(--cxa-line-strong)] bg-white p-3 transition hover:border-[var(--cxa-indigo)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--cxa-indigo)]">
                    @if (photoUrl()) {
                      <img [src]="photoUrl()" alt="" class="h-12 w-12 shrink-0 rounded-full object-cover" />
                    } @else {
                      <span class="inline-grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--cxa-indigo-soft)] text-[var(--cxa-indigo)]" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
                      </span>
                    }
                    <span class="min-w-0 text-sm">
                      <span class="block font-bold text-[var(--cxa-ink)]">
                        {{ photoSelectionPending() ? 'جارٍ قراءة الصورة…' : photoUrl() ? 'تم إرفاق الصورة · اضغط للتغيير' : 'اختر صورة (JPG أو PNG)' }}
                      </span>
                      <span class="block text-xs text-slate-500">تظهر داخل الإطار الدائري في بطاقة الترحيب</span>
                    </span>
                    <input id="reg-photo" type="file" accept="image/*" (change)="onPhotoSelected($event)" class="sr-only" />
                  </label>
                </div>
              </div>
            </fieldset>
          }

          <!-- Applicant & Order Review Summary -->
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
                <dd class="font-semibold text-slate-900">{{ fullNameArDisplay() }}</dd>
              </div>
              <div>
                <dt class="text-slate-500">نوع العضوية</dt>
                <dd class="font-semibold text-slate-900">
                  @if (accountType() === 'COMPANY') {
                    شركة: {{ companyName() }} ({{ unifiedNumber() }})
                  } @else {
                    فردية
                  }
                </dd>
              </div>
              <div>
                <dt class="text-slate-500">البريد الإلكتروني</dt>
                <dd class="font-mono text-slate-900" dir="ltr">{{ email() }}</dd>
              </div>
              <div>
                <dt class="text-slate-500">رقم الجوال</dt>
                <dd class="font-mono text-slate-900" dir="ltr">{{ phone() }}</dd>
              </div>
              <div class="sm:col-span-2">
                <dt class="text-slate-500">الرسوم المستحقة</dt>
                <dd class="mt-1">
                  @if (selectedTierObj(); as tier) {
                    @if (tier.annualFeeHalalas === 0) {
                      <span class="text-base font-extrabold text-[var(--cxa-ink)]">مجاناً</span>
                    } @else {
                      <div class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white text-sm">
                        @if (tier.proratedFeeHalalas && tier.proratedFeeHalalas < tier.annualFeeHalalas) {
                          <p class="flex items-center justify-between px-3 py-2 text-slate-600">
                            <span>الرسوم السنوية لفئة {{ tier.nameAr }}</span>
                            <span class="inline-flex items-center gap-1 tabular-nums"><span dir="ltr">{{ tier.annualFeeHalalas / 100 }}</span> <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-3.5 w-auto" /></span>
                          </p>
                          <p class="flex items-center justify-between px-3 py-2 text-slate-600">
                            <span>تخفيض نسبي حتى نهاية السنة المالية</span>
                            <span class="inline-flex items-center gap-1 tabular-nums text-[var(--cxa-success-text)]"><span dir="ltr">−{{ (tier.annualFeeHalalas - tier.proratedFeeHalalas) / 100 }}</span> <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-3.5 w-auto" /></span>
                          </p>
                        }
                        <p class="flex items-center justify-between px-3 py-2.5">
                          <span class="font-bold text-[var(--cxa-ink)]">الإجمالي المستحق</span>
                          <span class="inline-flex items-center gap-1.5 text-lg font-extrabold tabular-nums text-[var(--cxa-ink)]"><span dir="ltr">{{ (tier.proratedFeeHalalas ?? tier.annualFeeHalalas) / 100 }}</span> <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-4 w-auto" /></span>
                        </p>
                      </div>
                      <p class="mt-1.5 text-xs text-slate-500">{{ accountType() === 'COMPANY' ? 'تُدفع إلكترونياً أو بالتحويل البنكي بعد المراجعة.' : 'تتفعّل العضوية فوراً بعد السداد الإلكتروني.' }}</p>
                    }
                  } @else {
                    <span class="font-bold text-slate-500">غير محددة</span>
                  }
                </dd>
              </div>
            </dl>
          </div>

          <div class="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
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
              [disabled]="submitting() || photoSelectionPending() || !selectedTierObj()"
              class="flex-1 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              @if (submitting()) {
                جاري إرسال الطلب...
              } @else if (accountType() === 'COMPANY') {
                إرسال طلب المنشأة للمراجعة
              } @else {
                تأكيد التسجيل والسداد الفوري
              }
            </button>
          </div>
        </form>
      }

      <!-- Step 3: Confirmation / Tap Checkout Redirect -->
      @if (step() === 3 && result(); as res) {
        <div class="mt-6 space-y-5 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
          @if (res.status === 'PENDING_REVIEW') {
            <div class="flex items-center gap-3">
              <span
                aria-hidden="true"
                class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-700"
              >
                ✓
              </span>
              <div>
                <h2 #step3Heading tabindex="-1" class="text-xl font-bold text-slate-900">
                  تم استلام طلبك وهو قيد المراجعة
                </h2>
                <p class="text-xs text-slate-600">
                  تم استلام طلبك وهو الآن قيد المراجعة من فريق الجمعية. بعد القبول، سجّل دخولك لإتمام سداد الرسوم.
                </p>
              </div>
            </div>

            <dl class="grid gap-3 rounded-xl bg-indigo-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt class="text-slate-500">رقم العضوية</dt>
                <dd class="mt-0.5 font-mono text-base font-bold text-slate-900" dir="ltr">
                  {{ res.membershipNumber }}
                </dd>
              </div>
              <div>
                <dt class="text-slate-500">الفئة والحالة</dt>
                <dd class="mt-0.5 font-bold text-indigo-900">
                  {{ confirmedTier()?.nameAr }} — {{ statusLabel() }}
                </dd>
              </div>
            </dl>

            <div class="flex flex-wrap gap-3">
              <a
                routerLink="/login"
                [queryParams]="{ returnUrl: '/member' }"
                class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                تسجيل الدخول لمتابعة الطلب
              </a>
              <a
                routerLink="/tiers"
                class="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                العودة لفئات العضوية
              </a>
            </div>

            <athar-ces-pulse
              class="block pt-2"
              touchpoint="ONBOARDING"
              mode="public"
              prompt="ما مدى سهولة تقديم طلب العضوية؟"
            />
          } @else if (safeCheckoutUrl(); as checkoutUrl) {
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
                <dd class="mt-0.5 flex items-center gap-2">
                  <span class="font-mono text-lg font-extrabold text-slate-900" dir="ltr">{{ res.membershipNumber }}</span>
                  <button
                    type="button"
                    (click)="copyMembershipNumber(res.membershipNumber)"
                    [attr.aria-label]="numberCopied() ? 'تم النسخ' : 'نسخ رقم العضوية'"
                    class="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    @if (numberCopied()) {
                      <span class="text-[var(--cxa-success-text)]">✓ تم النسخ</span>
                    } @else {
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                      نسخ
                    }
                  </button>
                </dd>
              </div>
              <div>
                <dt class="text-slate-500">الفئة والحالة</dt>
                <dd class="mt-1 flex flex-wrap items-center gap-2 font-bold text-[var(--cxa-ink)]">
                  {{ confirmedTier()?.nameAr }}
                  <span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--cxa-success-soft)] px-2.5 py-0.5 text-xs text-[var(--cxa-success-text)]"><span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>{{ statusLabel() }}</span>
                </dd>
              </div>
              <details class="sm:col-span-2">
                <summary class="cursor-pointer text-xs font-semibold text-slate-500">تفاصيل الدفع</summary>
                <p class="mt-1 text-xs text-slate-500">المرجع المالي:</p>
                <p class="font-mono text-xs break-all text-slate-700" dir="ltr">{{ res.paymentReference }}</p>
              </details>
            </dl>

            <div class="rounded-xl border border-slate-200 p-4 text-sm">
              <h3 class="font-bold text-slate-900">الخطوات التالية</h3>
              <ol class="mt-2 list-decimal space-y-1 ps-5 text-slate-600">
                <li>سجّل الدخول إلى لوحة العضو لمتابعة نقاطك وشاراتك.</li>
                <li>أكمل ملفك واختر تخصصاتك ليظهر في دليل الأعضاء.</li>
                <li>أنشئ بطاقة لينكدإن وشارك انضمامك.</li>
              </ol>
            </div>

            <div class="flex flex-col gap-3 sm:flex-row">
              <a
                routerLink="/login"
                class="rounded-xl bg-emerald-700 px-5 py-3 text-center text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                تسجيل الدخول للوحة العضو
              </a>
              <a
                routerLink="/studio"
                class="rounded-xl border border-slate-300 px-5 py-3 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                إنشاء بطاقة لينكدإن
              </a>
            </div>
          }
        </div>
      }
      </section>
    </div>
  `,
})
export class RegistrationWizardComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly numberCopied = signal(false);

  protected async copyMembershipNumber(value: string): Promise<void> {
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') return;
    try {
      await navigator.clipboard.writeText(value);
      this.numberCopied.set(true);
      setTimeout(() => this.numberCopied.set(false), 2000);
    } catch {
      // Clipboard can be blocked (permissions / insecure context); the number stays selectable.
    }
  }
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly demoHelper = inject(DemoHelperService);
  private readonly toast = inject(ToastService);
  private lastFillNonce = 0;

  constructor() {
    effect(() => {
      const req = this.demoHelper.registrationFillRequest();
      if (!req || req.nonce === this.lastFillNonce) return;
      this.lastFillNonce = req.nonce;
      untracked(() => this.applyDemoPreset(req.preset));
    });
  }

  private readonly step1Heading = viewChild<ElementRef<HTMLElement>>('step1Heading');
  private readonly step2Heading = viewChild<ElementRef<HTMLElement>>('step2Heading');
  private readonly step3Heading = viewChild<ElementRef<HTMLElement>>('step3Heading');

  protected readonly maxBirthDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  protected readonly step = signal<1 | 2 | 3>(1);
  protected readonly tiers = signal<Tier[]>(DEFAULT_TIERS);
  protected readonly selectedTier = signal('AMBASSADOR');
  protected readonly submittedTier = signal<Tier | null>(null);
  protected readonly submitting = signal(false);
  protected readonly step1Submitted = signal(false);
  protected readonly errorMsg = signal<string | null>(null);
  protected readonly result = signal<OnboardingResult | null>(null);
  private tierTouched = false;

  protected readonly accountType = signal<AccountType>('INDIVIDUAL');
  protected readonly firstNameAr = signal('');
  protected readonly lastNameAr = signal('');
  protected readonly firstNameEn = signal('');
  protected readonly lastNameEn = signal('');
  protected readonly nationalId = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly birthDate = signal('');
  protected readonly gender = signal<Gender | ''>('');
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly showPassword = signal(false);
  protected readonly agreedPrivacy = signal(false);
  protected readonly agreedTerms = signal(false);
  protected readonly newsletterOptIn = signal(false);

  protected readonly companyName = signal('');
  protected readonly unifiedNumber = signal('');
  protected readonly representativeName = signal('');
  protected readonly representativeMobile = signal('');
  protected readonly companyDescriptionAr = signal('');
  protected readonly companyWebsiteUrl = signal('');
  protected readonly companyProductsSummaryAr = signal('');
  protected readonly linkedinUrl = signal('');
  protected readonly photoUrl = signal('');
  protected readonly referralCode = signal('');
  protected readonly photoSelectionPending = signal(false);
  private activePhotoReader: FileReader | null = null;

  protected readonly pwMinLen = computed(() => this.password().length >= 8);
  protected readonly pwHasUpper = computed(() => /[A-Z]/.test(this.password()));
  protected readonly pwHasLower = computed(() => /[a-z]/.test(this.password()));
  protected readonly pwHasDigit = computed(() => /\d/.test(this.password()));
  protected readonly pwHasSymbol = computed(() => /[^A-Za-z0-9\s]/.test(this.password()));
  protected readonly pwHasDigitAndSymbol = computed(() => this.pwHasDigit() && this.pwHasSymbol());
  /** Names only what is still missing, instead of repeating every rule. */
  protected readonly pwErrorMsg = computed(() => {
    const missing: string[] = [];
    if (!this.pwMinLen()) missing.push('8 أحرف على الأقل');
    if (!this.pwHasUpper()) missing.push('حرف كبير');
    if (!this.pwHasLower()) missing.push('حرف صغير');
    if (!this.pwHasDigit()) missing.push('رقم');
    if (!this.pwHasSymbol()) missing.push('رمز خاص');
    return missing.length ? `ينقص كلمة المرور: ${missing.join('، ')}.` : 'كلمة المرور غير صالحة.';
  });

  // Birth date as three dropdowns (day / month / year), composed into YYYY-MM-DD.
  protected readonly birthDays = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
  protected readonly birthMonths = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
  ].map((label, i) => ({ value: String(i + 1).padStart(2, '0'), label }));
  protected readonly birthYears = (() => {
    const top = Number(this.maxBirthDate.slice(0, 4));
    return Array.from({ length: 111 }, (_, i) => String(top - i));
  })();
  private readonly birthDraft = signal<{ d: string; m: string; y: string }>({ d: '', m: '', y: '' });

  protected bdValue(part: 'd' | 'm' | 'y'): string {
    const own = this.birthDraft()[part];
    if (own) return own;
    const [y = '', m = '', d = ''] = (this.birthDate() || '').split('-');
    return { d, m, y }[part];
  }

  protected setBirthPart(part: 'd' | 'm' | 'y', value: string): void {
    const next = { d: this.bdValue('d'), m: this.bdValue('m'), y: this.bdValue('y'), [part]: value };
    this.birthDraft.set(next);
    const daySelect = typeof document !== 'undefined' ? document.getElementById('reg-birth-day') : null;
    const setDayError = (msg: string) => {
      if (daySelect instanceof HTMLSelectElement) {
        daySelect.setCustomValidity(msg);
        daySelect.classList.toggle('user-invalid-fallback', !!msg);
        if (msg) daySelect.setAttribute('aria-invalid', 'true');
        else daySelect.removeAttribute('aria-invalid');
      }
    };
    if (!next.d || !next.m || !next.y) {
      setDayError('');
      this.birthDate.set('');
      return;
    }
    const iso = `${next.y}-${next.m}-${next.d}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    const real = parsed.getUTCDate() === Number(next.d) && parsed.getUTCMonth() + 1 === Number(next.m);
    const ok = real && iso <= this.maxBirthDate;
    // An impossible date (e.g. 31 February) must block step one on a visible control.
    setDayError(ok ? '' : 'تاريخ غير صحيح');
    this.birthDate.set(ok ? iso : '');
  }

  protected readonly nationalIdErrorMsg = computed(() => {
    const val = this.nationalId().trim();
    if (val.length === 0) {
      return 'يرجى إدخال رقم الهوية الوطنية أو الإقامة.';
    }
    if (!/^\d{10}$/.test(val) && /^\d*$/.test(val)) {
      return 'رقم الهوية يتكون من 10 أرقام، تأكد منه من فضلك.';
    }
    return ID_CHECK_MSG;
  });

  protected readonly fullNameArDisplay = computed(() =>
    `${this.firstNameAr().trim()} ${this.lastNameAr().trim()}`.trim(),
  );

  protected readonly filteredTiers = computed<Tier[]>(() =>
    this.tiers().filter((t) => t.audience === this.accountType()),
  );
  protected readonly selectedTierObj = computed<Tier | undefined>(
    () => this.filteredTiers().find((t) => t.code === this.selectedTier()),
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
    if (st === 'PENDING_REVIEW') return 'قيد المراجعة';
    if (st === 'ACTIVE') return 'نشطة';
    if (st === 'PENDING_PAYMENT') return 'بانتظار الدفع';
    return st ?? '';
  });

  async ngOnInit(): Promise<void> {
    const queryTier = this.route.snapshot.queryParamMap.get('tier');
    const queryRef = this.route.snapshot.queryParamMap.get('ref');
    if (queryRef?.trim()) {
      this.referralCode.set(queryRef.trim().toUpperCase());
    }
    this.applyInitialTier(this.tiers(), queryTier);
    try {
      const list = await firstValueFrom(this.api.getPublicTiers());
      this.tiers.set(list);
      this.applyInitialTier(list, queryTier);
    } catch {
      this.tiers.set(DEFAULT_TIERS);
      this.applyInitialTier(DEFAULT_TIERS, queryTier);
    }
  }

  protected setAccountType(type: AccountType): void {
    if (this.submitting()) return;
    this.tierTouched = true;
    this.accountType.set(type);
    const matching = this.filteredTiers();
    if (!matching.some((t) => t.code === this.selectedTier())) {
      this.selectedTier.set(matching[0]?.code ?? '');
    }
  }

  protected selectTier(code: string): void {
    if (this.submitting()) return;
    this.tierTouched = true;
    this.selectedTier.set(code);
  }

  private applyDemoPreset(preset: RegistrationPreset): void {
    if (this.submitting()) {
      this.errorMsg.set('لا يمكن تعبئة النموذج أثناء إرسال الطلب. انتظر اكتمال العملية.');
      return;
    }
    const rand = Math.floor(1000 + Math.random() * 9000);
    const isCompany = preset === 'COMPANY_SUPPORTER';
    const tierCode =
      preset === 'COMPANY_SUPPORTER'
        ? 'GOLD_ORG'
        : preset === 'INDIVIDUAL_AFFILIATE'
          ? 'AFFILIATE'
          : 'AMBASSADOR';

    this.errorMsg.set(null);
    this.result.set(null);
    this.step1Submitted.set(false);
    this.step.set(1);
    this.tierTouched = true;
    this.accountType.set(isCompany ? 'COMPANY' : 'INDIVIDUAL');
    this.selectedTier.set(tierCode);

    this.firstNameAr.set(isCompany ? 'فيصل' : 'سلطان');
    this.lastNameAr.set(isCompany ? 'الراجحي' : 'الغامدي');
    this.firstNameEn.set(isCompany ? 'Faisal' : 'Sultan');
    this.lastNameEn.set(isCompany ? 'Al-Rajhi' : 'Al-Ghamdi');
    this.nationalId.set(generateValidSaudiNationalId('10'));
    this.email.set(`demo.${rand}@athar.cx.sa`);
    this.phone.set(`055${Math.floor(1000000 + Math.random() * 8999999)}`);
    this.birthDate.set('1993-04-18');
    this.birthDraft.set({ d: '', m: '', y: '' });
    const daySelect = typeof document !== 'undefined' ? document.getElementById('reg-birth-day') : null;
    if (daySelect instanceof HTMLSelectElement) {
      daySelect.setCustomValidity('');
      daySelect.classList.remove('user-invalid-fallback');
      daySelect.removeAttribute('aria-invalid');
    }
    this.gender.set('MALE');
    this.password.set('Athar2026!#');
    this.confirmPassword.set('Athar2026!#');
    this.agreedPrivacy.set(true);
    this.agreedTerms.set(true);
    this.newsletterOptIn.set(true);

    if (isCompany) {
      this.companyName.set(`شركة أثر المتقدمة ${rand}`);
      this.unifiedNumber.set(`700${Math.floor(1000000 + Math.random() * 8999999)}`);
      this.representativeName.set('فيصل الراجحي');
      this.representativeMobile.set('0554321987');
      this.companyDescriptionAr.set('شركة متخصصة في ابتكار تجارب العملاء الرقمية.');
      this.companyWebsiteUrl.set('https://athar-partner.sa');
      this.companyProductsSummaryAr.set('حلول قياس رحلة العميل واستشارات التميز');
      this.linkedinUrl.set('');
    } else {
      this.companyName.set('');
      this.unifiedNumber.set('');
      this.representativeName.set('');
      this.representativeMobile.set('');
      this.companyDescriptionAr.set('');
      this.companyWebsiteUrl.set('');
      this.companyProductsSummaryAr.set('');
      this.linkedinUrl.set(tierCode === 'AMBASSADOR' ? 'https://www.linkedin.com/in/sultan-alghamdi-cx' : '');
    }
  }

  private applyInitialTier(available: Tier[], queryTier: string | null): void {
    const preferred = this.tierTouched ? this.selectedTier() : (queryTier ?? this.selectedTier());
    const normalized = preferred?.trim().toUpperCase();
    if (normalized) {
      const match = available.find((t) => t.code.toUpperCase() === normalized);
      if (match) {
        if (!this.tierTouched && queryTier && match.code.toUpperCase() === queryTier.trim().toUpperCase()) {
          this.accountType.set(match.audience);
        }
        if (match.audience === this.accountType()) {
          this.selectedTier.set(match.code);
          return;
        }
      }
    }
    const filtered = available.filter((t) => t.audience === this.accountType());
    this.selectedTier.set(this.resolveTierCode(filtered, preferred));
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
    } else if (!COMPLEX_PASSWORD_RE.test(el.value)) {
      el.setCustomValidity(
        'كلمة المرور يجب أن تكون 8–72 حرفاً وتحتوي على حرف كبير وصغير ورقم ورمز خاص.',
      );
    } else {
      el.setCustomValidity('');
    }
  }

  private syncConfirmPasswordValidity(el: HTMLInputElement): void {
    if (el.value.length === 0) {
      el.setCustomValidity('');
    } else if (el.value !== this.password()) {
      el.setCustomValidity('كلمتا المرور غير متطابقتين.');
    } else {
      el.setCustomValidity('');
    }
  }

  private syncNationalIdValidity(el: HTMLInputElement): void {
    const val = el.value.trim();
    if (val.length === 0) {
      el.setCustomValidity('');
    } else if (!/^[1234578]/.test(val)) {
      el.setCustomValidity(ID_CHECK_MSG);
    } else if (SAUDI_NATIONAL_ID_RE.test(val) && !isValidSaudiNationalId(val)) {
      el.setCustomValidity(ID_CHECK_MSG);
    } else {
      el.setCustomValidity('');
    }
  }

  protected onFieldInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    if (el.name === 'nationalId') {
      this.syncNationalIdValidity(el);
      const val = el.value.trim();
      const immediateInvalid =
        (val.length > 0 && !/^[1234578]/.test(val)) || (val.length === 10 && !el.validity.valid);
      if (immediateInvalid) {
        el.classList.add('user-invalid-fallback');
        el.setAttribute('aria-invalid', 'true');
      } else if (
        el.validity.valid ||
        (!this.step1Submitted() && val.length < 10 && /^[1234578]\d*$/.test(val))
      ) {
        el.classList.remove('user-invalid-fallback');
        el.removeAttribute('aria-invalid');
      }
      return;
    }
    if (el.name === 'password') {
      this.syncPasswordValidity(el);
      const confirmEl = el.form?.querySelector<HTMLInputElement>('#reg-confirm-password');
      if (confirmEl) {
        this.syncConfirmPasswordValidity(confirmEl);
        if (confirmEl.value.length > 0) {
          confirmEl.classList.toggle('user-invalid-fallback', !confirmEl.validity.valid);
        }
      }
    } else if (el.name === 'confirmPassword') {
      this.syncConfirmPasswordValidity(el);
    }
    if (el.validity.valid) {
      el.classList.remove('user-invalid-fallback');
      el.removeAttribute('aria-invalid');
    }
  }

  protected onFieldBlur(event: Event): void {
    const el = event.target as HTMLInputElement;
    if (el.name === 'nationalId') {
      this.syncNationalIdValidity(el);
      if (el.value.trim().length > 0 && !el.validity.valid) {
        el.classList.add('user-invalid-fallback');
        el.setAttribute('aria-invalid', 'true');
      }
    }
  }

  protected continueToTierStep(event: Event, formEl: HTMLFormElement): void {
    event.preventDefault();
    this.errorMsg.set(null);
    this.step1Submitted.set(true);

    const controls = Array.from(formEl.querySelectorAll<HTMLInputElement>('input, select'));
    for (const el of controls) {
      if (el.name === 'nationalId') {
        this.syncNationalIdValidity(el);
      } else if (el.name === 'password') {
        this.syncPasswordValidity(el);
      } else if (el.name === 'confirmPassword') {
        this.syncConfirmPasswordValidity(el);
      }
      const invalid = !el.validity.valid;
      el.classList.toggle('user-invalid-fallback', invalid);
      if (invalid) {
        el.setAttribute('aria-invalid', 'true');
      } else {
        el.removeAttribute('aria-invalid');
      }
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

  protected onPhotoSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    this.invalidateActivePhotoReader();
    this.photoUrl.set('');
    this.errorMsg.set(null);
    if (!file) {
      this.photoSelectionPending.set(false);
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.photoSelectionPending.set(false);
      this.errorMsg.set('يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP).');
      if (inputEl) inputEl.value = '';
      return;
    }
    this.photoSelectionPending.set(true);
    const reader = new FileReader();
    this.activePhotoReader = reader;
    reader.onload = () => {
      if (reader !== this.activePhotoReader) return;
      this.activePhotoReader = null;
      this.photoSelectionPending.set(false);
      if (typeof reader.result !== 'string' || reader.result.length > 650_000) {
        this.photoUrl.set('');
        this.errorMsg.set('حجم الصورة يتجاوز الحد المسموح؛ يرجى اختيار صورة أصغر.');
        if (inputEl) inputEl.value = '';
        return;
      }
      this.photoUrl.set(reader.result);
    };
    reader.onerror = () => {
      if (reader !== this.activePhotoReader) return;
      this.activePhotoReader = null;
      this.photoSelectionPending.set(false);
      this.photoUrl.set('');
      this.errorMsg.set('تعذر قراءة ملف الصورة. يرجى المحاولة مرة أخرى.');
    };
    reader.readAsDataURL(file);
  }

  private invalidateActivePhotoReader(): void {
    if (this.activePhotoReader) {
      this.activePhotoReader.onload = null;
      this.activePhotoReader.onerror = null;
      this.activePhotoReader.abort();
      this.activePhotoReader = null;
    }
  }

  protected async submitRegistration(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting() || this.photoSelectionPending()) return;

    const tierSnapshot = this.selectedTierObj();
    if (!tierSnapshot) {
      this.errorMsg.set('لا توجد فئة عضوية متاحة للتسجيل حالياً.');
      return;
    }

    const linkedin = this.linkedinUrl().trim();
    if (tierSnapshot.code === 'AMBASSADOR' && !/^https?:\/\/([a-z0-9-]+\.)?linkedin\.com\/.+$/i.test(linkedin)) {
      this.errorMsg.set('يرجى إدخال رابط حساب LinkedIn صحيح (يبدأ بـ https://www.linkedin.com/...) لإتمام عضوية السفير.');
      return;
    }

    const type = this.accountType();
    const payload: OnboardingRequest = {
      firstNameAr: this.firstNameAr().trim(),
      lastNameAr: this.lastNameAr().trim(),
      firstNameEn: this.firstNameEn().trim() || undefined,
      lastNameEn: this.lastNameEn().trim() || undefined,
      nationalId: this.nationalId().trim(),
      phone: this.phone().trim(),
      birthDate: this.birthDate(),
      gender: this.gender() || null,
      email: this.email().trim(),
      password: this.password(),
      agreedPrivacy: this.agreedPrivacy(),
      agreedTerms: this.agreedTerms(),
      newsletterOptIn: this.newsletterOptIn(),
      accountType: type,
      company:
        type === 'COMPANY'
          ? {
              companyName: this.companyName().trim(),
              unifiedNumber: this.unifiedNumber().trim(),
              representativeName: this.representativeName().trim(),
              representativeMobile: this.representativeMobile().trim(),
              ...(this.companyDescriptionAr().trim() ? { descriptionAr: this.companyDescriptionAr().trim() } : {}),
              ...(this.companyWebsiteUrl().trim() ? { websiteUrl: this.companyWebsiteUrl().trim() } : {}),
              ...(this.companyProductsSummaryAr().trim() ? { productsSummaryAr: this.companyProductsSummaryAr().trim() } : {}),
            }
          : undefined,
      tierCode: tierSnapshot.code,
      ...(tierSnapshot.code === 'AMBASSADOR' && linkedin ? { linkedinUrl: linkedin } : {}),
      ...(tierSnapshot.code === 'AMBASSADOR' && this.photoUrl() ? { photoUrl: this.photoUrl() } : {}),
      ...(this.referralCode().trim() ? { referralCode: this.referralCode().trim().toUpperCase() } : {}),
    };

    this.errorMsg.set(null);
    this.submitting.set(true);

    try {
      await this.auth.ensureCsrf();
      const res = await this.postOnboardingWithCsrfRetry(payload);
      this.submittedTier.set(tierSnapshot);
      this.result.set(res);
      this.step.set(3);
      this.toast.success('تم تقديم الطلب', 'تم استلام طلب العضوية بنجاح.');
      const safeUrl = this.resolveSafeCheckoutUrl(res.checkoutUrl);
      if (safeUrl) {
        this.redirectToCheckout(safeUrl);
        return;
      }
      queueMicrotask(() => this.step3Heading()?.nativeElement.focus());
    } catch (err) {
      const msg = this.mapError(err);
      this.errorMsg.set(msg);
      this.toast.error('تعذر إتمام التسجيل', msg);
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
      const detail = String((err.error as { detail?: string } | null)?.detail ?? '');
      if (err.status === 409) {
        if (detail.includes('National ID')) {
          return 'رقم الهوية الوطنية أو الإقامة مسجل مسبقاً في النظام.';
        }
        if (detail.includes('unified number')) {
          return 'الرقم الموحد للمنشأة مسجل مسبقاً في النظام.';
        }
        return 'البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو استخدام بريد آخر.';
      }
      if (err.status === 502) {
        return 'بوابة الدفع غير متاحة حالياً. يرجى المحاولة مرة أخرى لاحقاً.';
      }
      if (err.status === 400) {
        return 'يرجى التحقق من صحة البيانات المدخلة (الاسم، الهوية، البريد، الجوال، كلمة المرور، الموافقات).';
      }
    }
    return 'تعذر إتمام التسجيل. تحقق من عدم تكرار البريد الإلكتروني أو رقم الهوية وصحة البيانات.';
  }
}
