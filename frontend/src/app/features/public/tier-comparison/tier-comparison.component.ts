import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountType, Tier } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { hasFeature, MATRIX_FEATURES, parseBenefits } from './tier-benefits';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';

const FALLBACK_TIERS: Tier[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 25000,
    durationMonths: 12,
    benefitsAr:
      'احصل على بطاقة عضوية المنتسب، شارك في أنشطة وفعاليات الجمعية، احصل على خصومات وعروض للأعضاء من شركاء CXA',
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
    durationMonths: 12,
    benefitsAr:
      'الحصول على بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، احصل على خصومات وعروض للأعضاء من شركاء الجمعية، احصل على ترحيب شخصي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية',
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

const feeFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Money arrives as integer halalas; divide only for display. */
function feeSar(halalas: number): string {
  return feeFormat.format(halalas / 100);
}

type AnswerWeight = 0 | 1 | 2;

type WizardStep = 1 | 2 | 3 | 4;

interface TierView extends Tier {
  fee: string;
  benefits: string[];
  extraBenefits: string[];
  features: boolean[];
  cardClass: string;
}

@Component({
  selector: 'athar-tier-comparison',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, CountUpDirective],
  template: `
    <!-- 1. Exact CXA Emerald Crystal Hero (Screenshot 1) -->
    <section class="cxa-hero">
      <div class="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 items-center py-8 sm:px-4">
        <div class="max-w-xl text-start">
          <p class="mb-3 text-lg font-semibold text-[#f7f7f7] sm:text-2xl">
            منصة أثر الرقمية
          </p>
          <h1 class="mb-4 text-4xl font-extrabold leading-tight text-white sm:text-5xl">
            جمعية تجربة العميل السعودية
          </h1>
          <p class="mb-4 text-2xl font-normal text-gray-200 sm:text-3xl">
            بوابة العضويات والفعاليات المهنية
          </p>
          <p class="mb-8 max-w-lg text-base leading-relaxed text-[#9ca3af]">
            نحتفي بالتميز في تجربة العميل ونمكّن الممارسين والمنظمات عبر شبكة مهنية متكاملة، بطاقات عضوية رقمية، وفعاليات متخصصة في كافة مناطق المملكة.
          </p>
          <div class="flex flex-wrap items-center gap-5">
            <a
              href="#plans"
              class="inline-flex h-12 items-center gap-2.5 rounded-lg bg-[var(--cxa-success)] px-7 text-sm font-bold text-white shadow-md transition hover:bg-[var(--cxa-success-text)]"
            >
              <span>اكتشف العضويات</span>
              <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
            </a>
            <a
              routerLink="/directory"
              class="text-base font-medium text-white underline-offset-4 transition hover:opacity-80 hover:underline"
            >
              اكتشف دليل الأعضاء المعتمدين
            </a>
          </div>
        </div>
      </div>

      <div class="relative z-10 mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-white/60 sm:px-4">
        <span>أبرز مبادرات جمعية تجربة العميل السعودية — رؤية 2030</span>
        <span dir="ltr" class="font-semibold tracking-wider text-white/80">SAUDI CX ASSOCIATION · ATHAR</span>
      </div>
    </section>

    <!-- 2. CXA Mission Section -->
    <section class="flex min-h-[45dvh] items-center justify-center bg-[#FAF8F5] px-6 py-20 text-center sm:py-28">
      <div class="mx-auto max-w-4xl">
        <div class="mb-6 flex justify-center" aria-hidden="true">
          <img src="/brand/cxa-symbol-indigo.svg" alt="" class="h-12 w-auto" />
        </div>
        <h2 class="text-2xl font-bold leading-snug text-[#23224E] sm:text-4xl">
          تمكن الجمعية المحترفين والجهات من تعزيز ممارسات تجربة العميل بنموذج عمل تشاركي
        </h2>
        <p class="mx-auto mt-4 max-w-2xl text-base text-[#63616E]">
          معاً نبني مجتمعاً مزدهراً لتجربة العملاء يدفع نحو التميز، ويلهم النمو، ويشكّل مستقبل تجربة العملاء في المملكة العربية السعودية.
        </p>
      </div>
    </section>

    <!-- 3. CXA Stats + Why Join 2x2 Bento Grid -->
    <section class="min-h-[calc(100dvh-76px)] bg-[#FAF8F5] px-6 pb-24 pt-12">
      <div class="mx-auto mb-20 max-w-5xl border-t border-[#E4E1DB] pt-12 text-center">
        <h3 class="mb-10 text-sm font-medium text-[#63616E]">جمعية تجربة العميل السعودية بالأرقام</h3>
        <div class="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
          <div class="ui-reveal flex flex-col items-center">
            <span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-8 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M2 21v-2a4 4 0 0 1 3-3.9" /></svg></span>
            <div class="mt-3 tabular-nums text-4xl font-extrabold text-[#23224E] sm:text-5xl" dir="ltr"><span [atharCountUp]="7000"></span>+</div>
            <div class="mt-1.5 text-sm font-medium text-[#63616E]">المستفيدون</div>
          </div>
          <div class="ui-reveal flex flex-col items-center">
            <span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" /></svg></span>
            <div class="mt-3 tabular-nums text-4xl font-extrabold text-[#23224E] sm:text-5xl" dir="ltr"><span [atharCountUp]="1000"></span>+</div>
            <div class="mt-1.5 text-sm font-medium text-[#63616E]">الأعضاء</div>
          </div>
          <div class="ui-reveal flex flex-col items-center">
            <span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg></span>
            <div class="mt-3 tabular-nums text-4xl font-extrabold text-[#23224E] sm:text-5xl" dir="ltr"><span [atharCountUp]="18000"></span>+</div>
            <div class="mt-1.5 text-sm font-medium text-[#63616E]">المتابعون</div>
          </div>
          <div class="ui-reveal flex flex-col items-center">
            <span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" /></svg></span>
            <div class="mt-3 tabular-nums text-4xl font-extrabold text-[#23224E] sm:text-5xl" dir="ltr"><span [atharCountUp]="24"></span>+</div>
            <div class="mt-1.5 text-sm font-medium text-[#63616E]">الفعاليات</div>
          </div>
        </div>
      </div>

      <div class="mx-auto max-w-[1200px]">
        <h2 class="text-center text-3xl font-bold text-[#23224E] sm:text-4xl">
          لماذا كمتخصص تنضم إلى الجمعية؟
        </h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-base text-[#63616E]">
          العضوية تمنحك الوصول إلى شبكة مهنية وموارد حصرية وفعاليات وفرص مصممة لتعزيز قدراتك في مجال تجربة العميل.
        </p>

        <div class="mt-12 grid gap-6 md:grid-cols-2 lg:gap-8">
          <div class="cxa-bento-card ui-card ui-reveal flex flex-col rounded-2xl border border-[#E4E1DB] bg-white p-7 shadow-xs">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18v14H3zM7 9h4M7 13h6M15 9h2" /></svg></span><h3 class="text-xl font-bold text-[#23224E]">بطاقة العضوية الرقمية</h3></div>
            <p class="mt-2 text-sm leading-relaxed text-[#63616E]">
              افتح الخصومات على خدمات شركائنا وصدّر بطاقة عضويتك الرقمية لمشاركتها مباشرة على لينكدإن مع رمز تحقق فوري.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-membership.png" alt="بطاقات العضوية" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card ui-card ui-reveal flex flex-col rounded-2xl border border-[#E4E1DB] bg-white p-7 shadow-xs">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" /></svg></span><h3 class="text-xl font-bold text-[#23224E]">فعاليات حصرية ونقاط أثر</h3></div>
            <p class="mt-2 text-sm leading-relaxed text-[#63616E]">
              تفاعل مع خبراء تجربة العملاء من خلال مؤتمرات وورش عمل ولقاءات مستمرة مع تسجيل حضور رقمي عبر QR واحتساب نقاط الأثر.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-events.png" alt="الفعاليات الحصرية" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card ui-card ui-reveal flex flex-col rounded-2xl border border-[#E4E1DB] bg-white p-7 shadow-xs">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v17H6.5A2.5 2.5 0 0 0 4 22.5M8 7h8M8 11h6" /></svg></span><h3 class="text-xl font-bold text-[#23224E]">مركز المعرفة ومساعد اللوائح</h3></div>
            <p class="mt-2 text-sm leading-relaxed text-[#63616E]">
              احصل على أبحاث معمقة واستفسر فورياً عن لوائح وسياسات الجمعية والتحقق من العضويات عبر مساعد أثر الذكي.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-knowledge.png" alt="مركز المعرفة" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card ui-card ui-reveal flex flex-col rounded-2xl border border-[#E4E1DB] bg-white p-7 shadow-xs">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22ZM8 12h.01M12 12h.01M16 12h.01" /></svg></span><h3 class="text-xl font-bold text-[#23224E]">منصة التواصل ودليل الأعضاء</h3></div>
            <p class="mt-2 text-sm leading-relaxed text-[#63616E]">
              تواصل مع محترفي تجربة العملاء والقادة والمبتكرين في جميع أنحاء المملكة عبر دليل الأعضاء المعتمدين.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-networking.png" alt="منصة التواصل" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. Exact CXA Cosmic Dark Membership Plans Section + Qistas Engraved Slider -->
    <section id="plans" class="cxa-plans-section">
      <div class="relative z-10 mx-auto w-full max-w-[1280px]">
        <h2 class="text-center text-3xl font-bold text-[#f7f7f7] sm:text-4xl">
          اختر خطة العضوية الخاصة بك
        </h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-[#9ca3af] sm:text-base">
          اختر المستوى الذي يناسب أهدافك، وانضم إلى مجتمع متنامٍ من قادة تجربة العميل، واحصل على مزايا حصرية، وساهم في تشكيل مستقبل تجربة العميل في المملكة العربية السعودية.
        </p>

        <!-- Eye-catching Plan Wizard CTA Banner -->
        <div class="mx-auto mt-8 flex max-w-3xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/40 bg-gradient-to-l from-emerald-500/20 via-[#3D3D96]/35 to-[#23224E]/80 px-6 py-5 text-start shadow-lg shadow-emerald-950/30 ring-1 ring-white/15 backdrop-blur-md">
          <div class="flex min-w-0 flex-1 items-start gap-3.5">
            <span
              class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/35 bg-emerald-400/15 text-emerald-200"
              aria-hidden="true"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
            </span>
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-300/30">
                  مساعد الاختيار السريع
                </span>
                @if (recommendedTier(); as rec) {
                  <span class="rounded-full border border-emerald-300/50 bg-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-white">
                    الفئة المقترحة: {{ rec.nameAr }}
                  </span>
                }
              </div>
              <h3 class="text-base font-extrabold text-white">محتار أي عضوية تناسبك؟</h3>
              <p class="text-xs leading-relaxed text-white/80">أجب عن 3 أسئلة سريعة (أقل من 30 ثانية) لنرشّح لك الفئة الأنسب لأهدافك.</p>
            </div>
          </div>
          <button
            type="button"
            (click)="openWizard()"
            class="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-extrabold text-[#0b2316] shadow-md shadow-emerald-500/25 transition hover:bg-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200"
          >
            <span>{{ recommendedTier() ? 'تغيير الإجابات' : 'ابدأ مرشّح العضوية' }}</span>
            <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          </button>
        </div>

        <!-- Qistas-style Engraved Sliding Switcher (Personal vs Organization) -->
        <div class="mt-7 flex justify-center">
          <div
            #audienceSwitcher
            class="qistas-sliding-switcher"
            role="tablist"
            aria-label="نوع العضوية"
            (keydown)="onAudienceKeydown($event)"
          >
            <div class="switcher-indicator" aria-hidden="true"></div>
            <div class="switcher-buttons">
              <button
                #individualTab
                id="tab-individual"
                type="button"
                role="tab"
                [disabled]="individualTierCount() === 0"
                aria-controls="cxa-plans-tabpanel"
                [attr.aria-selected]="selectedAudience() === 'INDIVIDUAL'"
                [attr.tabindex]="selectedAudience() === 'INDIVIDUAL' ? 0 : -1"
                [class.active]="selectedAudience() === 'INDIVIDUAL'"
                (click)="selectAudience('INDIVIDUAL')"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>عضويات الأفراد</span>
              </button>
              <button
                #companyTab
                id="tab-company"
                type="button"
                role="tab"
                [disabled]="companyTierCount() === 0"
                aria-controls="cxa-plans-tabpanel"
                [attr.aria-selected]="selectedAudience() === 'COMPANY'"
                [attr.tabindex]="selectedAudience() === 'COMPANY' ? 0 : -1"
                [class.active]="selectedAudience() === 'COMPANY'"
                (click)="selectAudience('COMPANY')"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="4" y="2" width="16" height="20" rx="2" />
                  <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
                </svg>
                <span>عضويات الجهات والشركات</span>
              </button>
            </div>
          </div>
        </div>

        <div
          #plansTabpanel
          id="cxa-plans-tabpanel"
          role="tabpanel"
          tabindex="-1"
          [attr.aria-labelledby]="selectedAudience() === 'INDIVIDUAL' ? 'tab-individual' : 'tab-company'"
          [class]="plansContainerClass() + ' focus:outline-none'"
        >
          <!-- Active Category Statement Right Before Cards -->
          <div class="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5 text-start">
            <div>
              <h3 class="text-2xl font-bold text-white">
                {{ selectedAudience() === 'INDIVIDUAL' ? 'عضويات الأفراد والممارسين' : 'عضويات الجهات والشركات' }}
              </h3>
              <p class="mt-1 max-w-2xl text-sm text-[#9ca3af]">
                {{
                  selectedAudience() === 'INDIVIDUAL'
                    ? 'مصممة لمتخصصي تجربة العميل والأفراد المهتمين بالتطوير المهني والتواصل المجتمعي.'
                    : 'مصممة للمنشآت والجهات الراغبة في الحضور المؤسسي، دليل المنشآت، ورعاية الفعاليات.'
                }}
              </p>
            </div>
            <span class="rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-bold text-white/85">
              {{ visibleTiers().length === 1 ? 'فئة واحدة' : visibleTiers().length === 2 ? 'فئتان' : visibleTiers().length + ' فئات' }}
            </span>
          </div>

          @if (visibleTiers().length === 0) {
            <div role="status" class="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-[#9ca3af]">
              لا توجد فئات عضوية متاحة لهذا النوع حالياً.
            </div>
          } @else if (supportsAlignedMatrix()) {
            <!-- Cards Row (Col 0 anchors the feature labels below; each card is a column) -->
            <div
              class="grid gap-6"
              [class.cxa-plan-matrix--2]="visibleTiers().length === 2"
              [class.cxa-plan-matrix--3]="visibleTiers().length === 3"
            >
              <div class="hidden flex-col justify-end pb-4 pe-4 text-start lg:flex">
                <p class="text-xs font-bold tracking-wide text-[#9ca3af]">تفاصيل المزايا</p>
                <p class="mt-1.5 text-xs leading-relaxed text-white/60">
                  كل بطاقة تمثّل عمود مزاياها أدناه — اضغط على أي بطاقة للتسجيل.
                </p>
              </div>

              @for (tier of visibleTiers(); track tier.code) {
                <ng-container *ngTemplateOutlet="planCard; context: { $implicit: tier, desktopMatrix: true }" />
              }
            </div>

            <!-- Aligned Borderless Feature Rows Directly Under Cards (Desktop) -->
            @if (visibleFeatures().length > 0) {
              <div
                class="mt-4 hidden lg:block"
                role="table"
                aria-label="تفاصيل مزايا فئات العضوية"
              >
                <div role="row" class="sr-only">
                  <span role="columnheader">الميزة</span>
                  @for (tier of visibleTiers(); track tier.code) {
                    <span role="columnheader">{{ tier.nameAr }}</span>
                  }
                </div>
                @for (feat of visibleFeatures(); track feat.label) {
                  <div
                    role="row"
                    class="grid items-center gap-6 border-t border-white/10 py-3.5 transition hover:bg-white/[0.03]"
                    [class.cxa-plan-matrix--2]="visibleTiers().length === 2"
                    [class.cxa-plan-matrix--3]="visibleTiers().length === 3"
                  >
                    <div role="rowheader" class="pe-4 text-start text-sm font-medium text-white/85">
                      {{ feat.label }}
                    </div>
                    @for (tier of visibleTiers(); track tier.code) {
                      <div role="cell" class="flex justify-center">
                        @if (tier.features[feat.index]) {
                          <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300" aria-hidden="true">
                            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75">
                              <path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                          </span>
                          <span class="sr-only">متاح</span>
                        } @else {
                          <span class="text-white/25" aria-hidden="true">—</span>
                          <span class="sr-only">غير متاح</span>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            }
          } @else {
            <!-- Fallback Grid for 1 or 4+ Tiers -->
            <div [class]="plansGridClass()">
              @for (tier of visibleTiers(); track tier.code) {
                <ng-container *ngTemplateOutlet="planCard; context: { $implicit: tier, desktopMatrix: false }" />
              }
            </div>
          }

          <!-- Shared Plan Card Template (Matrix & Fallback Grid) -->
          <ng-template #planCard let-tier let-desktopMatrix="desktopMatrix">
            <a
              [routerLink]="['/register']"
              [queryParams]="{ tier: tier.code }"
              class="cxa-plan-col group relative flex cursor-pointer flex-col justify-between rounded-3xl border-2 bg-white/[0.02] p-6 text-inherit no-underline transition duration-300 hover:-translate-y-1.5 hover:border-[#3D3D96] hover:bg-white/[0.05] hover:shadow-[0_20px_50px_rgba(46,59,255,0.22)]"
              [class.border-emerald-400/70]="recommendedTier()?.code === tier.code"
              [class.ring-2]="recommendedTier()?.code === tier.code"
              [class.ring-emerald-400/30]="recommendedTier()?.code === tier.code"
              [class.border-white/10]="recommendedTier()?.code !== tier.code"
            >
              <div>
                <!-- Glossy Vertical Membership Card -->
                <div class="relative flex justify-center py-4">
                  @if (recommendedTier()?.code === tier.code) {
                    <span
                      class="absolute -top-1 start-[calc(50%+3.5rem)] z-20 whitespace-nowrap rounded-full bg-emerald-500 px-3.5 py-1 text-xs font-bold text-white shadow-lg"
                    >
                      مقترحة لك
                    </span>
                  } @else if (tier.code === 'AMBASSADOR') {
                    <span
                      class="absolute -top-1 end-[calc(50%+3.5rem)] z-20 whitespace-nowrap rounded-full bg-[#3D3D96] px-3.5 py-1 text-xs font-bold text-white shadow-lg"
                    >
                      الأكثر شعبية
                    </span>
                  }
                  <div class="cxa-v-card" [class]="tier.cardClass">
                    <svg width="26" height="34" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="drop-shadow">
                      <path d="M15.1633 27.8735C15.6277 27.4175 15.8846 26.8074 15.8876 26.157C15.8906 25.5169 15.6472 24.9144 15.2021 24.4568L7.64168 16.4586C6.94567 15.7229 5.78666 15.69 5.05033 16.3868C4.31549 17.0835 4.28264 18.2439 4.97864 18.9811L11.7161 26.1091L0.556191 36.9573C-0.169682 37.6631 -0.187605 38.8249 0.517357 39.5516C0.877308 39.9224 1.35376 40.1079 1.83169 40.1079C2.30964 40.1079 2.75173 39.936 3.1087 39.5891L15.1617 27.872L15.1633 27.8735Z" fill="white"/>
                      <path d="M22.0684 29.285C22.0505 29.2655 22.0311 29.2461 22.0132 29.2266C21.0886 28.3011 19.5682 28.2862 18.6198 29.1998L2.52808 44.8493C1.8022 45.5552 1.78578 46.717 2.49074 47.4437C2.85068 47.8145 3.32714 47.9999 3.80507 47.9999C4.28302 47.9999 4.72511 47.828 5.08208 47.481L20.2508 32.7302L25.9771 38.9924C26.6611 39.74 27.8201 39.7908 28.5669 39.106C29.3137 38.4212 29.3645 37.2608 28.6804 36.5132L22.0699 29.285H22.0684Z" fill="white"/>
                      <path d="M18.6136 22.9659C19.0661 23.4295 19.6964 23.6956 20.3446 23.6956C20.9674 23.6956 21.5753 23.4489 22.0234 23.0168L30.0468 15.7018C30.7951 15.02 30.8503 13.8597 30.1678 13.1105C29.4867 12.3614 28.3277 12.3061 27.5795 12.9895L20.4104 19.5238L13.6295 12.3001C12.9365 11.5615 11.776 11.5256 11.0397 12.2194C10.3019 12.9131 10.266 14.075 10.959 14.8121L18.612 22.9645L18.6136 22.9659Z" fill="white"/>
                      <path d="M35.1694 18.5849C34.5003 17.8253 33.3413 17.7519 32.5826 18.4233L25.7241 24.4823C25.6957 24.5076 25.6673 24.5346 25.6405 24.5615C24.698 25.505 24.698 27.0421 25.6405 27.9857L31.7103 34.0805C32.0688 34.4408 32.5377 34.6202 33.0083 34.6202C33.4788 34.6202 33.9447 34.4408 34.3017 34.0849C35.0186 33.3702 35.0201 32.2083 34.3062 31.4906L29.1698 26.3334L35.0081 21.1747C35.7669 20.5047 35.84 19.3445 35.1694 18.5849Z" fill="white"/>
                      <path d="M21.0032 12.0205C24.313 12.0205 27.0074 9.32456 27.0074 6.01103C27.0074 2.69749 24.3145 0 21.0032 0C17.692 0 14.999 2.69599 14.999 6.00953C14.999 9.32308 17.692 12.0191 21.0032 12.0191V12.0205ZM21.0032 3.31504C22.4878 3.31504 23.6962 4.52472 23.6962 6.01103C23.6962 7.49734 22.4878 8.70702 21.0032 8.70702C19.5186 8.70702 18.3103 7.49734 18.3103 6.01103C18.3103 4.52472 19.5186 3.31504 21.0032 3.31504Z" fill="white"/>
                    </svg>
                    <div class="text-center">
                      <div class="text-2xl font-bold text-white">{{ tier.nameAr }}</div>
                      <div class="mt-0.5 text-[10px] font-medium uppercase tracking-widest text-white/80" dir="ltr">
                        {{ tier.nameEn }}
                      </div>
                    </div>
                    <div class="text-[9px] font-medium tracking-widest text-white/75" dir="ltr">
                      SAUDI CX ASSOCIATION
                    </div>
                  </div>
                </div>

                <!-- Tier Title & SAR Price -->
                <h4 class="mt-3 text-center text-xl font-bold text-white">{{ tier.nameAr }}</h4>
                <div class="tabular-nums mt-3 flex items-center justify-center gap-2">
                  @if (tier.annualFeeHalalas === 0) {
                    <span class="text-3xl font-bold text-white">مجاناً</span>
                  } @else {
                    <span class="text-3xl font-bold text-white" dir="ltr">{{ tier.fee }}</span>
                    <img
                      src="/cxa/Currency-Symbol.svg"
                      alt="ريال سعودي"
                      class="h-5 w-auto brightness-0 invert"
                    />
                    <span class="text-sm text-white/75">/ {{ tier.durationMonths ?? 12 }} شهراً</span>
                  }
                </div>
                @if (tier.proratedFeeHalalas && tier.proratedFeeHalalas < tier.annualFeeHalalas) {
                  <p class="mt-1.5 text-center text-xs text-emerald-300">
                    التسجيل اليوم: {{ tier.proratedFeeHalalas / 100 }} ر.س نسبياً لنهاية السنة المالية
                  </p>
                }

                <!-- Benefits Checklist (mobile-only in desktop matrix; always visible in fallback grid) -->
                @if (tier.benefits.length > 0) {
                  <ul
                    class="mt-6 space-y-3 text-start text-sm leading-relaxed text-white/90"
                    [class.lg:hidden]="desktopMatrix"
                  >
                    @for (benefit of tier.benefits; track $index) {
                      <li class="flex items-start gap-2.5">
                        <svg class="mt-0.5 h-4 w-4 shrink-0 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                          <path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                        <span>{{ benefit }}</span>
                      </li>
                    }
                  </ul>
                }

                <!-- Desktop-visible custom benefits not covered by the aligned matrix rows -->
                @if (desktopMatrix && tier.extraBenefits.length > 0) {
                  <ul class="mt-5 hidden space-y-2 border-t border-white/10 pt-4 text-start text-xs leading-relaxed text-emerald-200/90 lg:block">
                    @for (extra of tier.extraBenefits; track $index) {
                      <li class="flex items-start gap-2">
                        <svg class="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                          <path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                        <span>{{ extra }}</span>
                      </li>
                    }
                  </ul>
                }
              </div>

              <div class="mt-8">
                <span
                  class="flex w-full items-center justify-center rounded-xl border border-white/10 bg-[#0d1126]/90 px-5 py-3.5 text-sm font-semibold text-white transition group-hover:border-[#3D3D96] group-hover:bg-[#3D3D96]"
                >
                  احصل على العضوية
                </span>
              </div>
            </a>
          </ng-template>
        </div>
      </div>
    </section>

    <!-- Qistas-style Conversational Membership Plan Wizard Modal -->
    <dialog
      #wizardDialog
      closedby="any"
      aria-labelledby="plan-wizard-title"
      (click)="onWizardBackdropClick($event)"
      (close)="onWizardClosed()"
      class="cxa-wizard-dialog m-auto w-[min(92vw,38rem)] rounded-3xl border border-white/15 bg-[#0f1328] p-0 text-white shadow-2xl"
    >
      <div class="border-b border-white/10 px-6 py-5">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 id="plan-wizard-title" class="text-lg font-bold text-white">مرشّح العضوية</h2>
            <p class="mt-0.5 text-xs text-[#9ca3af]">
              @if (wizardStep() === 1) {
                السؤال ١ من ٣
              } @else if (wizardStep() === 2) {
                السؤال ٢ من ٣
              } @else if (wizardStep() === 3) {
                السؤال ٣ من ٣
              } @else {
                الفئة المقترحة لك
              }
            </p>
          </div>
          <button
            type="button"
            (click)="closeWizard()"
            aria-label="إغلاق"
            class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-lg font-bold text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
        <div class="mt-4 grid grid-cols-4 gap-2" aria-hidden="true">
          <span class="h-1.5 rounded-full transition" [class.bg-[#3D3D96]]="wizardStep() >= 1" [class.bg-white/15]="wizardStep() < 1"></span>
          <span class="h-1.5 rounded-full transition" [class.bg-[#3D3D96]]="wizardStep() >= 2" [class.bg-white/15]="wizardStep() < 2"></span>
          <span class="h-1.5 rounded-full transition" [class.bg-[#3D3D96]]="wizardStep() >= 3" [class.bg-white/15]="wizardStep() < 3"></span>
          <span class="h-1.5 rounded-full transition" [class.bg-emerald-400]="wizardStep() === 4" [class.bg-white/15]="wizardStep() < 4"></span>
        </div>
      </div>

      <div class="p-6 text-start">
        @if (wizardStep() === 1) {
          <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">هل تسجّل لنفسك كفرد أم باسم جهة أو شركة؟</h3>
          <p class="mt-1 text-xs text-[#9ca3af]">ابدأ باختيار طبيعة انضمامك لنطرح عليك سؤالين يناسبان وضعك.</p>
          <div class="mt-5 grid gap-3">
            <button
              type="button"
              (click)="chooseWizardAudience('INDIVIDUAL')"
              class="flex w-full flex-col gap-1 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
              [class.border-[#3D3D96]]="draftAudience() === 'INDIVIDUAL'"
              [class.bg-[#3D3D96]/20]="draftAudience() === 'INDIVIDUAL'"
              [class.border-white/15]="draftAudience() !== 'INDIVIDUAL'"
              [class.bg-white/[0.03]]="draftAudience() !== 'INDIVIDUAL'"
            >
              <span class="text-sm font-bold text-white">لنفسي (فرد / ممارس)</span>
              <span class="text-xs leading-relaxed text-[#9ca3af]">
                انضمام شخصي للتطوير المهني والمشاركة في مجتمع تجربة العميل.
              </span>
            </button>
            <button
              type="button"
              (click)="chooseWizardAudience('COMPANY')"
              class="flex w-full flex-col gap-1 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
              [class.border-[#3D3D96]]="draftAudience() === 'COMPANY'"
              [class.bg-[#3D3D96]/20]="draftAudience() === 'COMPANY'"
              [class.border-white/15]="draftAudience() !== 'COMPANY'"
              [class.bg-white/[0.03]]="draftAudience() !== 'COMPANY'"
            >
              <span class="text-sm font-bold text-white">باسم جهة أو شركة</span>
              <span class="text-xs leading-relaxed text-[#9ca3af]">
                انضمام مؤسسي لمنشأتك أو شركتك ضمن منظومة الجمعية.
              </span>
            </button>
          </div>
        } @else if (wizardStep() === 2) {
          @if (draftAudience() === 'INDIVIDUAL') {
            <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">ما مدى رغبتك في حضور فعاليات وورش عمل تجربة العميل مستقبلاً؟</h3>
            <p class="mt-1 text-xs text-[#9ca3af]">تساعدنا إجابتك في معرفة ما إذا كنت تحتاج الوصول للفعاليات الحصرية أم الأنشطة العامة فقط.</p>
            <div class="mt-5 grid gap-3">
              <button
                type="button"
                (click)="answerWizardQ2(2)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 2"
                [class.bg-[#3D3D96]/20]="draftQ2() === 2"
                [class.border-white/15]="draftQ2() !== 2"
                [class.bg-white/[0.03]]="draftQ2() !== 2"
              >
                <div>
                  <span class="block text-sm font-bold text-white">مهتم جداً — أخطط لحضور أغلبها</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">أرغب بالمشاركة بانتظام في الملتقيات والورش الحصرية المتخصصة.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ2(1)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 1"
                [class.bg-[#3D3D96]/20]="draftQ2() === 1"
                [class.border-white/15]="draftQ2() !== 1"
                [class.bg-white/[0.03]]="draftQ2() !== 1"
              >
                <div>
                  <span class="block text-sm font-bold text-white">مهتم أحياناً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">سأحضر الفعاليات التي تناسب وقتي ومجال اهتمامي فقط.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ2(0)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 0"
                [class.bg-[#3D3D96]/20]="draftQ2() === 0"
                [class.border-white/15]="draftQ2() !== 0"
                [class.bg-white/[0.03]]="draftQ2() !== 0"
              >
                <div>
                  <span class="block text-sm font-bold text-white">نادراً / غير مهتم حالياً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">أكتفي بالانتساب والأنشطة العامة وخصومات الشركاء.</span>
                </div>
              </button>
            </div>
          } @else {
            <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">هل تخططون لعرض منتجات أو خدمات جهتكم أمام مجتمع تجربة العميل؟</h3>
            <p class="mt-1 text-xs text-[#9ca3af]">يساعدنا هذا في تحديد مستوى الظهور المناسب لمنشأتك.</p>
            <div class="mt-5 grid gap-3">
              <button
                type="button"
                (click)="answerWizardQ2(2)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 2"
                [class.bg-[#3D3D96]/20]="draftQ2() === 2"
                [class.border-white/15]="draftQ2() !== 2"
                [class.bg-white/[0.03]]="draftQ2() !== 2"
              >
                <div>
                  <span class="block text-sm font-bold text-white">دائماً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">نريد صفحة مخصصة لمنتجاتنا وحضوراً مستمراً.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ2(1)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 1"
                [class.bg-[#3D3D96]/20]="draftQ2() === 1"
                [class.border-white/15]="draftQ2() !== 1"
                [class.bg-white/[0.03]]="draftQ2() !== 1"
              >
                <div>
                  <span class="block text-sm font-bold text-white">أحياناً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">نكتفي حالياً بصفحة تعريفية وإدراج في دليل المنشآت.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ2(0)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ2() === 0"
                [class.bg-[#3D3D96]/20]="draftQ2() === 0"
                [class.border-white/15]="draftQ2() !== 0"
                [class.bg-white/[0.03]]="draftQ2() !== 0"
              >
                <div>
                  <span class="block text-sm font-bold text-white">لا</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">هدفنا الأساسي الانتساب والتوثيق الرسمي فقط.</span>
                </div>
              </button>
            </div>
          }

          <div class="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
            <button
              type="button"
              (click)="wizardBack()"
              class="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/85 transition hover:bg-white/10 hover:text-white"
            >
              → السابق
            </button>
          </div>
        } @else if (wizardStep() === 3) {
          @if (draftAudience() === 'INDIVIDUAL') {
            <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">ما مستوى المزايا الإضافية الذي تبحث عنه عند الانضمام؟</h3>
            <p class="mt-1 text-xs text-[#9ca3af]">كل خيار يطابق مباشرةً الفرق الفعلي بين فئات الأفراد (منتسب، ممارس، سفير).</p>
            <div class="mt-5 grid gap-3">
              <button
                type="button"
                (click)="answerWizardQ3(2)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 2"
                [class.bg-[#3D3D96]/20]="draftQ3() === 2"
                [class.border-white/15]="draftQ3() !== 2"
                [class.bg-white/[0.03]]="draftQ3() !== 2"
              >
                <div>
                  <span class="block text-sm font-bold text-white">ترحيب رسمي وبروز مهني باسمي</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">منشور ترحيب شخصي على منصات الجمعية (مثل لينكدإن) والبريد والبوابة، إلى جانب كل المزايا.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ3(1)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 1"
                [class.bg-[#3D3D96]/20]="draftQ3() === 1"
                [class.border-white/15]="draftQ3() !== 1"
                [class.bg-white/[0.03]]="draftQ3() !== 1"
              >
                <div>
                  <span class="block text-sm font-bold text-white">الفعاليات الحصرية دون ظهور إعلامي</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">التركيز على حضور اللقاءات والورش المتخصصة وخصومات الشركاء دون منشور ترحيبي.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ3(0)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 0"
                [class.bg-[#3D3D96]/20]="draftQ3() === 0"
                [class.border-white/15]="draftQ3() !== 0"
                [class.bg-white/[0.03]]="draftQ3() !== 0"
              >
                <div>
                  <span class="block text-sm font-bold text-white">بداية بسيطة بأقل تكلفة</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">تكفيني بطاقة العضوية الرقمية والأنشطة العامة وعروض الشركاء.</span>
                </div>
              </button>
            </div>
          } @else {
            <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">هل تشاركون في رعاية الفعاليات والمبادرات كشركاء؟</h3>
            <p class="mt-1 text-xs text-[#9ca3af]">أخبرنا عن اهتمام جهتك بالرعاية والشراكات خلال العام.</p>
            <div class="mt-5 grid gap-3">
              <button
                type="button"
                (click)="answerWizardQ3(2)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 2"
                [class.bg-[#3D3D96]/20]="draftQ3() === 2"
                [class.border-white/15]="draftQ3() !== 2"
                [class.bg-white/[0.03]]="draftQ3() !== 2"
              >
                <div>
                  <span class="block text-sm font-bold text-white">دائماً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">نبحث عن شراكة استراتيجية وأولوية قصوى في الرعاية.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ3(1)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 1"
                [class.bg-[#3D3D96]/20]="draftQ3() === 1"
                [class.border-white/15]="draftQ3() !== 1"
                [class.bg-white/[0.03]]="draftQ3() !== 1"
              >
                <div>
                  <span class="block text-sm font-bold text-white">أحياناً</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">قد نرعى فعاليات مختارة تهم قطاعنا.</span>
                </div>
              </button>
              <button
                type="button"
                (click)="answerWizardQ3(0)"
                class="flex w-full items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-start transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/15"
                [class.border-[#3D3D96]]="draftQ3() === 0"
                [class.bg-[#3D3D96]/20]="draftQ3() === 0"
                [class.border-white/15]="draftQ3() !== 0"
                [class.bg-white/[0.03]]="draftQ3() !== 0"
              >
                <div>
                  <span class="block text-sm font-bold text-white">لا</span>
                  <span class="mt-0.5 block text-xs text-[#9ca3af]">الرعاية ليست ضمن خطتنا هذا العام.</span>
                </div>
              </button>
            </div>
          }

          <div class="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
            <button
              type="button"
              (click)="wizardBack()"
              class="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white/85 transition hover:bg-white/10 hover:text-white"
            >
              → السابق
            </button>
          </div>
        } @else if (recommendedTier(); as rec) {
          <div class="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-5">
            <span class="inline-flex rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white">
              الفئة الأنسب لك
            </span>
            <div class="mt-3 flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h3 data-wizard-step-heading tabindex="-1" class="text-2xl font-extrabold text-white focus:outline-none">{{ rec.nameAr }}</h3>
                <p class="text-xs font-medium tracking-wider text-white/70" dir="ltr">{{ rec.nameEn }}</p>
              </div>
              <div class="tabular-nums flex items-center gap-1.5 text-xl font-bold text-white">
                @if (rec.annualFeeHalalas === 0) {
                  <span>مجاناً</span>
                } @else {
                  <span dir="ltr">{{ rec.fee }}</span>
                  <img
                    src="/cxa/Currency-Symbol.svg"
                    alt="ريال سعودي"
                    class="h-4 w-auto brightness-0 invert"
                  />
                  <span class="text-xs font-normal text-white/70">/ {{ rec.durationMonths ?? 12 }} شهراً</span>
                }
              </div>
            </div>
            <p class="mt-3 text-sm leading-relaxed text-emerald-100/90">{{ recommendedReason() }}</p>
            @if (rec.benefits.length > 0) {
              <ul class="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs leading-relaxed text-white/90">
                @for (benefit of rec.benefits.slice(0, 4); track $index) {
                  <li class="flex items-start gap-2">
                    <svg class="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                      <path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <span>{{ benefit }}</span>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div class="flex flex-wrap items-center gap-2.5">
              <a
                [routerLink]="['/register']"
                [queryParams]="{ tier: rec.code }"
                (click)="closeWizard()"
                class="rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-[#23224E] transition hover:bg-white/90"
              >
                التسجيل في الفئة المقترحة <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
              </a>
              <button
                type="button"
                (click)="viewRecommendedInGrid()"
                class="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
              >
                عرضها ضمن الفئات
              </button>
            </div>
            <button
              type="button"
              (click)="resetQuiz()"
              class="text-xs font-semibold text-white/70 underline-offset-4 transition hover:text-white hover:underline"
            >
              إعادة الاختيار
            </button>
          </div>
        } @else {
          <div class="rounded-2xl border border-white/15 bg-white/[0.04] p-6 text-center">
            <h3 data-wizard-step-heading tabindex="-1" class="text-base font-bold text-white focus:outline-none">لا توجد فئة متاحة لهذا التصنيف حالياً</h3>
            <p class="mt-2 text-xs leading-relaxed text-[#9ca3af]">
              يمكنك إعادة الاختيار لتجربة تصنيف آخر أو تصفح الفئات المتاحة مباشرة.
            </p>
            <div class="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                (click)="resetQuiz()"
                class="rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-[#23224E] transition hover:bg-white/90"
              >
                إعادة الاختيار
              </button>
              <button
                type="button"
                (click)="browseAvailableTiers()"
                class="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
              >
                تصفح الفئات المتاحة
              </button>
            </div>
          </div>
        }
      </div>
    </dialog>
  `,
})
export class TierComparisonComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly audienceSwitcher = viewChild<ElementRef<HTMLElement>>('audienceSwitcher');
  private readonly individualTab = viewChild<ElementRef<HTMLButtonElement>>('individualTab');
  private readonly companyTab = viewChild<ElementRef<HTMLButtonElement>>('companyTab');
  private readonly wizardDialog = viewChild<ElementRef<HTMLDialogElement>>('wizardDialog');
  private readonly plansTabpanel = viewChild<ElementRef<HTMLElement>>('plansTabpanel');

  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private hasInteracted = false;

  protected readonly tiers = signal<Tier[]>(FALLBACK_TIERS);
  protected readonly selectedAudience = signal<AccountType>('INDIVIDUAL');
  protected readonly quizAudience = signal<AccountType | null>(null);
  protected readonly quizQ2 = signal<AnswerWeight | null>(null);
  protected readonly quizQ3 = signal<AnswerWeight | null>(null);
  protected readonly draftAudience = signal<AccountType | null>(null);
  protected readonly draftQ2 = signal<AnswerWeight | null>(null);
  protected readonly draftQ3 = signal<AnswerWeight | null>(null);
  protected readonly wizardStep = signal<WizardStep>(1);
  private readonly wizardStepFocusTick = signal(0);

  protected readonly recommendedTierCode = computed<string | null>(() => {
    const audience = this.quizAudience();
    const q2 = this.quizQ2();
    const q3 = this.quizQ3();
    if (!audience || q2 === null || q3 === null) return null;
    const total = q2 + q3;
    if (audience === 'INDIVIDUAL') {
      if (q3 === 2) return 'AMBASSADOR';
      if (q3 === 1 || q2 >= 1) return 'PRACTITIONER';
      return 'AFFILIATE';
    }
    if (q3 === 2 || total >= 4) return 'DIAMOND_ORG';
    if (total >= 2) return 'GOLD_ORG';
    return 'STARTUP_ORG';
  });

  protected readonly recommendedTier = computed<TierView | null>(() => {
    const audience = this.quizAudience();
    const targetCode = this.recommendedTierCode();
    if (!audience || !targetCode) return null;
    const all = this.tierViews();
    const exact = all.find((t) => t.code === targetCode);
    if (exact) return exact;

    const ladder =
      audience === 'INDIVIDUAL'
        ? ['AFFILIATE', 'PRACTITIONER', 'AMBASSADOR']
        : ['STARTUP_ORG', 'GOLD_ORG', 'DIAMOND_ORG'];
    const targetIdx = ladder.indexOf(targetCode);
    if (targetIdx < 0) return null;

    const preferHigher = (this.quizQ2() ?? 0) + (this.quizQ3() ?? 0) >= 2;
    const candidates = all
      .filter((t) => (t.audience ?? 'INDIVIDUAL') === audience && ladder.includes(t.code))
      .sort((a, b) => {
        const aIdx = ladder.indexOf(a.code);
        const bIdx = ladder.indexOf(b.code);
        const distDiff = Math.abs(aIdx - targetIdx) - Math.abs(bIdx - targetIdx);
        if (distDiff !== 0) return distDiff;
        return preferHigher ? bIdx - aIdx : aIdx - bIdx;
      });
    return candidates[0] ?? null;
  });

  protected readonly recommendedReason = computed<string>(() => {
    const preferred = this.recommendedTierCode();
    const actual = this.recommendedTier()?.code ?? null;
    if (!actual) return '';
    if (preferred && actual !== preferred) {
      return 'الفئة الأنسب لإجاباتك غير متاحة حالياً، وهذه أقرب فئة متاحة لك ضمن نفس التصنيف.';
    }
    switch (actual) {
      case 'AFFILIATE':
        return 'أنسب نقطة بداية لاحتياجك: تمنحك حضور الأنشطة العامة وخصومات الشركاء دون رسوم إضافية لا تحتاجها حالياً.';
      case 'PRACTITIONER':
        return 'توازن مثالي لأسلوب مشاركتك: تفتح لك الفعاليات الحصرية مع خصومات الشركاء بسعر متوسط.';
      case 'AMBASSADOR':
        return 'بما أن الظهور المهني والفعاليات الحصرية مهمان لك، فالسفير هي أعلى فئة للأفراد وتشمل الترحيب الرسمي.';
      case 'STARTUP_ORG':
        return 'مثالية لمرحلة جهتك الحالية: تمنحكم التوثيق، الصفحة التعريفية، الإدراج في دليل المنشآت، ودرع العضوية.';
      case 'GOLD_ORG':
        return 'مناسبة لخطتكم في عرض المنتجات والمشاركة المتقدمة برعاية الفعاليات المختارة.';
      case 'DIAMOND_ORG':
        return 'تلبّي تطلّعكم للشراكة الاستراتيجية وأولوية الرعاية القصوى في فعاليات ومبادرات الجمعية.';
      default:
        return 'هذه الفئة المتاحة تتوافق مع تصنيف مشاركتك المختار.';
    }
  });

  protected readonly tierViews = computed<TierView[]>(() =>
    this.tiers().map((t) => {
      const benefits = parseBenefits(t.benefitsAr);
      const extraBenefits = benefits.filter(
        (b) => !MATRIX_FEATURES.some((f) => hasFeature([b], f.pattern)),
      );
      const cardClass =
        t.code === 'AMBASSADOR'
          ? 'cxa-v-card--ambassador'
          : t.code === 'PRACTITIONER'
            ? 'cxa-v-card--practitioner'
            : t.code === 'GOLD_ORG'
              ? 'cxa-v-card--gold-org'
              : t.code === 'DIAMOND_ORG'
                ? 'cxa-v-card--diamond-org'
                : t.code === 'SUPPORTER'
                  ? 'cxa-v-card--supporter'
                  : t.code === 'STARTUP_ORG'
                    ? 'cxa-v-card--startup-org'
                    : 'cxa-v-card--affiliate';
      return {
        ...t,
        fee: feeSar(t.annualFeeHalalas),
        benefits,
        extraBenefits,
        features: MATRIX_FEATURES.map((f) => hasFeature(benefits, f.pattern)),
        cardClass,
      };
    }),
  );

  protected readonly visibleTiers = computed<TierView[]>(() => {
    const all = this.tierViews();
    const target = this.selectedAudience();
    return all.filter((t) => (t.audience ?? 'INDIVIDUAL') === target);
  });

  protected readonly supportsAlignedMatrix = computed(() => {
    const count = this.visibleTiers().length;
    return count === 2 || count === 3;
  });

  protected readonly visibleFeatures = computed(() =>
    MATRIX_FEATURES.map((f, index) => ({ ...f, index })).filter(({ index }) =>
      this.visibleTiers().some((t) => t.features[index]),
    ),
  );

  protected readonly individualTierCount = computed(
    () => this.tierViews().filter((tier) => (tier.audience ?? 'INDIVIDUAL') === 'INDIVIDUAL').length,
  );
  protected readonly companyTierCount = computed(
    () => this.tierViews().filter((tier) => tier.audience === 'COMPANY').length,
  );

  protected readonly plansContainerClass = computed(() =>
    this.visibleTiers().length <= 2 ? 'mx-auto mt-10 w-full max-w-[1060px]' : 'mx-auto mt-10 w-full max-w-[1280px]',
  );

  protected readonly plansGridClass = computed(() => {
    const count = this.visibleTiers().length;
    if (count === 1) return 'mx-auto grid max-w-md gap-8';
    if (count === 2) return 'mx-auto grid max-w-4xl gap-8 md:grid-cols-2';
    return 'grid gap-8 md:grid-cols-3';
  });

  constructor() {
    afterRenderEffect(() => {
      this.selectedAudience();
      const container = this.audienceSwitcher()?.nativeElement;
      if (!container) return;

      if (!this.resizeObserver && typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.syncSliderIndicator(false));
        this.resizeObserver.observe(container);
        container.querySelectorAll('button').forEach((btn) => this.resizeObserver?.observe(btn));
      }

      requestAnimationFrame(() => this.syncSliderIndicator(this.hasInteracted));
    });

    afterRenderEffect(() => {
      const tick = this.wizardStepFocusTick();
      if (tick === 0) return;
      const dialog = this.wizardDialog()?.nativeElement;
      if (!dialog?.open) return;
      const heading = dialog.querySelector<HTMLElement>('[data-wizard-step-heading]');
      heading?.focus();
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.getPublicTiers());
      if (list.length > 0) {
        this.tiers.set(list);
      }
    } catch {
      // Keep fallback tiers visible when backend is offline during UI preview.
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
  }

  protected selectAudience(audience: AccountType): void {
    if (this.selectedAudience() === audience) return;
    this.hasInteracted = true;
    this.selectedAudience.set(audience);
  }

  protected openWizard(): void {
    this.draftAudience.set(this.quizAudience());
    this.draftQ2.set(this.quizQ2());
    this.draftQ3.set(this.quizQ3());
    this.wizardStep.set(1);
    const dialog = this.wizardDialog()?.nativeElement;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  protected closeWizard(): void {
    const dialog = this.wizardDialog()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
  }

  protected onWizardBackdropClick(event: MouseEvent): void {
    if (event.target === this.wizardDialog()?.nativeElement) {
      this.closeWizard();
    }
  }

  protected onWizardClosed(): void {
    this.draftAudience.set(this.quizAudience());
    this.draftQ2.set(this.quizQ2());
    this.draftQ3.set(this.quizQ3());
    if (!this.recommendedTier()) {
      this.wizardStep.set(1);
    }
  }

  protected chooseWizardAudience(audience: AccountType): void {
    this.draftAudience.set(audience);
    this.draftQ2.set(null);
    this.draftQ3.set(null);
    this.wizardStep.set(2);
    this.wizardStepFocusTick.update((n) => n + 1);
  }

  protected answerWizardQ2(weight: AnswerWeight): void {
    this.draftQ2.set(weight);
    this.wizardStep.set(3);
    this.wizardStepFocusTick.update((n) => n + 1);
  }

  protected answerWizardQ3(weight: AnswerWeight): void {
    this.draftQ3.set(weight);
    const audience = this.draftAudience() ?? 'INDIVIDUAL';
    this.quizAudience.set(audience);
    this.quizQ2.set(this.draftQ2());
    this.quizQ3.set(weight);
    this.selectAudience(audience);
    this.wizardStep.set(4);
    this.wizardStepFocusTick.update((n) => n + 1);
  }

  protected wizardBack(): void {
    const step = this.wizardStep();
    if (step === 3) {
      this.wizardStep.set(2);
      this.wizardStepFocusTick.update((n) => n + 1);
    } else if (step === 2) {
      this.wizardStep.set(1);
      this.wizardStepFocusTick.update((n) => n + 1);
    }
  }

  protected viewRecommendedInGrid(): void {
    const rec = this.recommendedTier();
    if (rec) {
      this.selectAudience(rec.audience ?? 'INDIVIDUAL');
    }
    this.closeWizard();
    this.focusPlansPanel();
  }

  protected browseAvailableTiers(): void {
    if (this.visibleTiers().length === 0) {
      if (this.individualTierCount() > 0) {
        this.selectAudience('INDIVIDUAL');
      } else if (this.companyTierCount() > 0) {
        this.selectAudience('COMPANY');
      }
    }
    this.closeWizard();
    this.focusPlansPanel();
  }

  private focusPlansPanel(): void {
    const panel = this.plansTabpanel()?.nativeElement;
    if (!panel) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    panel.focus({ preventScroll: true });
  }

  protected resetQuiz(): void {
    this.draftAudience.set(null);
    this.draftQ2.set(null);
    this.draftQ3.set(null);
    this.quizAudience.set(null);
    this.quizQ2.set(null);
    this.quizQ3.set(null);
    this.wizardStep.set(1);
    this.wizardStepFocusTick.update((n) => n + 1);
  }

  protected onAudienceKeydown(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next: AccountType;
    if (event.key === 'Home') {
      next = 'INDIVIDUAL';
    } else if (event.key === 'End') {
      next = 'COMPANY';
    } else {
      next = this.selectedAudience() === 'INDIVIDUAL' ? 'COMPANY' : 'INDIVIDUAL';
    }
    this.selectAudience(next);
    const targetBtn =
      next === 'INDIVIDUAL'
        ? this.individualTab()?.nativeElement
        : this.companyTab()?.nativeElement;
    targetBtn?.focus();
  }

  private syncSliderIndicator(animateOverlap: boolean): void {
    const container = this.audienceSwitcher()?.nativeElement;
    if (!container) return;
    const activeBtn = container.querySelector('button.active') as HTMLElement | null;
    const indicator = container.querySelector('.switcher-indicator') as HTMLElement | null;
    if (!activeBtn || !indicator) return;

    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (bRect.width === 0) return;

    const x = bRect.left - cRect.left - container.clientLeft;
    indicator.style.width = `${bRect.width}px`;
    indicator.style.transform = `translateX(${x}px)`;

    if (animateOverlap) {
      this.trackPillOverlap(container, indicator);
    } else {
      container.classList.remove('is-sliding');
      this.updateButtonsText(container, indicator);
    }
  }

  private trackPillOverlap(container: HTMLElement, indicator: HTMLElement): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    container.classList.add('is-sliding');
    const start = performance.now();
    const duration = 520;
    const step = (now: number) => {
      this.updateButtonsText(container, indicator);
      if (now - start < duration) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.rafId = null;
        container.classList.remove('is-sliding');
        this.updateButtonsText(container, indicator);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private updateButtonsText(container: HTMLElement, indicator: HTMLElement): void {
    const indRect = indicator.getBoundingClientRect();
    if (indRect.width === 0) return;
    container.querySelectorAll('button').forEach((btn) => {
      const btnRect = btn.getBoundingClientRect();
      const overlap = Math.max(
        0,
        Math.min(indRect.right, btnRect.right) - Math.max(indRect.left, btnRect.left),
      );
      const ratio = overlap / Math.min(btnRect.width, indRect.width);
      const center = btnRect.left + btnRect.width / 2;
      if ((center >= indRect.left && center <= indRect.right) || ratio > 0.35) {
        btn.classList.add('pill-covered');
      } else {
        btn.classList.remove('pill-covered');
      }
    });
  }
}
