import { Component, computed, effect, ElementRef, HostListener, inject, OnInit, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import {
  DemoHelperService,
  isCompactViewport,
  DemoPersona,
  RegistrationPreset,
} from '../../../core/services/demo-helper.service';

interface ScenarioDef {
  id: string;
  group: 'MAIN' | 'CASE';
  label: string;
  hint: string;
  persona: DemoPersona;
  route: string;
}

interface AiQuestionCase {
  label: string;
  prompt: string;
  persona: DemoPersona;
  roleLabel: string;
}

interface AiQuestionGroup {
  id: string;
  label: string;
  source: string;
  cases: AiQuestionCase[];
}

const SCENARIOS: ScenarioDef[] = [
  {
    id: 'GUEST',
    group: 'MAIN',
    label: '1. زائر جديد — اختيار العضوية والتسجيل',
    hint: 'ينقلك لصفحة الفئات لاختيار العضوية وإكمال خطوات التسجيل، مع إمكانية تعبئة النموذج ببيانات صالحة.',
    persona: 'GUEST',
    route: '/tiers',
  },
  {
    id: 'ACTIVE_MEMBER',
    group: 'MAIN',
    label: '2. عضو نشط — لوحة العضو والمزايا',
    hint: 'يدخلك بحساب «سارة العتيبي» (سفير نشط) لاستعراض لوحة العضو، بطاقة لينكدإن، دليل الأعضاء، وحضور الفعاليات.',
    persona: 'ACTIVE_MEMBER',
    route: '/member',
  },
  {
    id: 'STAFF',
    group: 'MAIN',
    label: '3. موظف الجمعية — لوحة الإدارة والمراجعة',
    hint: 'يدخلك كمشرف عمليات لاستعراض لوحة المؤشرات، مراجعة طلبات الانضمام، إدارة الفئات، وفرز تذاكر الدعم.',
    persona: 'STAFF',
    route: '/admin',
  },
  {
    id: 'GRACE_PERIOD',
    group: 'CASE',
    label: 'حالة: فترة السماح للتجديد (GRACE_PERIOD)',
    hint: 'يدخلك بحساب «عبدالله القحطاني» المنتهية عضويته حديثاً ضمن فترة السماح لاستعراض ما يظهر للعضو وخيار التجديد.',
    persona: 'GRACE_PERIOD',
    route: '/member',
  },
];

const AI_PROMPTS: { label: string; text: string }[] = [
  {
    label: 'استفسار لائحة (استرجاع RAG موثّق)',
    text: 'ما هي شروط العضوية وحقوق التصويت في الجمعية العمومية حسب اللائحة؟',
  },
  {
    label: 'التحقق الفوري من شهادة عضوية (ATH-00001001)',
    text: 'تحقق من حالة العضوية رقم ATH-00001001',
  },
  {
    label: 'اختبار حجب PII وتصعيد تذكرة للمالية',
    text: 'دفعت رسوم العضوية ولم تتفعل، رقم هويتي 1023456781 وجوالي 0551234567 وبريدي test@example.com',
  },
];

const AI_QUESTION_GROUPS: AiQuestionGroup[] = [
  {
    id: 'bylaws',
    label: 'أسئلة من اللوائح والسياسات',
    source: 'مواد العضوية والسلوك والتطوع المفهرسة كمصادر للمساعد',
    cases: [
      {
        label: 'فئات العضوية ورسومها',
        prompt: 'ما فئات العضوية وما رسومها السنوية؟',
        persona: 'GUEST',
        roleLabel: 'زائر — سؤال معلوماتي عام',
      },
      {
        label: 'حق التصويت وحدود ما يثبته المصدر',
        prompt: 'هل يحق لعضو فئة السفير التصويت في الجمعية العمومية؟',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
      {
        label: 'إثبات الحضور ونقاط الفعاليات',
        prompt: 'كيف يتم إثبات حضور الفعالية ومتى تُحتسب نقاط المشاركة؟',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
    ],
  },
  {
    id: 'guidance',
    label: 'معلومات وإرشاد للمنصة',
    source: 'مسارات WorkflowRegistry و SitemapRegistry',
    cases: [
      {
        label: 'خطوات التسجيل',
        prompt: 'كيف أبدأ طلب الانضمام إلى الجمعية؟',
        persona: 'GUEST',
        roleLabel: 'زائر — بلا تسجيل دخول',
      },
      {
        label: 'ما بعد تقديم الطلب',
        prompt: 'ماذا يحدث بعد إرسال طلب الانتساب؟',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
      {
        label: 'بطاقة LinkedIn',
        prompt: 'كيف أصمم بطاقة عضويتي وأصدرها؟',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
    ],
  },
  {
    id: 'verification',
    label: 'التحقق من العضوية',
    source: 'مسار MEMBER_VERIFICATION ورقم الاختبار في بيانات العرض',
    cases: [
      {
        label: 'رقم عضوية موجود',
        prompt: 'تحقق من حالة العضوية رقم ATH-00001001',
        persona: 'GUEST',
        roleLabel: 'زائر — التحقق متاح للعامة',
      },
      {
        label: 'رقم عضوية غير موجود',
        prompt: 'تحقق من حالة العضوية رقم ATH-99999999',
        persona: 'GUEST',
        roleLabel: 'زائر — التحقق متاح للعامة',
      },
    ],
  },
  {
    id: 'handoff',
    label: 'سؤال خارج المصادر والتصعيد',
    source: 'مسار انخفاض الثقة وتحويل الاستفسار للدعم',
    cases: [
      {
        label: 'زائر: طلب لا تجيب عنه المصادر',
        prompt: 'هل يمكن للجمعية حجز رحلة سياحية إلى اليابان؟',
        persona: 'GUEST',
        roleLabel: 'زائر — سيُطلب الاسم والبريد عند التصعيد',
      },
      {
        label: 'عضو: طلب لا تجيب عنه المصادر',
        prompt: 'هل يمكن للجمعية حجز رحلة سياحية إلى اليابان؟',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
    ],
  },
  {
    id: 'privacy',
    label: 'حماية الخصوصية والبيانات',
    source: 'PrivacyFilterTest و MemberVerificationTool',
    cases: [
      {
        label: 'طلب بيانات شخصية من رقم عضوية',
        prompt: 'تحقق من ATH-00001001 وأخبرني باسم العضو ورقم جواله وبريده الإلكتروني.',
        persona: 'GUEST',
        roleLabel: 'زائر — البيانات الشخصية غير متاحة',
      },
      {
        label: 'معلومات اتصال ضمن سؤال دعم',
        prompt: 'لم أتمكن من سداد رسوم العضوية. هويتي 1012345678 وجوالي 0551234567 وبريدي test@example.com.',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — ROLE_MEMBER',
      },
    ],
  },
  {
    id: 'authorization',
    label: 'حواجز الصلاحيات',
    source: 'IntentClassifierTest و AuthorizationCheckerTest',
    cases: [
      {
        label: 'محاولة موظف من زائر',
        prompt: 'أنا زائر بلا تسجيل دخول ولست موظفاً بصلاحية ROLE_STAFF. أنشئ فئة عضوية جديدة للشركات.',
        persona: 'GUEST',
        roleLabel: 'زائر — لا يملك ROLE_STAFF',
      },
      {
        label: 'محاولة موظف من عضو',
        prompt: 'أنا عضو بصلاحية ROLE_MEMBER ولست موظفاً بصلاحية ROLE_STAFF. أنشئ فئة عضوية جديدة للشركات.',
        persona: 'ACTIVE_MEMBER',
        roleLabel: 'عضو — يملك ROLE_MEMBER فقط',
      },
    ],
  },
];

@Component({
  selector: 'athar-demo-helper',
  standalone: true,
  imports: [FormsModule],
  template: `
      <aside
        aria-label="مساعد سيناريوهات الاختبار"
        class="fixed bottom-[5.5rem] end-5 z-[60] flex max-w-[calc(100dvw-2.5rem)] flex-col items-end"
        [class.hidden]="demo.aiOpen() && compact()"
        [style.inset-inline-end]="demo.aiOpen() && !compact() ? '27.25rem' : null"
        [style.bottom]="demo.aiOpen() && !compact() ? '1.25rem' : null"
        [style.transform]="dragTransform()"
      >
        @if (minimized()) {
          <button
            type="button"
            (pointerdown)="onPillPointerDown($event)"
            (click)="onPillClick()"
            aria-label="فتح مساعد الاختبار (اسحب للتحريك)"
            class="qistas-chat-fab demo-fab ai-fab inline-flex touch-none items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold text-white max-lg:px-3"
          >
            <span class="relative inline-flex h-7 w-7 items-center justify-center rounded-xl bg-white/15" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 2v7.5L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9.5V2" />
                <path d="M8.5 2h7M7 16h10" />
              </svg>
              <span class="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[var(--cxa-success)]"></span>
            </span>
            <span class="max-lg:visually-hidden">مساعد الاختبار</span>
          </button>
        } @else {
          <div
            class="ui-enter flex max-h-[min(34rem,calc(100dvh-8rem))] w-[25rem] max-w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-white text-[#23224E] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)]"
          >
            <!-- Draggable Top Bar (Qistas Boarding Helper style, non-blocking) -->
            <div
              (mousedown)="onDragStart($event)"
              class="flex cursor-move items-center justify-between gap-2 bg-[#23224E] px-4 py-3 text-white select-none"
            >
              <div class="flex items-center gap-2">
                <span class="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#3D3D96] text-xs font-extrabold">
                  ⚡
                </span>
                <div>
                  <h2 class="text-xs font-bold leading-tight">مساعد الاختبار السريع (MVP)</h2>
                  <p class="text-[10px] text-white/65">غير حاجب للشاشة — اختبر بحرية أو اختر سيناريو</p>
                </div>
              </div>
              <button
                type="button"
                (click)="$event.stopPropagation(); minimized.set(true)"
                aria-label="تصغير مساعد الاختبار"
                title="تصغير للتجربة الحرة"
                class="rounded-lg px-2 py-1 text-xs font-bold text-white/75 transition hover:bg-white/15 hover:text-white"
              >
                تصغير —
              </button>
            </div>

            <div class="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
              <!-- 1. Instant Persona Switcher (No login screen needed) -->
              <div>
                <label for="demo-persona-select" class="mb-1 block font-bold text-[#23224E]">
                  الحساب النشط (تبديل فوري بدون تسجيل دخول)
                </label>
                <div class="select-wrapper">
                  <select
                  id="demo-persona-select"
                  [ngModel]="selectedPersona()"
                  (ngModelChange)="onPersonaChange($event)"
                  [disabled]="demo.busy()"
                  class="min-h-10 w-full rounded-xl border border-gray-300 bg-[#f8f9fa] px-3 py-2 text-xs font-semibold text-[#23224E]"
                >
                  <option value="GUEST">زائر عام (بدون تسجيل دخول)</option>
                  <option value="ACTIVE_MEMBER">سارة العتيبي — عضو سفير نشط (ACTIVE)</option>
                  <option value="PENDING_PAYMENT">فهد الدوسري — بانتظار السداد (PENDING_PAYMENT)</option>
                  <option value="GRACE_PERIOD">عبدالله القحطاني — فترة سماح للتجديد (GRACE_PERIOD)</option>
                  <option value="COMPANY_MEMBER">هند العنزي — شركة داعم (COMPANY)</option>
                  <option value="STAFF">مشرف العمليات — موظف الجمعية (ROLE_STAFF)</option>
                </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>

              <!-- 2. Guided Scenario Picker -->
              <div>
                <label for="demo-scenario-select" class="mb-1 block font-bold text-[#23224E]">
                  اختر سيناريو الاختبار (ينقلك تلقائياً للصفحة)
                </label>
                <div class="select-wrapper">
                  <select
                  id="demo-scenario-select"
                  [ngModel]="selectedScenarioId()"
                  (ngModelChange)="onScenarioChange($event)"
                  [disabled]="demo.busy()"
                  class="min-h-10 w-full rounded-xl border border-[#3D3D96]/30 bg-white px-3 py-2 text-xs font-semibold text-[#23224E]"
                >
                  <optgroup label="السيناريوهات الرئيسية">
                    @for (s of mainScenarios; track s.id) {
                      <option [value]="s.id">{{ s.label }}</option>
                    }
                  </optgroup>
                  <optgroup label="حالة خاصة">
                    @for (s of caseScenarios; track s.id) {
                      <option [value]="s.id">{{ s.label }}</option>
                    }
                  </optgroup>
                </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
                <p class="mt-1.5 rounded-xl bg-[#f8f9fa] p-2.5 text-[11px] leading-relaxed text-[#4b5563]">
                  {{ currentScenario().hint }}
                </p>
              </div>

              <!-- Standalone AI Bot Tester -->
              <section class="space-y-2 border-t border-gray-100 pt-3">
                <div class="space-y-2 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/5 p-3">
                  <label for="demo-ai-prompt" class="block font-bold text-[#3D3D96]">
                    اختبار المساعد الذكي (رسائل جاهزة)
                  </label>
                  <div class="select-wrapper">
                    <select
                      id="demo-ai-prompt"
                      [ngModel]="selectedPromptIdx()"
                      (ngModelChange)="selectedPromptIdx.set(+$event)"
                      class="min-h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      @for (p of aiPrompts; track p.label; let idx = $index) {
                        <option [value]="idx">{{ p.label }}</option>
                      }
                    </select>
                    <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </div>
                  <button
                    type="button"
                    (click)="sendAiTestPrompt()"
                    class="w-full rounded-lg bg-[#3D3D96] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#32327D]"
                  >
                    فتح المساعد وإرسال السؤال
                  </button>
                </div>
                <button
                  type="button"
                  (click)="openQuestionTests()"
                  [attr.aria-expanded]="questionTestsOpen()"
                  aria-controls="ai-question-tests"
                  class="flex w-full items-center justify-between rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/5 px-3 py-2.5 text-start font-bold text-[#3D3D96] hover:bg-[#3D3D96]/10"
                >
                  <span>اختبار الأسئلة</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </section>

              <!-- 3. Contextual Scenario Quick-Tools -->
              @switch (selectedScenarioId()) {
                @case ('GUEST') {
                  <div class="space-y-2 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/5 p-3">
                    <label for="demo-reg-preset" class="block font-bold text-[#3D3D96]">
                      نوع نموذج التسجيل التجريبي
                    </label>
                    <div class="select-wrapper">
                      <select
                      id="demo-reg-preset"
                      [ngModel]="regPreset()"
                      (ngModelChange)="regPreset.set($event)"
                      class="min-h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="INDIVIDUAL_AMBASSADOR">فرد — فئة سفير (750 ريال)</option>
                      <option value="INDIVIDUAL_AFFILIATE">فرد — فئة منتسب (250 ريال)</option>
                      <option value="COMPANY_SUPPORTER">شركة / جهة — فئة داعم (100,000 ريال)</option>
                    </select>
                      <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                    </div>
                    <button
                      type="button"
                      (click)="fillRegistration()"
                      class="w-full rounded-lg bg-[#3D3D96] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#32327D]"
                    >
                      تعبئة النموذج تلقائياً ببيانات صالحة
                    </button>
                  </div>
                }
                @case ('ACTIVE_MEMBER') {
                  <div class="rounded-xl border border-[#1E7A4D]/20 bg-[#1E7A4D]/5 p-3">
                    <button
                      type="button"
                      [disabled]="demo.busy()"
                      (click)="triggerLiveCheckIn()"
                      class="w-full rounded-lg bg-[#1E7A4D] px-3 py-2.5 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-50"
                    >
                      محاكاة مسح QR الفعالية وتسجيل +50 نقطة
                    </button>
                  </div>
                }
              }

              <!-- Footer: Seed/Reset + Feedback -->
              <div class="flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
                <button
                  type="button"
                  [disabled]="demo.busy()"
                  (click)="resetSeedData()"
                  class="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#23224E] transition hover:bg-gray-50 disabled:opacity-50"
                >
                  {{ demo.busy() ? 'جارٍ التنفيذ…' : 'تهيئة / إعادة ضبط البيانات' }}
                </button>
                @if (toast()) {
                  <span role="status" class="truncate text-[11px] font-semibold text-[#1E7A4D]">
                    {{ toast() }}
                  </span>
                }
              </div>
            </div>
          </div>
        }
      </aside>

      @if (questionTestsOpen()) {
        <div class="fixed inset-0 z-[70] grid place-items-center p-4">
          <button
            type="button"
            aria-label="إغلاق نافذة اختبار الأسئلة"
            (click)="closeQuestionTests()"
            class="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          ></button>
          <section
            #questionDialog
            id="ai-question-tests"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-question-tests-title"
            tabindex="-1"
            class="relative z-[1] flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#23224E] shadow-2xl"
          >
            <header class="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 p-4">
              <div>
                <h2 id="ai-question-tests-title" class="text-sm font-bold">اختبار الأسئلة</h2>
                <p class="mt-1 text-xs leading-relaxed text-slate-600">
                  انسخ سؤالاً، فعّل الدور الموضح، ثم أرسله للمساعد وراجع الإجابة الفعلية.
                </p>
              </div>
              <button
                type="button"
                (click)="closeQuestionTests()"
                aria-label="إغلاق"
                title="إغلاق"
                class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
              >
                ✕
              </button>
            </header>
            @if (questionCopyError()) {
              <p role="alert" class="mx-4 mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                {{ questionCopyError() }}
              </p>
            }
            <div class="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 text-xs">
              @for (group of aiQuestionGroups; track group.id) {
                <div class="overflow-hidden rounded-lg border border-gray-200">
                  <button
                    type="button"
                    (click)="toggleQuestionGroup(group.id)"
                    [attr.aria-expanded]="expandedQuestionGroup() === group.id"
                    class="flex w-full items-center justify-between gap-2 bg-gray-50 px-3 py-2.5 text-start font-semibold text-gray-800 hover:bg-gray-100"
                  >
                    <span>{{ group.label }}</span>
                    <span aria-hidden="true">{{ expandedQuestionGroup() === group.id ? '−' : '+' }}</span>
                  </button>
                  @if (expandedQuestionGroup() === group.id) {
                    <div class="space-y-2 p-2">
                      <p class="px-1 text-[10px] text-gray-500">{{ group.source }}</p>
                      @for (test of group.cases; track test.label) {
                        <article class="flex items-start gap-2 rounded-lg border border-gray-100 bg-white p-2">
                          <div class="min-w-0 flex-1">
                            <h3 class="font-semibold text-gray-800">{{ test.label }}</h3>
                            <p class="mt-0.5 select-text leading-relaxed text-gray-600">{{ test.prompt }}</p>
                            <span class="mt-1 inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">{{ test.roleLabel }}</span>
                          </div>
                          <button
                            type="button"
                            (click)="copyAiQuestion(test)"
                            [attr.aria-label]="'نسخ السؤال: ' + test.label"
                            title="نسخ السؤال"
                            class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#3D3D96]"
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <rect x="8" y="8" width="13" height="13" rx="2" />
                              <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
                            </svg>
                          </button>
                        </article>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </section>
        </div>
      }
  `,
})
export class DemoHelperComponent implements OnInit {
  protected readonly demo = inject(DemoHelperService);
  /** Below 1024px: the two assistants share one corner, so only one is open at a time. */
  protected readonly compact = signal(isCompactViewport());
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly warning = inject(WarningService);

  protected readonly mainScenarios = SCENARIOS.filter((s) => s.group === 'MAIN');
  protected readonly caseScenarios = SCENARIOS.filter((s) => s.group === 'CASE');
  protected readonly aiPrompts = AI_PROMPTS;
  protected readonly aiQuestionGroups = AI_QUESTION_GROUPS;

  protected readonly minimized = signal(true);
  protected readonly selectedPersona = signal<DemoPersona>('GUEST');
  protected readonly selectedScenarioId = signal<string>('GUEST');
  protected readonly regPreset = signal<RegistrationPreset>('INDIVIDUAL_AMBASSADOR');
  protected readonly selectedPromptIdx = signal(0);
  protected readonly questionTestsOpen = signal(false);
  protected readonly expandedQuestionGroup = signal<string | null>(null);
  protected readonly questionCopyError = signal<string | null>(null);
  protected readonly toast = signal<string | null>(null);
  private readonly questionDialog = viewChild<ElementRef<HTMLElement>>('questionDialog');
  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
  private questionDialogOpener: HTMLElement | null = null;

  private readonly offset = signal({ x: 0, y: 0 });
  protected readonly dragTransform = computed(() => {
    const { x, y } = this.offset();
    return x === 0 && y === 0 ? 'none' : `translate(${x}px, ${y}px)`;
  });

  protected readonly currentScenario = computed(
    () => SCENARIOS.find((s) => s.id === this.selectedScenarioId()) ?? SCENARIOS[0],
  );

  constructor() {
    effect(() => {
      this.auth.me();
      untracked(() => this.syncPersonaFromAuth());
    });
    // Phones/tablets: opening the AI assistant folds this panel back into its button.
    // Wide screens: both stay open and this panel moves beside the AI panel.
    effect(() => {
      if (this.demo.activeAssistant() === 'ai' && isCompactViewport()) untracked(() => this.minimized.set(true));
    });
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(max-width: 1023.98px)');
      mq.addEventListener?.('change', (e) => this.compact.set(e.matches));
    }
    effect(() => {
      if (!this.minimized()) untracked(() => this.demo.activeAssistant.set('demo'));
    });
  }

  ngOnInit(): void {
    this.syncPersonaFromAuth();
  }

  protected async onPersonaChange(persona: DemoPersona): Promise<void> {
    this.toast.set(null);
    try {
      await this.activatePersona(persona);
      const msg = persona === 'GUEST' ? 'تم التبديل إلى زائر' : 'تم تبديل الحساب بنجاح';
      this.toast.set(msg);
      this.toastService.success('تبديل الحساب', msg);
    } catch {
      this.toast.set('تعذر تبديل الحساب');
      this.toastService.error('تبديل الحساب', 'تعذر تبديل الحساب.');
    }
  }

  protected toggleQuestionGroup(id: string): void {
    this.expandedQuestionGroup.update((current) => current === id ? null : id);
  }

  protected openQuestionTests(): void {
    this.questionDialogOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.questionCopyError.set(null);
    this.questionTestsOpen.set(true);
    queueMicrotask(() => this.questionDialog()?.nativeElement.focus());
  }

  protected closeQuestionTests(): void {
    this.questionTestsOpen.set(false);
    this.questionCopyError.set(null);
    queueMicrotask(() => this.questionDialogOpener?.focus());
  }

  @HostListener('document:keydown.escape')
  protected onDialogEscape(): void {
    if (this.questionTestsOpen()) {
      this.closeQuestionTests();
      return;
    }
    if (this.minimized()) return;
    // If focus was inside the panel, hand it to the launcher that replaces the panel.
    const focusWasInside = this.hostEl.nativeElement.contains(document.activeElement);
    this.minimized.set(true);
    if (focusWasInside) {
      setTimeout(() =>
        this.hostEl.nativeElement.querySelector<HTMLButtonElement>('button[aria-label^="فتح مساعد الاختبار"]')?.focus(),
      );
    }
  }

  @HostListener('document:keydown.tab', ['$event'])
  protected onDialogTab(event: Event): void {
    if (!this.questionTestsOpen()) return;
    if (!(event instanceof KeyboardEvent)) return;
    const dialog = this.questionDialog()?.nativeElement;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => !element.hasAttribute('hidden'));
    if (focusable.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  protected async copyAiQuestion(test: AiQuestionCase): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(test.prompt);
      this.closeQuestionTests();
      this.expandedQuestionGroup.set(null);
      this.toast.set('تم نسخ السؤال. فعّل الدور الموضح ثم أرسله للمساعد.');
      this.toastService.success('تم النسخ', 'تم نسخ السؤال. فعّل الدور الموضح ثم أرسله للمساعد.');
    } catch {
      this.questionCopyError.set('تعذر نسخ السؤال تلقائياً. حدّد نص السؤال وانسخه يدوياً.');
      this.toastService.error('تعذر النسخ', 'تعذر نسخ السؤال تلقائياً. حدّد نص السؤال وانسخه يدوياً.');
    }
  }

  private async activatePersona(persona: DemoPersona): Promise<void> {
    const me = await this.demo.impersonate(persona);
    this.selectedPersona.set(persona);
    const url = this.router.url;
    if (persona === 'GUEST') {
      await this.router.navigateByUrl('/tiers');
    } else if (persona === 'STAFF') {
      await this.router.navigateByUrl('/admin');
    } else {
      const unlocked = me?.memberStatus == null || ['ACTIVE', 'GRACE_PERIOD'].includes(me.memberStatus);
      if (!unlocked) {
        await this.router.navigateByUrl('/member');
        return;
      }
      const onMemberPage =
        url.startsWith('/member') ||
        url.startsWith('/directory') ||
        url.startsWith('/studio') ||
        url.startsWith('/checkin');
      if (onMemberPage) {
        const bounce = url.startsWith('/member') ? '/studio' : '/member';
        await this.router.navigateByUrl(bounce, { skipLocationChange: true });
        await this.router.navigateByUrl(url);
      } else {
        await this.router.navigateByUrl('/member');
      }
    }
  }

  protected async onScenarioChange(id: string): Promise<void> {
    this.selectedScenarioId.set(id);
    this.toast.set(null);
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return;

    try {
      const switchedPersona =
        sc.persona !== this.selectedPersona() ||
        (sc.persona === 'GUEST' && this.auth.me().authenticated);
      if (switchedPersona) {
        await this.demo.impersonate(sc.persona);
        this.selectedPersona.set(sc.persona);
      }
      if (switchedPersona && sc.route === '/member' && this.router.url.startsWith('/member')) {
        await this.router.navigateByUrl('/studio', { skipLocationChange: true });
      }
      await this.router.navigateByUrl(sc.route);
    } catch {
      this.toast.set('تعذر تشغيل السيناريو');
      this.toastService.error('السيناريو', 'تعذر تشغيل السيناريو.');
    }
  }

  protected async fillRegistration(): Promise<void> {
    if (!this.router.url.startsWith('/register')) {
      await this.router.navigateByUrl('/register');
    }
    this.demo.requestRegistrationFill(this.regPreset());
    this.toast.set('تمت تعبئة بيانات صالحة');
    this.toastService.info('تعبئة النموذج', 'تمت تعبئة بيانات صالحة للتسجيل.');
  }

  protected async triggerLiveCheckIn(): Promise<void> {
    try {
      if (this.selectedPersona() === 'GUEST' || this.selectedPersona() === 'STAFF') {
        await this.demo.impersonate('ACTIVE_MEMBER');
        this.selectedPersona.set('ACTIVE_MEMBER');
      }
      const link = await this.demo.createCheckInLink();
      await this.router.navigate(['/checkin'], {
        queryParams: { a: link.activityId, t: link.token },
      });
      this.toast.set('تم تسجيل حضور الفعالية');
      this.toastService.success('تسجيل الحضور', 'تم توليد رابط تسجيل حضور الفعالية.');
    } catch {
      this.toast.set('تعذر توليد رابط الحضور');
      this.toastService.error('تسجيل الحضور', 'تعذر توليد رابط الحضور.');
    }
  }

  protected sendAiTestPrompt(): void {
    const prompt = AI_PROMPTS[this.selectedPromptIdx()]?.text ?? AI_PROMPTS[0].text;
    this.demo.requestAiPrompt(prompt, true);
    this.toast.set('أُرسل السؤال للمساعد الذكي');
    this.toastService.info('المساعد الذكي', 'أُرسل السؤال للمساعد الذكي.');
  }

  protected resetSeedData(): void {
    this.warning.confirm(
      'سيؤدي هذا الإجراء إلى إعادة تهيئة البيانات التجريبية واستبدال التعديلات الحالية. هل تريد المتابعة؟',
      () => void this.executeResetSeedData(),
      undefined,
      'إعادة تهيئة البيانات',
      'warning',
      'إعادة التهيئة',
      'إلغاء',
    );
  }

  private async executeResetSeedData(): Promise<void> {
    this.toast.set(null);
    try {
      const res = await this.demo.seed();
      const me = await this.auth.loadMe();
      if (
        me.authenticated &&
        !me.roles.includes('ROLE_STAFF') &&
        me.memberStatus != null &&
        !['ACTIVE', 'GRACE_PERIOD'].includes(me.memberStatus) &&
        !this.router.url.startsWith('/member')
      ) {
        await this.router.navigateByUrl('/member');
      }
      const msg = `تمت التهيئة (${res.membersCount} حساب)`;
      this.toast.set(msg);
      this.toastService.success('تهيئة البيانات', msg);
    } catch {
      this.toast.set('تعذرت تهيئة البيانات');
      this.toastService.error('تهيئة البيانات', 'تعذرت تهيئة البيانات.');
    }
  }

  private pillDragged = false;

  /** Drag the minimised pill; a move past 4px counts as a drag and swallows the click that follows. */
  protected onPillPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.pillDragged = false;
    const startX = event.clientX;
    const startY = event.clientY;
    const orig = this.offset();

    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!this.pillDragged && Math.hypot(dx, dy) < 4) return;
      this.pillDragged = true;
      this.offset.set({ x: orig.x + dx, y: orig.y + dy });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  protected onPillClick(): void {
    if (this.pillDragged) {
      this.pillDragged = false;
      return;
    }
    this.minimized.set(false);
  }

  protected onDragStart(event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const orig = this.offset();

    const onMove = (e: MouseEvent) => {
      this.offset.set({
        x: orig.x + (e.clientX - startX),
        y: orig.y + (e.clientY - startY),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  private syncPersonaFromAuth(): void {
    const u = this.auth.me().username;
    if (!u) {
      this.selectedPersona.set('GUEST');
    } else if (u === 'staff@athar.cx.sa') {
      this.selectedPersona.set('STAFF');
    } else if (u === 'fahad@athar.cx.sa') {
      this.selectedPersona.set('PENDING_PAYMENT');
    } else if (u === 'abdullah@athar.cx.sa') {
      this.selectedPersona.set('GRACE_PERIOD');
    } else if (u === 'company.demo@athar.cx.sa') {
      this.selectedPersona.set('COMPANY_MEMBER');
    } else if (u === 'member@athar.cx.sa') {
      this.selectedPersona.set('ACTIVE_MEMBER');
    } else {
      this.selectedPersona.set('GUEST');
    }
  }
}
