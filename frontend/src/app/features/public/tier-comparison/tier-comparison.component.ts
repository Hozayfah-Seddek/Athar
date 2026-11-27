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
import { CesPulseComponent } from '../../../shared/components/ces-pulse/ces-pulse.component';
import { hasFeature, MATRIX_FEATURES, parseBenefits } from './tier-benefits';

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

interface TierView extends Tier {
  fee: string;
  benefits: string[];
  features: boolean[];
  cardClass: string;
}

@Component({
  selector: 'athar-tier-comparison',
  standalone: true,
  imports: [RouterLink, CesPulseComponent],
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
              class="inline-flex h-12 items-center gap-2.5 rounded-lg bg-white px-7 text-sm font-bold text-[#0b0e1d] shadow-md transition hover:opacity-90"
            >
              <span>اكتشف العضويات</span>
              <span aria-hidden="true">←</span>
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

    <!-- 2. Exact CXA Mission Section (Screenshot 2) -->
    <section class="flex min-h-[45dvh] items-center justify-center bg-white px-6 py-20 text-center sm:py-28">
      <div class="mx-auto max-w-4xl">
        <div class="mb-6 flex justify-center" aria-hidden="true">
          <svg width="36" height="48" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M15.1633 27.8735C15.6277 27.4175 15.8846 26.8074 15.8876 26.157C15.8906 25.5169 15.6472 24.9144 15.2021 24.4568L7.64168 16.4586C6.94567 15.7229 5.78666 15.69 5.05033 16.3868C4.31549 17.0835 4.28264 18.2439 4.97864 18.9811L11.7161 26.1091L0.556191 36.9573C-0.169682 37.6631 -0.187605 38.8249 0.517357 39.5516C0.877308 39.9224 1.35376 40.1079 1.83169 40.1079C2.30964 40.1079 2.75173 39.936 3.1087 39.5891L15.1617 27.872L15.1633 27.8735Z" fill="#323A89"/>
            <path d="M22.0684 29.285C22.0505 29.2655 22.0311 29.2461 22.0132 29.2266C21.0886 28.3011 19.5682 28.2862 18.6198 29.1998L2.52808 44.8493C1.8022 45.5552 1.78578 46.717 2.49074 47.4437C2.85068 47.8145 3.32714 47.9999 3.80507 47.9999C4.28302 47.9999 4.72511 47.828 5.08208 47.481L20.2508 32.7302L25.9771 38.9924C26.6611 39.74 27.8201 39.7908 28.5669 39.106C29.3137 38.4212 29.3645 37.2608 28.6804 36.5132L22.0699 29.285H22.0684Z" fill="#323A89"/>
            <path d="M18.6136 22.9659C19.0661 23.4295 19.6964 23.6956 20.3446 23.6956C20.9674 23.6956 21.5753 23.4489 22.0234 23.0168L30.0468 15.7018C30.7951 15.02 30.8503 13.8597 30.1678 13.1105C29.4867 12.3614 28.3277 12.3061 27.5795 12.9895L20.4104 19.5238L13.6295 12.3001C12.9365 11.5615 11.776 11.5256 11.0397 12.2194C10.3019 12.9131 10.266 14.075 10.959 14.8121L18.612 22.9645L18.6136 22.9659Z" fill="#323A89"/>
            <path d="M35.1694 18.5849C34.5003 17.8253 33.3413 17.7519 32.5826 18.4233L25.7241 24.4823C25.6957 24.5076 25.6673 24.5346 25.6405 24.5615C24.698 25.505 24.698 27.0421 25.6405 27.9857L31.7103 34.0805C32.0688 34.4408 32.5377 34.6202 33.0083 34.6202C33.4788 34.6202 33.9447 34.4408 34.3017 34.0849C35.0186 33.3702 35.0201 32.2083 34.3062 31.4906L29.1698 26.3334L35.0081 21.1747C35.7669 20.5047 35.84 19.3445 35.1694 18.5849Z" fill="#323A89"/>
            <path d="M21.0032 12.0205C24.313 12.0205 27.0074 9.32456 27.0074 6.01103C27.0074 2.69749 24.3145 0 21.0032 0C17.692 0 14.999 2.69599 14.999 6.00953C14.999 9.32308 17.692 12.0191 21.0032 12.0191V12.0205ZM21.0032 3.31504C22.4878 3.31504 23.6962 4.52472 23.6962 6.01103C23.6962 7.49734 22.4878 8.70702 21.0032 8.70702C19.5186 8.70702 18.3103 7.49734 18.3103 6.01103C18.3103 4.52472 19.5186 3.31504 21.0032 3.31504Z" fill="#323A89"/>
          </svg>
        </div>
        <h2 class="text-2xl font-bold leading-snug text-[#0b0e1d] sm:text-4xl">
          تمكن الجمعية المحترفين والجهات من تعزيز ممارسات تجربة العميل بنموذج عمل تشاركي
        </h2>
        <p class="mx-auto mt-4 max-w-2xl text-base text-[#666666]">
          معاً نبني مجتمعاً مزدهراً لتجربة العملاء يدفع نحو التميز، ويلهم النمو، ويشكّل مستقبل تجربة العملاء في المملكة العربية السعودية.
        </p>
      </div>
    </section>

    <!-- 3. Exact CXA Stats + Why Join 2x2 Bento Grid (Screenshot 3) -->
    <section class="min-h-[calc(100dvh-76px)] bg-white px-6 pb-24 pt-12">
      <div class="mx-auto mb-20 max-w-5xl border-t border-gray-100 pt-12 text-center">
        <h3 class="mb-10 text-sm font-medium text-[#666666]">جمعية تجربة العميل السعودية بالأرقام</h3>
        <div class="grid grid-cols-2 gap-8 sm:grid-cols-4">
          <div>
            <div class="tabular-nums text-4xl font-extrabold text-[#0b0e1d] sm:text-5xl" dir="ltr">7,000+</div>
            <div class="mt-2 text-sm font-medium text-[#333333]">المستفيدون</div>
          </div>
          <div>
            <div class="tabular-nums text-4xl font-extrabold text-[#0b0e1d] sm:text-5xl" dir="ltr">1,000+</div>
            <div class="mt-2 text-sm font-medium text-[#333333]">الأعضاء</div>
          </div>
          <div>
            <div class="tabular-nums text-4xl font-extrabold text-[#0b0e1d] sm:text-5xl" dir="ltr">18,000+</div>
            <div class="mt-2 text-sm font-medium text-[#333333]">المتابعون</div>
          </div>
          <div>
            <div class="tabular-nums text-4xl font-extrabold text-[#0b0e1d] sm:text-5xl" dir="ltr">24+</div>
            <div class="mt-2 text-sm font-medium text-[#333333]">الفعاليات</div>
          </div>
        </div>
      </div>

      <div class="mx-auto max-w-[1200px]">
        <h2 class="text-center text-3xl font-bold text-[#0b0e1d] sm:text-4xl">
          لماذا كمتخصص تنضم إلى الجمعية؟
        </h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-base text-[#666666]">
          العضوية تمنحك الوصول إلى شبكة مهنية وموارد حصرية وفعاليات وفرص مصممة لتعزيز قدراتك في مجال تجربة العميل.
        </p>

        <div class="mt-12 grid gap-8 md:grid-cols-2">
          <div class="cxa-bento-card flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-7 shadow-xs">
            <h3 class="text-xl font-bold text-[#0b0e1d]">بطاقة العضوية الرقمية</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#666666]">
              افتح الخصومات على خدمات شركائنا وصدّر بطاقة عضويتك الرقمية لمشاركتها مباشرة على لينكدإن مع رمز تحقق فوري.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-membership.png" alt="بطاقات العضوية" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-7 shadow-xs">
            <h3 class="text-xl font-bold text-[#0b0e1d]">فعاليات حصرية ونقاط أثر</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#666666]">
              تفاعل مع خبراء تجربة العملاء من خلال مؤتمرات وورش عمل ولقاءات مستمرة مع تسجيل حضور رقمي عبر QR واحتساب نقاط الأثر.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-events.png" alt="الفعاليات الحصرية" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-7 shadow-xs">
            <h3 class="text-xl font-bold text-[#0b0e1d]">مركز المعرفة ومساعد اللوائح</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#666666]">
              احصل على أبحاث معمقة واستفسر فورياً عن لوائح وسياسات الجمعية والتحقق من العضويات عبر مساعد أثر الذكي.
            </p>
            <div class="mt-6 flex h-52 items-center justify-center">
              <img src="/cxa/why-join-knowledge.png" alt="مركز المعرفة" class="h-full w-full object-contain" loading="lazy" />
            </div>
          </div>

          <div class="cxa-bento-card flex flex-col rounded-2xl border border-[#e5e7eb] bg-white p-7 shadow-xs">
            <h3 class="text-xl font-bold text-[#0b0e1d]">منصة التواصل ودليل الأعضاء</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#666666]">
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

        <!-- Optional 2-Question Tier Recommender (non-blocking helper; cards below remain directly clickable) -->
        <aside
          aria-label="مرشّح العضوية الاختياري"
          class="mx-auto mt-8 max-w-3xl rounded-2xl border border-white/15 bg-white/[0.04] p-5 text-start backdrop-blur-sm"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-white">غير متأكد أي عضوية تناسبك؟</h3>
              <p class="mt-0.5 text-xs text-[#9ca3af]">أجب عن سؤالين لنقترح لك الفئة الأنسب — أو اختر الفئة مباشرة أدناه.</p>
            </div>
            @if (quizAudience()) {
              <button
                type="button"
                (click)="resetQuiz()"
                class="rounded-lg border border-white/15 px-3 py-1 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
              >
                إعادة الاختيار
              </button>
            }
          </div>

          <div class="mt-4 grid gap-4 md:grid-cols-2">
            <fieldset class="space-y-2">
              <legend class="text-xs font-bold text-white/90">١. لمن العضوية؟</legend>
              <div class="grid grid-cols-2 gap-2">
                <label class="cursor-pointer">
                  <input
                    type="radio"
                    name="quizAudience"
                    value="INDIVIDUAL"
                    [checked]="quizAudience() === 'INDIVIDUAL'"
                    (change)="onQuizAudience('INDIVIDUAL')"
                    class="peer sr-only"
                  />
                  <span class="block rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-center text-xs font-semibold text-white/85 transition hover:border-white/30 peer-checked:border-[#2e3bff] peer-checked:bg-[#2e3bff]/25 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-white">
                    فرد / ممارس
                  </span>
                </label>
                <label class="cursor-pointer">
                  <input
                    type="radio"
                    name="quizAudience"
                    value="COMPANY"
                    [checked]="quizAudience() === 'COMPANY'"
                    (change)="onQuizAudience('COMPANY')"
                    class="peer sr-only"
                  />
                  <span class="block rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-center text-xs font-semibold text-white/85 transition hover:border-white/30 peer-checked:border-[#2e3bff] peer-checked:bg-[#2e3bff]/25 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-white">
                    جهة أو شركة
                  </span>
                </label>
              </div>
            </fieldset>

            @if (quizAudience() === 'INDIVIDUAL') {
              <fieldset class="space-y-2">
                <legend class="text-xs font-bold text-white/90">٢. ما مستوى المزايا المطلوب؟</legend>
                <div class="grid grid-cols-2 gap-2">
                  <label class="cursor-pointer">
                    <input
                      type="radio"
                      name="quizGoal"
                      value="STANDARD"
                      [checked]="quizGoal() === 'STANDARD'"
                      (change)="quizGoal.set('STANDARD')"
                      class="peer sr-only"
                    />
                    <span class="block rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-center text-xs font-semibold text-white/85 transition hover:border-white/30 peer-checked:border-[#2e3bff] peer-checked:bg-[#2e3bff]/25 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-white">
                      فعاليات وخصومات
                    </span>
                  </label>
                  <label class="cursor-pointer">
                    <input
                      type="radio"
                      name="quizGoal"
                      value="PREMIUM"
                      [checked]="quizGoal() === 'PREMIUM'"
                      (change)="quizGoal.set('PREMIUM')"
                      class="peer sr-only"
                    />
                    <span class="block rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-center text-xs font-semibold text-white/85 transition hover:border-white/30 peer-checked:border-[#2e3bff] peer-checked:bg-[#2e3bff]/25 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-white">
                      حصرية وترحيب رسمي
                    </span>
                  </label>
                </div>
              </fieldset>
            }
          </div>

          @if (recommendedTier(); as rec) {
            <div role="status" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2e3bff]/60 bg-[#2e3bff]/15 px-4 py-3 text-sm text-white">
              <div>
                <span class="text-xs text-white/80">الفئة المقترحة لك: </span>
                <strong class="font-extrabold">{{ rec.nameAr }}</strong>
                <span class="ms-2 text-xs text-white/85">({{ rec.annualFeeHalalas === 0 ? 'مجاناً' : rec.fee + ' ريال سنوياً' }})</span>
              </div>
              <a
                [routerLink]="['/register']"
                [queryParams]="{ tier: rec.code }"
                class="rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#0b0e1d] transition hover:bg-white/90"
              >
                التسجيل في الفئة المقترحة ←
              </a>
            </div>
          }
        </aside>

        <!-- Qistas-style Engraved Sliding Switcher (Personal vs Organization) -->
        <div class="mt-8 flex justify-center">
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
          id="cxa-plans-tabpanel"
          role="tabpanel"
          [attr.aria-labelledby]="selectedAudience() === 'INDIVIDUAL' ? 'tab-individual' : 'tab-company'"
          [class]="plansGridClass()"
        >
          @if (visibleTiers().length === 0) {
            <div role="status" class="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-[#666666]">
              لا توجد فئات عضوية متاحة لهذا النوع حالياً.
            </div>
          }
          @for (tier of visibleTiers(); track tier.code) {
            <a
              [routerLink]="['/register']"
              [queryParams]="{ tier: tier.code }"
              class="cxa-plan-col group relative flex cursor-pointer flex-col justify-between rounded-3xl border-2 border-white/10 bg-white/[0.02] p-6 text-inherit no-underline transition duration-300 hover:-translate-y-1.5 hover:border-[#2e3bff] hover:bg-white/[0.05] hover:shadow-[0_20px_50px_rgba(46,59,255,0.22)]"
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
                      class="absolute -top-1 end-[calc(50%+3.5rem)] z-20 whitespace-nowrap rounded-full bg-[#2e3bff] px-3.5 py-1 text-xs font-bold text-white shadow-lg"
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
                <h3 class="mt-3 text-center text-xl font-bold text-white">{{ tier.nameAr }}</h3>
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

                <!-- Benefits Checklist -->
                @if (tier.benefits.length > 0) {
                  <ul class="mt-6 space-y-3 text-start text-sm leading-relaxed text-white/90">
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
              </div>

              <div class="mt-8">
                <span
                  class="flex w-full items-center justify-center rounded-xl border border-white/10 bg-[#0d1126]/90 px-5 py-3.5 text-sm font-semibold text-white transition group-hover:border-[#2e3bff] group-hover:bg-[#2e3bff]"
                >
                  احصل على العضوية
                </span>
              </div>
            </a>
          }
        </div>
      </div>
    </section>

    <!-- 5. Detailed Comparison Table & Studio CTA (White Section) -->
    <section class="bg-white px-6 py-16">
      <div class="mx-auto max-w-[1200px]">
        @if (tierViews().length > 1) {
          <div class="hidden md:block">
            <h2 class="text-center text-2xl font-bold text-[#0b0e1d] sm:text-3xl">مقارنة المزايا بين الفئات</h2>
            <p class="mt-2 text-center text-sm text-[#666666]">حقوق التصويت، حضور الفعاليات، والخصومات لكل فئة.</p>
            <div class="mt-8 overflow-x-auto rounded-2xl border border-[#e5e7eb] bg-white shadow-sm">
              <table class="w-full text-sm">
                <caption class="sr-only">مقارنة مزايا فئات العضوية</caption>
                <thead class="border-b border-[#e5e7eb] bg-[#f8f9fa]">
                  <tr>
                    <th scope="col" class="px-5 py-4 text-start font-semibold text-[#666666]">الميزة</th>
                    @for (tier of tierViews(); track tier.code) {
                      <th scope="col" class="px-5 py-4 text-center font-bold text-[#0b0e1d]">{{ tier.nameAr }}</th>
                    }
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr>
                    <th scope="row" class="px-5 py-3.5 text-start font-medium text-[#0b0e1d]">الرسوم السنوية</th>
                    @for (tier of tierViews(); track tier.code) {
                      <td class="tabular-nums px-5 py-3.5 text-center font-bold text-[#323A89]">
                        @if (tier.annualFeeHalalas === 0) {
                          <span>مجاناً</span>
                        } @else {
                          <span class="inline-flex items-center justify-center gap-1.5">
                            <span dir="ltr">{{ tier.fee }}</span>
                            <img
                              src="/cxa/Currency-Symbol.svg"
                              alt="ريال سعودي"
                              class="inline-block h-4 w-auto opacity-85"
                            />
                          </span>
                        }
                      </td>
                    }
                  </tr>
                  <tr>
                    <th scope="row" class="px-5 py-3.5 text-start font-medium text-[#0b0e1d]">الفئة المستهدفة</th>
                    @for (tier of tierViews(); track tier.code) {
                      <td class="px-5 py-3.5 text-center text-[#666666]">{{ tier.audience === 'COMPANY' ? 'الشركات والجهات' : 'الأفراد' }}</td>
                    }
                  </tr>
                  @for (feature of features; track feature.label; let i = $index) {
                    <tr>
                      <th scope="row" class="px-5 py-3.5 text-start font-medium text-[#0b0e1d]">{{ feature.label }}</th>
                      @for (tier of tierViews(); track tier.code) {
                        <td class="px-5 py-3.5 text-center">
                          @if (tier.features[i]) {
                            <span class="font-bold text-[#323A89]" aria-hidden="true">✓</span>
                            <span class="sr-only">متاح</span>
                          } @else {
                            <span class="text-gray-300" aria-hidden="true">—</span>
                            <span class="sr-only">غير متاح</span>
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <div class="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa] p-8">
          <div>
            <h2 class="text-xl font-bold text-[#0b0e1d]">استوديو بطاقة الترحيب الرسمية (لينكدإن)</h2>
            <p class="mt-1 text-sm text-[#666666]">أضف صورتك الشخصية، اختر اللقب، وعدّل تهجئة الاسم لتصدير بطاقة الترحيب بصيغة PNG عالية الدقة.</p>
          </div>
          <a
            routerLink="/studio"
            class="inline-flex items-center gap-2 rounded-lg border border-[#0b0e1d] px-6 py-3 text-sm font-semibold text-[#0b0e1d] transition hover:bg-[#0b0e1d] hover:text-white"
          >
            فتح استوديو البطاقة
          </a>
        </div>

        <athar-ces-pulse
          class="mt-8 block"
          touchpoint="PUBLIC_TIERS"
          mode="public"
          prompt="ما مدى سهولة مقارنة فئات العضوية اليوم؟"
        />
      </div>
    </section>
  `,
})
export class TierComparisonComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly audienceSwitcher = viewChild<ElementRef<HTMLElement>>('audienceSwitcher');
  private readonly individualTab = viewChild<ElementRef<HTMLButtonElement>>('individualTab');
  private readonly companyTab = viewChild<ElementRef<HTMLButtonElement>>('companyTab');

  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private hasInteracted = false;

  protected readonly features = MATRIX_FEATURES;
  protected readonly tiers = signal<Tier[]>(FALLBACK_TIERS);
  protected readonly selectedAudience = signal<AccountType>('INDIVIDUAL');
  protected readonly quizAudience = signal<AccountType | null>(null);
  protected readonly quizGoal = signal<'STANDARD' | 'PREMIUM' | null>(null);

  protected readonly recommendedTier = computed<TierView | null>(() => {
    const audience = this.quizAudience();
    if (!audience) return null;
    const all = this.tierViews();
    if (audience === 'COMPANY') {
      return all.find((t) => t.code === 'GOLD_ORG') ?? all.find((t) => t.audience === 'COMPANY') ?? null;
    }
    const goal = this.quizGoal();
    if (!goal) return null;
    const targetCode = goal === 'PREMIUM' ? 'AMBASSADOR' : 'AFFILIATE';
    return all.find((t) => t.code === targetCode) ?? all.find((t) => (t.audience ?? 'INDIVIDUAL') === 'INDIVIDUAL') ?? null;
  });

  protected readonly tierViews = computed<TierView[]>(() =>
    this.tiers().map((t) => {
      const benefits = parseBenefits(t.benefitsAr);
      const cardClass =
        t.code === 'AMBASSADOR'
          ? 'cxa-v-card--ambassador'
          : t.code === 'GOLD_ORG'
            ? 'cxa-v-card--gold-org'
            : t.code === 'DIAMOND_ORG'
              ? 'cxa-v-card--diamond-org'
              : t.code === 'STARTUP_ORG' || t.code === 'SUPPORTER'
                ? 'cxa-v-card--startup-org'
                : 'cxa-v-card--affiliate';
      return {
        ...t,
        fee: feeSar(t.annualFeeHalalas),
        benefits,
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

  protected readonly individualTierCount = computed(
    () => this.tierViews().filter((tier) => (tier.audience ?? 'INDIVIDUAL') === 'INDIVIDUAL').length,
  );
  protected readonly companyTierCount = computed(
    () => this.tierViews().filter((tier) => tier.audience === 'COMPANY').length,
  );

  protected readonly plansGridClass = computed(() => {
    const count = this.visibleTiers().length;
    if (count === 1) return 'mx-auto mt-10 grid max-w-md gap-8';
    if (count === 2) return 'mx-auto mt-10 grid max-w-4xl gap-8 md:grid-cols-2';
    return 'mt-10 grid gap-8 md:grid-cols-3';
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

  protected onQuizAudience(audience: AccountType): void {
    this.quizAudience.set(audience);
    if (audience === 'COMPANY') {
      this.quizGoal.set(null);
    }
    this.selectAudience(audience);
  }

  protected resetQuiz(): void {
    this.quizAudience.set(null);
    this.quizGoal.set(null);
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
