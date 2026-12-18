import { Component, computed, effect, ElementRef, inject, OnInit, signal, untracked, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MemberDashboard, PartnerOffer } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { date, MEMBER_STATUS } from '../../admin/admin-format';
import { MemberStatus } from '../../admin/admin.models';
import { CesPulseComponent } from '../../../shared/components/ces-pulse/ces-pulse.component';
import { encodeQr } from '../../../shared/components/linkedin-card-studio/qr-matrix';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';

/** Modules of white space around the code, required by QR readers. */
const QR_QUIET = 4;

const BADGES: Record<string, { label: string; hint: string }> = {
  WELCOME: { label: 'شارة الترحيب', hint: 'عند الانضمام لأول مرة' },
  ACTIVE_PARTICIPANT: { label: 'مشارك نشط', hint: 'حضور 5 فعاليات أو أكثر' },
  VOLUNTEER: { label: 'متطوع', hint: 'المشاركة في نشاط تطوعي' },
  VOICE_OF_CUSTOMER: { label: 'صوت العميل', hint: 'تقييم تجربة الخدمة' },
};

const CES_MIN_LABEL = 'صعب جداً';
const CES_MAX_LABEL = 'سهل جداً';

interface ImpactLevel {
  level: number;
  title: string;
  minPoints: number;
  nextPoints: number | null;
  progressPercent: number;
  pointsToNext: number;
}

function resolveImpactLevel(points: number): ImpactLevel {
  const safe = Math.max(0, points);
  if (safe >= 300) {
    return { level: 4, title: 'قائد أثر', minPoints: 300, nextPoints: null, progressPercent: 100, pointsToNext: 0 };
  }
  if (safe >= 150) {
    return {
      level: 3,
      title: 'مؤثّر',
      minPoints: 150,
      nextPoints: 300,
      progressPercent: Math.round(((safe - 150) / 150) * 100),
      pointsToNext: 300 - safe,
    };
  }
  if (safe >= 50) {
    return {
      level: 2,
      title: 'مساهم',
      minPoints: 50,
      nextPoints: 150,
      progressPercent: Math.round(((safe - 50) / 100) * 100),
      pointsToNext: 150 - safe,
    };
  }
  return {
    level: 1,
    title: 'مبادر',
    minPoints: 0,
    nextPoints: 50,
    progressPercent: Math.round((safe / 50) * 100),
    pointsToNext: 50 - safe,
  };
}

@Component({
  selector: 'athar-member-dashboard',
  standalone: true,
  imports: [FormsModule, RouterLink, CesPulseComponent, CountUpDirective],
  template: `
    @if (dashboard()?.status === 'PENDING_REVIEW') {
      <section class="flex min-h-[calc(100dvh-var(--cxa-nav-h))] items-center justify-center bg-[#f8f9fa] px-4 py-16">
        <div class="w-full max-w-lg rounded-3xl border border-[#e5e7eb] bg-white p-8 text-center shadow-sm sm:p-10">
          <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#3D3D96]/10 text-[#3D3D96]" aria-hidden="true">
            <svg class="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <span class="mt-5 inline-flex rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-bold text-[#3D3D96]">
            قيد المراجعة والموافقة
          </span>
          <h1 class="mt-4 text-2xl font-extrabold text-[#23224E] sm:text-3xl">
            طلبك قيد المراجعة حالياً
          </h1>
          <p class="mt-3 text-sm leading-relaxed text-[#666666]">
            @if (dashboard()?.annualFeeHalalas === 0) {
              يقوم فريق جمعية تجربة العميل السعودية حالياً بمراجعة طلبك، وعند الموافقة سيتم تفعيل عضويتك مباشرةً دون الحاجة للسداد.
            } @else {
              يقوم فريق جمعية تجربة العميل السعودية حالياً بمراجعة طلبك قبل الانتقال لمرحلة السداد. بعد الموافقة ستتمكن من إتمام الدفع ليتم تفعيل عضويتك فوراً.
            }
          </p>

          @if (dashboard(); as d) {
            <div class="mt-6 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3 text-xs text-[#414651]">
              <span class="font-bold text-[#23224E]">{{ d.fullNameAr }}</span>
              <span class="text-slate-300" aria-hidden="true">•</span>
              <span>فئة {{ d.tierNameAr }}</span>
            </div>
          }

          <div class="mt-7 border-t border-[#e5e7eb] pt-6 text-sm text-[#666666]">
            <p class="font-semibold text-[#23224E]">هل لديك استفسار؟</p>
            <p class="mt-1">
              تواصل معنا عبر البريد الإلكتروني:
              <a href="mailto:pr@cxa.sa" dir="ltr" class="font-bold text-[#3D3D96] underline-offset-4 hover:underline">
                pr&#64;cxa.sa
              </a>
            </p>
          </div>
        </div>
      </section>
    } @else if (dashboard()?.status === 'PENDING_PAYMENT') {
      <section class="flex min-h-[calc(100dvh-var(--cxa-nav-h))] items-center justify-center bg-[#f8f9fa] px-4 py-16">
        @if (dashboard(); as d) {
          <div class="w-full max-w-xl rounded-3xl border border-[#e5e7eb] bg-white p-8 text-center shadow-sm sm:p-10">
            <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700" aria-hidden="true">
              <svg class="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <span class="mt-5 inline-flex rounded-full bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-800">
              بانتظار السداد والتفعيل
            </span>
            <h1 class="mt-4 text-2xl font-extrabold text-[#23224E] sm:text-3xl">
              عضويتك بانتظار التفعيل
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-[#666666]">
              تم قبول طلبك. أكمل السداد إلكترونياً أو قدّم مرجع التحويل البنكي لتفعيل عضويتك وفتح بوابة الأعضاء.
            </p>

            <div class="mt-5 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3 text-xs text-[#414651]">
              <span class="font-bold text-[#23224E]">{{ d.fullNameAr }}</span>
              <span class="text-slate-300" aria-hidden="true">•</span>
              <span>فئة {{ d.tierNameAr }}</span>
            </div>

            @if (notice(); as n) {
              <div
                [attr.role]="n.kind === 'error' ? 'alert' : 'status'"
                class="mt-4 rounded-xl p-3 text-start text-sm font-medium ring-1"
                [class]="n.kind === 'error' ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-emerald-50 text-emerald-900 ring-emerald-200'"
              >
                {{ n.text }}
              </div>
            }

            @if (d.pendingBankTransferRef) {
              <p class="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 ring-1 ring-amber-200">
                تم تسجيل مرجع التحويل البنكي (<span class="font-mono" dir="ltr">{{ d.pendingBankTransferRef }}</span>) ويقوم فريق الجمعية بمراجعته لتحديد النتيجة في أقرب وقت ممكن.
              </p>
            }

            <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                (click)="renew()"
                [disabled]="renewing() || !!d.pendingBankTransferRef"
                class="rounded-xl bg-[#1E7A4D] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#23224E] disabled:opacity-50"
              >
                {{ renewing() ? 'جاري التحويل للسداد...' : 'إتمام السداد الإلكتروني' }}
              </button>
              <button
                type="button"
                (click)="bankTransferOpen.set(!bankTransferOpen())"
                class="rounded-xl border border-[#e5e7eb] bg-white px-5 py-3 text-sm font-bold text-[#23224E] transition hover:bg-[#f8f9fa]"
              >
                تحويل بنكي
              </button>
            </div>

            @if (bankTransferOpen()) {
              <form (submit)="submitBankTransfer($event)" class="mt-5 grid gap-3 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa] p-4 text-start">
                <div>
                  <label for="bank-ref" class="block text-xs font-bold text-slate-800">رقم مرجع التحويل البنكي</label>
                  <input
                    id="bank-ref"
                    name="bankTransferReference"
                    required
                    maxlength="120"
                    placeholder="SA-TRF-2026-0001"
                    dir="ltr"
                    [(ngModel)]="bankRef"
                    class="mt-1 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label for="bank-note" class="block text-xs font-bold text-slate-800">ملاحظة التحويل (اختياري)</label>
                  <input
                    id="bank-note"
                    name="note"
                    maxlength="500"
                    placeholder="اسم البنك المحوّل منه"
                    [(ngModel)]="bankNote"
                    class="mt-1 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  [disabled]="bankSubmitting()"
                  class="w-full rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#3D3D96] disabled:opacity-50"
                >
                  {{ bankSubmitting() ? 'جارٍ الإرسال…' : 'إرسال مرجع التحويل' }}
                </button>
              </form>
            }

            <div class="mt-7 border-t border-[#e5e7eb] pt-6 text-sm text-[#666666]">
              <p class="font-semibold text-[#23224E]">هل لديك استفسار؟</p>
              <p class="mt-1">
                تواصل معنا عبر البريد الإلكتروني:
                <a href="mailto:pr@cxa.sa" dir="ltr" class="font-bold text-[#3D3D96] underline-offset-4 hover:underline">
                  pr&#64;cxa.sa
                </a>
              </p>
            </div>
          </div>
        }
      </section>
    } @else {
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-4 sm:px-2">
          <div>
            <h1 class="text-3xl font-extrabold text-white sm:text-4xl">لوحة العضو</h1>
            <p class="mt-1.5 text-sm text-white/75">بطاقة العضوية، نقاط الأثر، وتجديد الاشتراك السنوي.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (canExportCard()) {
              <button
                type="button"
                (click)="openCesDialog()"
                class="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
              >
                تقييم تجربة الخدمة (CES 1-7)
              </button>
              <a
                routerLink="/directory/me"
                class="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
              >
                ملفي في دليل الأعضاء
              </a>
            }
          </div>
        </div>
      </div>

      <section class="mx-auto max-w-5xl px-4 pt-8 sm:px-6">

      @if (notice(); as n) {
        <div
          [attr.role]="n.kind === 'error' ? 'alert' : 'status'"
          class="mt-4 rounded-xl p-3 text-sm font-medium ring-1"
          [class]="n.kind === 'error' ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-emerald-50 text-emerald-900 ring-emerald-200'"
        >
          {{ n.text }}
        </div>
      }

      @if (showRenewalCes()) {
        <athar-ces-pulse
          class="mt-4 block"
          touchpoint="RENEWAL"
          mode="member"
          prompt="ما مدى سهولة إتمام السداد وتجديد عضويتك؟"
          (submitted)="load()"
        />
      }

      @if (dashboard(); as d) {
        @if (d.status === 'PENDING_REVIEW') {
          <div role="status" class="mt-6 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-900 ring-1 ring-indigo-200">
            <p class="font-bold">طلبك قيد المراجعة من فريق الجمعية</p>
            <p class="mt-1">سيُفتح لك السداد هنا مباشرة بعد قبول الطلب.</p>
          </div>
        } @else if (d.status === 'PENDING_PAYMENT') {
          <div class="mt-6 space-y-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="font-bold">تم قبول طلبك 🎉</p>
                <p class="mt-1">أكمل السداد إلكترونياً أو قدّم مرجع التحويل البنكي لتفعيل عضويتك وفتح جميع خدمات البوابة (البطاقة الرقمية، الدليل، والتذاكر).</p>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="renew()"
                  [disabled]="renewing() || !!d.pendingBankTransferRef"
                  class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {{ renewing() ? 'جاري التحويل للسداد...' : 'إتمام السداد الإلكتروني' }}
                </button>
                <button
                  type="button"
                  (click)="bankTransferOpen.set(!bankTransferOpen())"
                  class="rounded-xl border border-amber-400 bg-white px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100"
                >
                  تحويل بنكي
                </button>
              </div>
            </div>
            @if (d.pendingBankTransferRef) {
              <p class="rounded-lg bg-white/80 px-3 py-2 text-xs font-semibold text-amber-950">
                تم تسجيل مرجع التحويل البنكي (<span class="font-mono" dir="ltr">{{ d.pendingBankTransferRef }}</span>) وهو بانتظار مطابقة الإدارة المالية.
              </p>
            }
            @if (bankTransferOpen()) {
              <form (submit)="submitBankTransfer($event)" class="grid gap-3 rounded-xl border border-amber-200 bg-white p-4 sm:grid-cols-3">
                <div>
                  <label for="bank-ref" class="block text-xs font-bold text-slate-800">رقم مرجع التحويل البنكي</label>
                  <input
                    id="bank-ref"
                    name="bankTransferReference"
                    required
                    maxlength="120"
                    placeholder="SA-TRF-2026-0001"
                    dir="ltr"
                    [(ngModel)]="bankRef"
                    class="mt-1 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label for="bank-note" class="block text-xs font-bold text-slate-800">ملاحظة التحويل (اختياري)</label>
                  <input
                    id="bank-note"
                    name="note"
                    maxlength="500"
                    placeholder="اسم البنك المحوّل منه"
                    [(ngModel)]="bankNote"
                    class="mt-1 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div class="flex items-end">
                  <button
                    type="submit"
                    [disabled]="bankSubmitting()"
                    class="w-full rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#3D3D96] disabled:opacity-50"
                  >
                    {{ bankSubmitting() ? 'جارٍ الإرسال…' : 'إرسال مرجع التحويل' }}
                  </button>
                </div>
              </form>
            }
          </div>
        } @else if (d.status === 'REJECTED') {
          <div role="status" class="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-900 ring-1 ring-rose-200">
            لم يُقبل طلب الانضمام. للاستفسار تواصل مع الجمعية عبر pr&#64;cxa.sa.
          </div>
        } @else if (d.status === 'SUSPENDED') {
          <div role="status" class="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
            عضويتك موقوفة حالياً. للاستفسار تواصل مع الجمعية عبر pr&#64;cxa.sa.
          </div>
        }

        @if (d.tierCode === 'AMBASSADOR' && d.welcomePostStatus && d.welcomePostStatus !== 'NOT_APPLICABLE') {
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/5 px-4 py-3 text-sm">
            <div>
              <span class="font-bold text-[#3D3D96]">حالة ترحيب السفير عبر منصات الجمعية:</span>
              @if (d.welcomePostStatus === 'PUBLISHED') {
                <span class="ms-2 font-semibold text-emerald-800">تم نشر الترحيب على قنوات التواصل والبريد ✓</span>
              } @else {
                <span class="ms-2 font-semibold text-slate-700">
                  مجدول للنشر وفق جدول الجمعية{{ d.welcomePostScheduledFor ? ' بتاريخ ' + d.welcomePostScheduledFor : '' }}
                </span>
              }
            </div>
          </div>
        }

        @if (d.status === 'ACTIVE' && d.upgradeOptions && d.upgradeOptions.length > 0) {
          @for (opt of d.upgradeOptions; track opt.tierCode) {
            <div class="mt-4 rounded-xl border border-[#3D3D96]/30 bg-gradient-to-l from-[#3D3D96]/10 to-[#1E7A4D]/5 p-4 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p class="font-extrabold text-[#23224E]">
                    ترقية ذاتية متاحة: انتقل إلى عضوية {{ opt.tierNameAr }}
                  </p>
                  <p class="mt-0.5 text-xs text-slate-600">
                    سدد فرق الرسوم فقط (<strong class="text-[#3D3D96]">{{ opt.differenceHalalas / 100 }} ريال سعودي</strong>) للوصول للفعاليات الحصرية والترحيب الرسمي.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="upgradePanelOpen.set(!upgradePanelOpen())"
                  class="rounded-xl bg-[#3D3D96] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32327D]"
                >
                  {{ upgradePanelOpen() ? 'إخفاء' : 'ترقية العضوية الآن' }}
                </button>
              </div>
              @if (upgradePanelOpen()) {
                <form (submit)="upgradeTo($event, opt.tierCode)" class="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3">
                  @if (opt.requiresLinkedin && !d.linkedinUrl) {
                    <div class="min-w-[240px] flex-1">
                      <label for="upgrade-linkedin" class="block text-xs font-bold text-slate-800">رابط حساب LinkedIn (مطلوب للسفير)</label>
                      <input
                        id="upgrade-linkedin"
                        name="linkedinUrl"
                        type="url"
                        required
                        dir="ltr"
                        placeholder="https://www.linkedin.com/in/username"
                        [(ngModel)]="upgradeLinkedinUrl"
                        class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                  }
                  <button
                    type="submit"
                    [disabled]="upgrading()"
                    class="rounded-xl bg-[#1E7A4D] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#23224E] disabled:opacity-50"
                  >
                    {{ upgrading() ? 'جارٍ الترقية…' : 'سداد الفرق (' + (opt.differenceHalalas / 100) + ' ر.س) والترقية' }}
                  </button>
                </form>
              }
            </div>
          }
        }
        <div class="mt-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_17rem]">
          <article
            class="ui-reveal relative min-w-0 overflow-hidden rounded-2xl border border-white/15 p-6 text-white shadow-sm"
            [class]="cardBgClass()"
          >
            @if (d.tierCardBgImage) {
              <img [src]="d.tierCardBgImage" alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full object-cover" />
            }
            <div
              class="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/35 to-black/60"
              aria-hidden="true"
            ></div>
            <div class="relative z-[1]">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 class="text-xl font-bold text-white">{{ d.fullNameAr }}</h2>
                  @if (d.fullNameEn) {
                    <p class="text-sm text-white/75" dir="ltr">{{ d.fullNameEn }}</p>
                  }
                </div>
                <div class="flex flex-wrap gap-2">
                  <span class="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/20">
                    {{ d.tierNameAr }}
                  </span>
                  <span class="rounded-full px-3 py-1 text-xs font-bold" [class]="statusBadge().tone">
                    {{ statusBadge().label }}
                  </span>
                </div>
              </div>

              <dl class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div class="ui-reveal flex min-w-0 items-center gap-3 rounded-xl border border-white/15 bg-black/25 p-4 backdrop-blur-xs">
                  <span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18v14H3zM7 9h4M7 13h6M15 9h2" /></svg></span>
                  <div class="min-w-0">
                    <dt class="text-xs text-white/70">رقم العضوية</dt>
                    <dd class="mt-0.5 text-sm font-bold whitespace-nowrap text-white tabular-nums xl:text-[0.95rem]"><bdi dir="ltr">{{ d.membershipNumber }}</bdi></dd>
                  </div>
                </div>
                <div class="ui-reveal flex min-w-0 items-center gap-3 rounded-xl border border-white/15 bg-black/25 p-4 backdrop-blur-xs">
                  <span class="ui-icon-chip" style="background:var(--cxa-success);color:#fff" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" /></svg></span>
                  <div class="min-w-0">
                    <dt class="text-xs text-white/70">نقاط الأثر</dt>
                    <dd class="mt-0.5 text-2xl font-extrabold tabular-nums text-emerald-300"><span [atharCountUp]="d.points"></span></dd>
                  </div>
                </div>
                <div class="ui-reveal flex min-w-0 items-center gap-3 rounded-xl border border-white/15 bg-black/25 p-4 backdrop-blur-xs">
                  <span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" /></svg></span>
                  <div class="min-w-0">
                    <dt class="text-xs text-white/70">تاريخ الانتهاء (بتوقيت الرياض)</dt>
                    <dd class="mt-0.5 text-sm font-semibold text-white">{{ expiry() }}</dd>
                  </div>
                </div>
              </dl>

              <div class="mt-6 rounded-xl border border-white/15 bg-black/25 p-4 backdrop-blur-xs">
                <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span class="font-bold text-white">
                    مستوى الأثر: المستوى {{ impactLevel().level }} من 4 - {{ impactLevel().title }}
                  </span>
                  <span class="text-xs font-semibold text-emerald-300">
                    @if (impactLevel().nextPoints !== null) {
                      متبقي {{ impactLevel().pointsToNext }} نقطة للمستوى التالي
                    } @else {
                      وصلت إلى أعلى مستوى
                    }
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="تقدم مستوى الأثر"
                  [attr.aria-valuenow]="impactLevel().progressPercent"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  class="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/20"
                >
                  <div
                    class="ui-progress-fill h-full rounded-full bg-gradient-to-l from-[#818cf8] to-emerald-300 transition-all"
                    [style.width.%]="impactLevel().progressPercent"
                  ></div>
                </div>
              </div>

              <div class="mt-6">
                <h3 class="text-sm font-bold text-white/90">شارات العضوية</h3>
                @if (d.badges.length === 0) {
                  <p class="mt-2 text-xs text-white/70">لم تُكتسب شارات بعد. شارك في الفعاليات لجمع النقاط والشارات.</p>
                } @else {
                  <ul class="mt-2 flex flex-wrap gap-2">
                    @for (badge of d.badges; track badge) {
                      <li
                        class="rounded-lg bg-white/15 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/20"
                        [title]="badgeInfo(badge).hint"
                      >
                        {{ badgeInfo(badge).label }}
                      </li>
                    }
                  </ul>
                }
              </div>

              @if (canRenew() || canExportCard()) {
                <div class="mt-6 flex flex-wrap items-center gap-3">
                  @if (canRenew()) {
                    <button
                      type="button"
                      (click)="renew()"
                      [disabled]="renewing()"
                      class="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#23224E] transition hover:bg-white/90 disabled:opacity-50"
                    >
                      {{ renewing() ? 'جاري التجديد...' : 'تجديد العضوية لسنة إضافية' }}
                    </button>
                  }
                  @if (canExportCard()) {
                    <button
                      type="button"
                      (click)="openHarvestDialog()"
                      class="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                    >
                      عرض حصاد العام
                    </button>
                  }
                </div>
                @if (canExportCard()) {
                  <nav aria-label="إجراءات سريعة" class="mt-4 grid grid-cols-3 gap-2">
                    <a routerLink="/checkin" class="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-black/25 p-3 text-center text-xs font-bold text-white backdrop-blur-xs transition hover:border-white/50 hover:bg-white/15">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" /></svg>
                      تسجيل حضور
                    </a>
                    <a routerLink="/member/services" class="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-black/25 p-3 text-center text-xs font-bold text-white backdrop-blur-xs transition hover:border-white/50 hover:bg-white/15">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white" aria-hidden="true"><path d="M20 7h-9M14 17H5M17 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM7 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /></svg>
                      إدارة خدماتي
                    </a>
                    <a routerLink="/mentorship" class="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-black/25 p-3 text-center text-xs font-bold text-white backdrop-blur-xs transition hover:border-white/50 hover:bg-white/15">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white" aria-hidden="true"><path d="M22 10 12 5 2 10l10 5 10-5ZM6 12v5c3 3 9 3 12 0v-5" /></svg>
                      الإرشاد المهني
                    </a>
                  </nav>
                }
              }
            </div>
          </article>

          <aside class="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h2 class="text-sm font-bold text-slate-800">رمز التحقق من العضوية (QR)</h2>
            @if (qr(); as q) {
              <svg
                [attr.viewBox]="'0 0 ' + q.view + ' ' + q.view"
                role="img"
                [attr.aria-label]="'رمز التحقق للعضوية ' + d.membershipNumber"
                shape-rendering="crispEdges"
                class="my-4 h-40 w-40 rounded-xl border border-slate-200 bg-white"
              >
                <rect [attr.width]="q.view" [attr.height]="q.view" fill="#ffffff" />
                <path [attr.d]="q.path" fill="#0f172a" />
              </svg>
            } @else {
              <p class="my-4 text-xs text-slate-500">تعذر إنشاء الرمز.</p>
            }
            <p class="font-mono text-sm font-bold text-slate-900" dir="ltr">{{ d.membershipNumber }}</p>
            <p class="mt-1 text-xs leading-relaxed text-slate-500">
              يستخدمه موظفو الجمعية أو المساعد الذكي للتحقق من عضويتك. لتسجيل حضور فعالية، امسح الرمز المعروض عند بوابتها.
            </p>
          </aside>
        </div>

        <!-- Partner Offers Section (Q9 & FAQ) -->
        @if (canExportCard() && d.referralCode) {
          <section class="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 class="text-lg font-extrabold text-slate-900">دعوة الأصدقاء والمكافآت</h2>
                <p class="mt-1 text-xs text-slate-500">
                  شارك رابط الإحالة الخاص بك واحصل على <strong class="text-[#1E7A4D]">50 نقطة أثر</strong> عند تفعيل كل عضو جديد ينضم عبرك.
                </p>
              </div>
              <div class="flex flex-wrap gap-3 text-xs">
                <div class="rounded-xl bg-slate-50 px-3.5 py-2 text-center">
                  <span class="block text-slate-500">الأعضاء المنضمون</span>
                  <strong class="text-base font-extrabold text-slate-900 tabular-nums">{{ d.referredCount ?? 0 }}</strong>
                </div>
                <div class="rounded-xl bg-emerald-50 px-3.5 py-2 text-center">
                  <span class="block text-emerald-800">نقاط الإحالات</span>
                  <strong class="text-base font-extrabold text-[#1E7A4D] tabular-nums">{{ (d.referralPointsEarned ?? 0) > 0 ? '+' : '' }}{{ d.referralPointsEarned ?? 0 }}</strong>
                </div>
              </div>
            </div>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div class="min-w-0 flex-1">
                <span class="text-xs font-semibold text-slate-500">رمز الإحالة:</span>
                <code class="ms-2 rounded bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#3D3D96] ring-1 ring-slate-200" dir="ltr">
                  {{ d.referralCode }}
                </code>
                <p class="mt-1.5 truncate font-mono text-xs text-slate-600" dir="ltr">{{ referralLink(d.referralCode) }}</p>
              </div>
              <button
                type="button"
                (click)="copyReferralLink(d.referralCode)"
                class="rounded-xl bg-[#23224E] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#3D3D96]"
              >
                <span aria-live="polite">{{ copiedReferral() ? 'تم نسخ الرابط ✓' : 'نسخ رابط الإحالة' }}</span>
              </button>
            </div>
          </section>
        }

        <!-- Partner Offers Section (Q9 & FAQ) -->
        @if (canExportCard() && offers().length > 0) {
          <section class="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-lg font-extrabold text-slate-900">عروض وخصومات الشركاء</h2>
                <p class="text-xs text-slate-500">مزايا حصرية لأعضاء الجمعية من شركاء تجربة العميل.</p>
              </div>
              <span class="rounded-full bg-[#3D3D96]/10 px-3 py-1 text-xs font-bold text-[#3D3D96]">
                {{ offers().length }} عروض نشطة
              </span>
            </div>
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              @for (offer of offers(); track offer.id) {
                <article class="ui-card ui-reveal flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div>
                    <p class="flex items-center gap-2 text-xs font-bold text-[#3D3D96]">
                      <span class="inline-grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--cxa-indigo-soft)] text-sm font-extrabold" aria-hidden="true">{{ (offer.partnerNameAr || '؟').charAt(0) }}</span>
                      {{ offer.partnerNameAr }}
                    </p>
                    <h3 class="mt-1 text-sm font-extrabold text-slate-900">{{ offer.titleAr }}</h3>
                    @if (offer.descriptionAr) {
                      <p class="mt-1 text-xs leading-relaxed text-slate-600">{{ offer.descriptionAr }}</p>
                    }
                  </div>
                  @if (offer.discountCode) {
                    <div class="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                      <code class="rounded bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1E7A4D] ring-1 ring-slate-200" dir="ltr">
                        {{ offer.discountCode }}
                      </code>
                      <button
                        type="button"
                        (click)="copyOfferCode(offer.discountCode)"
                        class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition"
                        [class]="copiedCode() === offer.discountCode ? 'border-[var(--cxa-success)] bg-[var(--cxa-success-soft)] text-[var(--cxa-success-text)]' : 'border-slate-300 bg-white text-[#3D3D96] hover:bg-slate-100'"
                      >
                        @if (copiedCode() !== offer.discountCode) {
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                        }
                        <span aria-live="polite">{{ copiedCode() === offer.discountCode ? 'تم النسخ ✓' : 'نسخ الكود' }}</span>
                      </button>
                    </div>
                  }
                </article>
              }
            </div>
          </section>
        }
      } @else if (loading()) {
        <p class="mt-8 text-sm text-slate-600" role="status">جاري تحميل بيانات العضو...</p>
      } @else {
        <div class="mt-8 flex flex-wrap items-center gap-3">
          <p class="text-sm text-slate-600">تعذر تحميل بيانات العضو.</p>
          <button
            type="button"
            (click)="load()"
            class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            إعادة المحاولة
          </button>
        </div>
      }

      <dialog
        #harvestDialog
        closedby="any"
        aria-labelledby="harvest-dialog-title"
        class="m-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-xs font-bold text-[#3D3D96]">ملخص أثر عضويتك</p>
            <h2 id="harvest-dialog-title" class="mt-1 text-xl font-extrabold text-slate-900">حصادك في الجمعية</h2>
          </div>
        </div>

        @if (dashboard(); as d) {
          <div class="mt-5 rounded-2xl bg-gradient-to-br from-[#23224E] via-[#282863] to-[#3D3D96] p-5 text-white">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs text-white/75">المستوى {{ impactLevel().level }} من 4 · {{ impactLevel().title }}</p>
                <p class="mt-1 text-3xl font-extrabold tabular-nums">{{ d.points }} <span class="text-sm font-semibold text-white/80">نقطة أثر</span></p>
              </div>
              <span class="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{{ d.tierNameAr }}</span>
            </div>
          </div>

          <dl class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">الفعاليات</dt>
              <dd class="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{{ d.eventsAttended ?? 0 }}</dd>
            </div>
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">ورش العمل</dt>
              <dd class="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{{ d.workshopsAttended ?? 0 }}</dd>
            </div>
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">مبادرات التطوع</dt>
              <dd class="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{{ d.volunteerCount ?? 0 }}</dd>
            </div>
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">الشارات المكتسبة</dt>
              <dd class="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">{{ d.badges.length }} / 4</dd>
            </div>
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">تقييمات السهولة</dt>
              <dd class="mt-1 text-2xl font-extrabold text-[#3D3D96] tabular-nums">{{ d.cesResponses ?? 0 }}</dd>
            </div>
            <div class="rounded-xl bg-slate-50 p-3.5 text-center">
              <dt class="text-xs text-slate-500">تاريخ الانضمام</dt>
              <dd class="mt-1 text-sm font-bold text-slate-900 tabular-nums">{{ joined() }}</dd>
            </div>
          </dl>

          <p class="mt-4 text-sm text-slate-600">تنتهي العضوية الحالية في: <strong class="font-bold text-slate-900 tabular-nums">{{ expiry() }}</strong></p>

          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              (click)="harvestDialog.close()"
              class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إغلاق
            </button>
            @if (canRenew()) {
              <button
                type="button"
                (click)="renewFromHarvest()"
                [disabled]="renewing()"
                class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {{ renewing() ? 'جاري التجديد...' : 'تجديد العضوية لسنة إضافية' }}
              </button>
            }
          </div>
        }
      </dialog>

      <dialog
        #cesDialog
        closedby="any"
        aria-labelledby="ces-dialog-title"
        class="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div class="flex items-center justify-between gap-4">
          <h2 id="ces-dialog-title" class="text-xl font-bold text-slate-900">مؤشر جهد العميل (CES)</h2>
          <button
            type="button"
            (click)="cesDialog.close()"
            aria-label="إغلاق نافذة التقييم"
            title="إغلاق"
            class="inline-grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>

        <form (submit)="submitCes($event)" class="mt-5 space-y-5">
          <fieldset [disabled]="cesSubmitting()" class="space-y-5 disabled:opacity-60">
          <fieldset class="space-y-2">
            <legend class="mb-2 text-sm font-semibold text-slate-800">
              ما مدى سهولة استخدام بوابة العضوية اليوم؟
            </legend>
            <div class="grid grid-cols-7 gap-2">
              @for (n of cesScale; track n) {
                <label
                  class="flex cursor-pointer flex-col items-center rounded-xl border py-2.5 text-sm font-bold transition"
                  [class.border-emerald-700]="cesScore() === n"
                  [class.bg-emerald-50]="cesScore() === n"
                  [class.border-slate-200]="cesScore() !== n"
                >
                  <input
                    type="radio"
                    name="cesScore"
                    [value]="n"
                    [checked]="cesScore() === n"
                    (change)="cesScore.set(n)"
                    [attr.aria-label]="cesAriaLabel(n)"
                    class="mb-1 accent-emerald-700"
                  />
                  <span aria-hidden="true">{{ n }}</span>
                </label>
              }
            </div>
            <div class="flex justify-between text-xs font-semibold text-slate-600" aria-hidden="true">
              <span>1 = {{ cesMinLabel }}</span>
              <span>7 = {{ cesMaxLabel }}</span>
            </div>
          </fieldset>

          <div>
            <label for="ces-comment" class="block text-sm font-semibold text-slate-800">ملاحظات إضافية (اختياري)</label>
            <textarea
              id="ces-comment"
              name="comment"
              rows="3"
              maxlength="1000"
              [(ngModel)]="cesComment"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            ></textarea>
            <p class="mt-1 text-xs text-slate-500">لا تكتب أرقام هواتف أو بيانات شخصية في الملاحظات.</p>
          </div>
          </fieldset>

          @if (cesError()) {
            <p role="alert" class="rounded-lg bg-red-50 p-2 text-sm text-red-800">{{ cesError() }}</p>
          }

          <div class="flex justify-end gap-2">
            <button
              type="button"
              (click)="cesDialog.close()"
              class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إلغاء
            </button>
            <button
              type="submit"
              [disabled]="cesSubmitting()"
              class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {{ cesSubmitting() ? 'جاري الإرسال...' : 'إرسال التقييم' }}
            </button>
          </div>
        </form>
      </dialog>
      </section>
    </div>
    }
  `,
})
export class MemberDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);
  private readonly cesDialog = viewChild<ElementRef<HTMLDialogElement>>('cesDialog');
  private readonly harvestDialog = viewChild<ElementRef<HTMLDialogElement>>('harvestDialog');
  private didInitSessionSync = false;
  private loadSeq = 0;
  private graceWarningShownForKey: string | null = null;

  constructor() {
    effect(() => {
      this.auth.sessionVersion();
      if (!this.didInitSessionSync) {
        this.didInitSessionSync = true;
        return;
      }
      untracked(() => {
        this.notice.set(null);
        this.showRenewalCes.set(false);
        this.bankTransferOpen.set(false);
        this.upgradePanelOpen.set(false);
        this.bankRef = '';
        this.bankNote = '';
        this.upgradeLinkedinUrl = '';
        this.cesComment = '';
        this.cesScore.set(7);
        this.cesError.set(null);
        this.copiedCode.set(null);
        if (this.cesDialog()?.nativeElement.open) this.cesDialog()?.nativeElement.close();
        if (this.harvestDialog()?.nativeElement.open) this.harvestDialog()?.nativeElement.close();
        if (this.graceWarningShownForKey !== null) {
          this.warning.clear();
          this.graceWarningShownForKey = null;
        }
        void this.load();
      });
    });
  }

  protected readonly cesScale = [1, 2, 3, 4, 5, 6, 7];
  protected readonly cesMinLabel = CES_MIN_LABEL;
  protected readonly cesMaxLabel = CES_MAX_LABEL;

  protected readonly loading = signal(true);
  protected readonly renewing = signal(false);
  protected readonly dashboard = signal<MemberDashboard | null>(null);
  protected readonly offers = signal<PartnerOffer[]>([]);
  protected readonly copiedCode = signal<string | null>(null);
  protected readonly copiedReferral = signal(false);
  protected readonly upgradePanelOpen = signal(false);
  protected readonly upgrading = signal(false);
  protected upgradeLinkedinUrl = '';
  protected readonly bankTransferOpen = signal(false);
  protected readonly bankSubmitting = signal(false);
  protected bankRef = '';
  protected bankNote = '';
  protected readonly notice = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);
  protected readonly showRenewalCes = signal(false);
  protected readonly cesScore = signal(7);
  protected readonly cesSubmitting = signal(false);
  protected readonly cesError = signal<string | null>(null);
  protected cesComment = '';

  protected readonly cardBgClass = computed(() => {
    switch (this.dashboard()?.tierCode) {
      case 'AMBASSADOR': return 'cxa-v-card--ambassador';
      case 'PRACTITIONER': return 'cxa-v-card--practitioner';
      case 'GOLD_ORG': return 'cxa-v-card--gold-org';
      case 'DIAMOND_ORG': return 'cxa-v-card--diamond-org';
      case 'SUPPORTER': return 'cxa-v-card--supporter';
      case 'STARTUP_ORG': return 'cxa-v-card--startup-org';
      default: return 'cxa-v-card--affiliate';
    }
  });

  protected readonly statusBadge = computed(() => {
    const status = this.dashboard()?.status;
    return (status && MEMBER_STATUS[status as MemberStatus]) || { label: status ?? '-', tone: 'bg-slate-100 text-slate-700' };
  });

  /**
   * Statuses that show the yearly renewal button. POST /api/member/renew also accepts PENDING_PAYMENT:
   * MembershipService.startRenewal() starts the first (JOIN) payment for it, which the "إتمام السداد" banner uses.
   * Any other status gets 409, so no payment button is shown for it.
   */
  protected readonly canRenew = computed(() =>
    ['ACTIVE', 'EXPIRED', 'GRACE_PERIOD'].includes(this.dashboard()?.status ?? ''),
  );

  /** The card is an issued credential, so it is offered only once the membership is in force. */
  protected readonly canExportCard = computed(() =>
    ['ACTIVE', 'GRACE_PERIOD'].includes(this.dashboard()?.status ?? ''),
  );

  protected readonly expiry = computed(() => date(this.dashboard()?.expiresAt));
  protected readonly joined = computed(() => date(this.dashboard()?.joinedAt));
  protected readonly impactLevel = computed(() => resolveImpactLevel(this.dashboard()?.points ?? 0));

  /** Real QR of the canonical membership number (same payload staff and the AI assistant verify). */
  protected readonly qr = computed(() => {
    const number = this.dashboard()?.membershipNumber;
    if (!number) return null;
    try {
      const { size, modules } = encodeQr(number);
      let path = '';
      modules.forEach((row, r) =>
        row.forEach((dark, c) => {
          if (dark) path += `M${c + QR_QUIET} ${r + QR_QUIET}h1v1h-1z`;
        }),
      );
      return { view: size + QR_QUIET * 2, path };
    } catch {
      return null;
    }
  });

  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    await this.load();
    const payment = this.route.snapshot.queryParamMap.get('payment')?.toLowerCase();
    if (payment === 'captured' && this.dashboard()?.status === 'ACTIVE') {
      await this.auth.loadMe();
      this.notice.set({ kind: 'ok', text: 'تم تجديد العضوية بنجاح لسنة إضافية.' });
      this.showRenewalCes.set(true);
    } else if (payment === 'failed') {
      this.notice.set({ kind: 'error', text: 'لم تكتمل عملية السداد. يمكنك المحاولة مرة أخرى.' });
    }
  }

  protected async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    try {
      const dash = await firstValueFrom(this.api.getMemberDashboard());
      if (seq !== this.loadSeq) return;
      this.dashboard.set(dash);
      this.maybeShowGracePeriodWarning(dash);
      try {
        const offerList = await firstValueFrom(this.api.getPartnerOffers());
        if (seq === this.loadSeq) this.offers.set(offerList);
      } catch {
        if (seq === this.loadSeq) this.offers.set([]);
      }
    } catch {
      if (seq === this.loadSeq) this.dashboard.set(null);
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }

  protected async upgradeTo(event: Event, targetTierCode: string): Promise<void> {
    event.preventDefault();
    if (this.upgrading()) return;
    this.upgrading.set(true);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(
        this.api.upgradeMembership({
          targetTierCode,
          linkedinUrl: this.upgradeLinkedinUrl.trim() || undefined,
        }),
      );
      if (res?.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      this.upgradePanelOpen.set(false);
      await this.auth.loadMe();
      await this.load();
      const okText = 'تمت ترقية عضويتك بنجاح!';
      this.notice.set({ kind: 'ok', text: okText });
      this.toast.success('تمت الترقية', okText);
    } catch (err) {
      const errText = this.errorText(err, 'تعذر إتمام الترقية. تأكد من إدخال رابط LinkedIn صحيح.');
      this.notice.set({ kind: 'error', text: errText });
      this.toast.error('تعذر إتمام الترقية', errText);
    } finally {
      this.upgrading.set(false);
    }
  }

  protected async submitBankTransfer(event: Event): Promise<void> {
    event.preventDefault();
    if (this.bankSubmitting() || !this.bankRef.trim()) return;
    this.bankSubmitting.set(true);
    this.notice.set(null);
    try {
      const submittedRef = this.bankRef.trim();
      const created = await firstValueFrom(
        this.api.submitBankTransfer({
          bankTransferReference: submittedRef,
          note: this.bankNote.trim() || undefined,
        }),
      );
      const pendingRef = created?.bankTransferReference || submittedRef;
      this.dashboard.update((d) => (d ? { ...d, pendingBankTransferRef: pendingRef } : d));
      this.bankRef = '';
      this.bankNote = '';
      this.bankTransferOpen.set(false);
      const okText = 'تم إرسال مرجع التحويل البنكي وسيتم التحقق منه وتفعيل العضوية قريباً.';
      this.notice.set({ kind: 'ok', text: okText });
      this.toast.success('تم إرسال المرجع', okText);
      await this.auth.loadMe().catch(() => undefined);
      await this.load();
    } catch (err) {
      const errText = this.errorText(err, 'تعذر إرسال مرجع التحويل البنكي.');
      this.notice.set({ kind: 'error', text: errText });
      this.toast.error('تعذر الإرسال', errText);
    } finally {
      this.bankSubmitting.set(false);
    }
  }

  protected async copyOfferCode(code: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      const msg = 'تعذر نسخ رمز العرض؛ يرجى نسخه يدوياً.';
      this.notice.set({ kind: 'error', text: msg });
      this.toast.error('تعذر النسخ', msg);
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      this.copiedCode.set(code);
      this.toast.success('تم النسخ', `تم نسخ رمز العرض (${code}).`);
      setTimeout(() => {
        if (this.copiedCode() === code) this.copiedCode.set(null);
      }, 2000);
    } catch {
      const msg = 'تعذر نسخ رمز العرض؛ يرجى نسخه يدوياً.';
      this.notice.set({ kind: 'error', text: msg });
      this.toast.error('تعذر النسخ', msg);
    }
  }

  protected referralLink(code: string): string {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    return `${origin}/register?ref=${encodeURIComponent(code)}`;
  }

  protected async copyReferralLink(code: string): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      const msg = 'تعذر نسخ رابط الإحالة؛ يرجى نسخه يدوياً.';
      this.notice.set({ kind: 'error', text: msg });
      this.toast.error('تعذر النسخ', msg);
      return;
    }
    try {
      await navigator.clipboard.writeText(this.referralLink(code));
      this.copiedReferral.set(true);
      this.toast.success('تم النسخ', 'تم نسخ رابط الإحالة بنجاح.');
      setTimeout(() => this.copiedReferral.set(false), 2000);
    } catch {
      const msg = 'تعذر نسخ رابط الإحالة؛ يرجى نسخه يدوياً.';
      this.notice.set({ kind: 'error', text: msg });
      this.toast.error('تعذر النسخ', msg);
    }
  }

  protected badgeInfo(code: string): { label: string; hint: string } {
    return BADGES[code] ?? { label: code, hint: '' };
  }

  protected cesAriaLabel(n: number): string {
    if (n === 1) return `1 (${CES_MIN_LABEL})`;
    if (n === 7) return `7 (${CES_MAX_LABEL})`;
    return String(n);
  }

  protected openCesDialog(): void {
    this.cesError.set(null);
    this.cesDialog()?.nativeElement.showModal();
  }

  private maybeShowGracePeriodWarning(dash: MemberDashboard): void {
    if (dash.status !== 'GRACE_PERIOD') return;
    const key = `${this.auth.me().username ?? ''}:${this.auth.sessionVersion()}`;
    if (this.graceWarningShownForKey === key) return;
    this.graceWarningShownForKey = key;
    this.warning.show({
      title: 'عضويتك في فترة السماح للتجديد',
      message:
        'رحلتك معنا في جمعية تجربة العميل السعودية تُحدث فرقاً حقيقياً! انتهت مدة عضويتك مؤخراً وأنت حالياً ضمن فترة السماح — جدّد الآن قبل إنهاء العضوية للحفاظ على مزاياك ونقاطك وشاراتك، أو استعرض حصادك خلال العام.',
      type: 'warning',
      confirmLabel: 'تجديد العضوية الآن',
      actionLabel: 'عرض حصاد العام',
      cancelLabel: 'لاحقاً',
      showConfirm: true,
      showCancel: true,
      onConfirm: () => {
        void this.renew();
      },
      onAction: () => {
        this.openHarvestDialog();
      },
    });
  }

  protected openHarvestDialog(): void {
    this.harvestDialog()?.nativeElement.showModal();
  }

  protected async renewFromHarvest(): Promise<void> {
    this.harvestDialog()?.nativeElement.close();
    await this.renew();
  }

  protected async renew(): Promise<void> {
    if (this.renewing()) return;
    this.renewing.set(true);
    this.notice.set(null);
    this.showRenewalCes.set(false);
    const joining = this.dashboard()?.status === 'PENDING_PAYMENT';
    try {
      const res = await firstValueFrom(this.api.renewMembership());
      if (res?.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      await this.auth.loadMe();
      await this.load();
      if (joining) {
        // No checkout URL means a zero-fee tier or mock payment; only claim success once the server says ACTIVE.
        const text =
          this.dashboard()?.status === 'ACTIVE'
            ? 'تم السداد وتفعيل عضويتك بنجاح. أهلاً بك في الجمعية!'
            : 'استلمنا طلب السداد، وستُحدَّث حالة عضويتك فور تأكيده.';
        this.notice.set({ kind: 'ok', text });
        this.toast.success('حالة السداد', text);
      } else {
        const text = 'تم تجديد العضوية بنجاح لسنة إضافية.';
        this.notice.set({ kind: 'ok', text });
        this.toast.success('تم التجديد', text);
        this.showRenewalCes.set(true);
      }
    } catch (err) {
      const text = this.errorText(err, joining ? 'تعذر بدء السداد الآن، حاول مرة أخرى.' : 'تعذر تجديد العضوية الآن، حاول مرة أخرى.');
      this.notice.set({ kind: 'error', text });
      this.toast.error(joining ? 'تعذر السداد' : 'تعذر التجديد', text);
    } finally {
      this.renewing.set(false);
    }
  }

  protected async submitCes(event: Event): Promise<void> {
    event.preventDefault();
    if (this.cesSubmitting()) return;
    this.cesSubmitting.set(true);
    this.cesError.set(null);
    const sentComment = this.cesComment;
    try {
      await firstValueFrom(
        this.api.submitMemberCes({
          touchpoint: 'MEMBER_PORTAL',
          score: this.cesScore(),
          comment: sentComment.trim() || undefined,
        }),
      );
      // Inputs are disabled while sending; still only clear the text that was actually submitted.
      if (this.cesComment === sentComment) this.cesComment = '';
      this.cesDialog()?.nativeElement.close();
      await this.load();
      const okText = 'شكراً لتقييمك! أُضيفت +5 نقاط إلى رصيدك.';
      this.notice.set({ kind: 'ok', text: 'شكراً لتقييمك! 🎉 أُضيفت +5 نقاط إلى رصيدك.' });
      this.toast.success('شكراً لتقييمك', okText);
    } catch (err) {
      const errText = this.errorText(err, 'تعذر إرسال التقييم، حاول مرة أخرى.');
      this.cesError.set(errText);
      this.toast.error('تعذر إرسال التقييم', errText);
    } finally {
      this.cesSubmitting.set(false);
    }
  }

  private errorText(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 401) return 'انتهت الجلسة، سجّل الدخول مرة أخرى.';
      if (err.status === 409) return 'لا يمكن تنفيذ هذا الإجراء في حالة عضويتك الحالية. تواصل مع الجمعية للمساعدة.';
      if (err.status === 429) return 'محاولات كثيرة، انتظر قليلاً ثم حاول مرة أخرى.';
    }
    return fallback;
  }
}
