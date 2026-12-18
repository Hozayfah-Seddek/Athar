import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { date, dateTime, DEPARTMENT, num, priorityBadge, sar, TICKET_STATUS, touchpointLabel } from '../admin-format';
import { AdminKpis, TicketRow } from '../admin.models';

interface DonutSegment {
  label: string;
  count: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

const DONUT_RADIUS = 52;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
const TIER_COLORS = ['#3D3D96', '#23224E', '#1E7A4D', '#9A6A1E', '#63616E', '#8F2E2E'];

function buildDonutSegments(items: { label: string; count: number; color: string }[]): DonutSegment[] {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return [];
  let offset = 0;
  return items
    .filter((item) => item.count > 0)
    .map((item) => {
      const length = (item.count / total) * DONUT_CIRCUMFERENCE;
      const seg: DonutSegment = {
        ...item,
        dashArray: `${length} ${DONUT_CIRCUMFERENCE - length}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
}

/** /admin — executive KPIs grouped logically with live SVG diagrams & unresolved AI tickets. */
@Component({
  selector: 'athar-admin-overview',
  standalone: true,
  imports: [RouterLink, CountUpDirective],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#3D3D96]">لوحة المؤشرات التنفيذية</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">نظرة عامة على العمليات</h1>
        <p class="mt-1 text-sm text-[#666666]">
          @if (kpis(); as k) {
            آخر تحديث: {{ dateTime(k.computedAt) }}
          } @else {
            مؤشرات الأداء التنفيذية للجمعية
          }
        </p>
      </div>
      <button
        type="button"
        (click)="load(true)"
        [disabled]="loading()"
        class="inline-flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-2.5 text-sm font-bold text-[#23224E] transition hover:border-[#3D3D96]/40 hover:bg-white disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4 text-[#3D3D96]" [class.animate-spin]="loading()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ loading() ? 'جارٍ التحديث…' : 'تحديث المؤشرات' }}
      </button>
    </header>

    @if (error()) {
      <p role="alert" class="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    @if (kpis(); as k) {
      <!-- Group 1: Core Membership & Revenue Health (3 per row) -->
      <section aria-label="صحة العضويات والإيراد" class="mt-6">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-[#23224E]">صحة العضويات والإيراد</h2>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <article class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#23224E] via-[#282863] to-[#3D3D96] p-5 text-white shadow-sm">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3"><span class="ui-icon-chip" style="background:rgb(255 255 255 / .12);color:#fff" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-8 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg></span><h3 class="text-sm font-semibold text-white/80">الأعضاء النشطون</h3></div>
              <span class="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">نشط</span>
            </div>
            <p class="mt-3 text-4xl font-extrabold tabular-nums"><span [atharCountUp]="k.activeMembers"></span></p>
            <p class="mt-2 text-xs text-white/70">{{ num(k.expiredMembers) }} منتهية · {{ num(k.suspendedMembers) }} موقوفة</p>
          </article>

          <article class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg></span><h3 class="text-sm font-semibold text-[#666666]">الإيراد السنوي للعضويات النشطة</h3></div>
            <p class="mt-3 flex items-center gap-1.5 text-3xl font-extrabold text-[#23224E] tabular-nums">
              <span dir="ltr">{{ sar(k.annualRevenueHalalas) }}</span>
              <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="h-5 w-auto" />
            </p>
            <p class="mt-2 text-xs text-[#666666]">مجموع رسوم فئات الأعضاء النشطين</p>
          </article>

          <article class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4M3.3 19A10 10 0 1 1 20.7 19" /></svg></span><h3 class="text-sm font-semibold text-[#666666]">مؤشر جهد العميل CES (30 يوماً)</h3></div>
              <span class="text-xs font-semibold text-[#666666]">{{ num(k.ces30dResponses) }} استجابة</span>
            </div>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p class="whitespace-nowrap text-3xl font-extrabold tabular-nums" [class]="cesTone()">
                {{ k.ces30dAverage !== null ? k.ces30dAverage.toFixed(1) : '—' }}<span class="text-base font-semibold text-[#666666]"> / 7</span>
                @if (k.ces30dAverage !== null) {
                  <span class="ms-2 align-middle text-sm font-bold">{{ k.ces30dAverage >= 5.5 ? 'سهلة' : k.ces30dAverage >= 4 ? 'مقبولة' : 'صعبة' }}</span>
                }
              </p>
              <!-- Compact Semicircular CES Gauge -->
              <svg viewBox="0 0 100 58" class="h-12 w-24 shrink-0" aria-hidden="true">
                <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#e5e7eb" stroke-width="10" stroke-linecap="round" />
                @if (k.ces30dAverage !== null) {
                  <path
                    d="M 10 50 A 40 40 0 0 1 90 50"
                    fill="none"
                    [attr.stroke]="cesStroke()"
                    stroke-width="10"
                    stroke-linecap="round"
                    [attr.stroke-dasharray]="cesGaugeDash()"
                  />
                }
              </svg>
            </div>
          </article>
        </div>
      </section>

      <!-- Group 2: Action Queue (4 per row) -->
      <section aria-label="إجراءات تتطلب متابعة" class="mt-10">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-[#23224E]">إجراءات تتطلب متابعة</h2>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_REVIEW' }" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1" /></svg></span><h3 class="text-sm font-bold text-[#23224E]">طلبات بانتظار المراجعة</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="k.pendingReview"></span></p>
            <p class="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#3D3D96]">مراجعة الطلبات <svg class="ui-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></p>
          </a>

          <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_PAYMENT' }" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" style="background:var(--cxa-warning-soft);color:var(--cxa-warning-text)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7h20v10H2zM2 11h20" /></svg></span><h3 class="text-sm font-bold text-[#23224E]">طلبات بانتظار السداد</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="k.pendingApplications"></span></p>
            <p class="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#3D3D96]">متابعة السداد <svg class="ui-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></p>
          </a>

          <a routerLink="/admin/tickets" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5" style="border-inline-start:4px solid var(--cxa-error)">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" style="background:var(--cxa-error-soft);color:var(--cxa-error)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.9 4.9l4.3 4.3M14.8 14.8l4.3 4.3M14.8 9.2l4.3-4.3M4.9 19.1l4.3-4.3" /></svg></span><h3 class="text-sm font-bold text-[#23224E]">تذاكر الدعم غير المحلولة</h3></div>
            <div class="mt-3 flex flex-wrap items-baseline gap-2.5">
              <p class="text-3xl font-extrabold text-red-700 tabular-nums"><span [atharCountUp]="unresolvedTicketsTotal()"></span></p>
              @if (k.highPriorityTickets > 0) {
                <span class="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">{{ num(k.highPriorityTickets) }} عاجلة</span>
              }
            </div>
            <p class="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--cxa-error-text)]">فتح صندوق الدعم <svg class="ui-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></p>
          </a>

          <a routerLink="/admin/applications" [queryParams]="{ status: 'GRACE_PERIOD' }" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg></span><h3 class="text-sm font-bold text-[#23224E]">تنبيه مبكر للتجديد</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="(k.gracePeriodMembers ?? 0) + (k.expiringSoonMembers ?? 0)"></span></p>
            <p class="mt-2 text-sm text-[#666666]">{{ num(k.gracePeriodMembers ?? 0) }} فترة سماح · {{ num(k.expiringSoonMembers ?? 0) }} خلال 30 يوماً</p>
          </a>
        </div>
      </section>

      <!-- Group 3: Engagement & Activities (3 per row) -->
      <section aria-label="التفاعل والفعاليات" class="mt-10">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold text-[#23224E]">التفاعل والفعاليات</h2>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <article class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" style="background:var(--cxa-success-soft);color:var(--cxa-success)" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg></span><h3 class="text-sm font-semibold text-[#666666]">حضور آخر 30 يوماً</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="k.attendance30d"></span></p>
            <p class="mt-2 text-xs text-[#666666]">تسجيل حضور في الفعاليات والتطوع</p>
          </article>

          <a routerLink="/admin/activities" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" /></svg></span><h3 class="text-sm font-semibold text-[#666666]">فعاليات قادمة</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="k.upcomingActivities"></span></p>
            <p class="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#3D3D96]">إدارة الفعاليات <svg class="ui-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></p>
          </a>

          <a routerLink="/admin/applications" [queryParams]="{ status: 'ACTIVE' }" class="ui-card ui-reveal group rounded-2xl border border-[#e5e7eb] bg-white p-5">
            <div class="flex items-center gap-3"><span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2zM8 8h6M8 12h4" /></svg></span><h3 class="text-sm font-semibold text-[#666666]">جوازات فارغة (بلا نقاط)</h3></div>
            <p class="mt-3 text-3xl font-extrabold text-[#23224E] tabular-nums"><span [atharCountUp]="k.zeroPointsActiveMembers ?? 0"></span></p>
            <p class="mt-2 text-xs text-[#666666]">أعضاء نشطون بدون مشاركة مسجّلة</p>
          </a>
        </div>
      </section>

      <!-- Visual Analytics Diagrams -->
      <div class="mt-7 grid gap-6 xl:grid-cols-2">
        <!-- Diagram 1: Membership Status Lifecycle Donut -->
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-extrabold text-[#23224E]">توزيع حالات العضويات</h2>
            <span class="text-xs text-[#666666]">الحالات المعروضة (دون المرفوضة)</span>
          </div>
          <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div class="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 140 140" class="h-full w-full -rotate-90" role="img" aria-label="رسم دائري لتوزيع حالات العضويات">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#f0f2f7" stroke-width="16" />
                @for (seg of statusDonutSegments(); track seg.label) {
                  <circle
                    cx="70"
                    cy="70"
                    r="52"
                    fill="none"
                    [attr.stroke]="seg.color"
                    stroke-width="16"
                    [attr.stroke-dasharray]="seg.dashArray"
                    [attr.stroke-dashoffset]="seg.dashOffset"
                  />
                }
              </svg>
              <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-2xl font-extrabold tabular-nums text-[#23224E]">{{ num(totalTrackedMembers()) }}</span>
                <span class="text-[11px] font-semibold text-[#666666]">ضمن المعروض</span>
              </div>
            </div>
            <ul class="w-full flex-1 space-y-2.5 text-sm">
              @for (item of statusBreakdown(); track item.label) {
                <li class="flex items-center justify-between gap-2">
                  <span class="flex items-center gap-2 text-[#414651]">
                    <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.background-color]="item.color" aria-hidden="true"></span>
                    <span>{{ item.label }}</span>
                  </span>
                  <span class="font-bold tabular-nums text-[#23224E]">{{ num(item.count) }}</span>
                </li>
              }
            </ul>
          </div>
        </section>

        <!-- Diagram 2: Active Members by Tier Donut + Bars -->
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-extrabold text-[#23224E]">الأعضاء النشطون حسب الفئة</h2>
            <span class="text-xs text-[#666666]">{{ num(k.activeMembers) }} نشط</span>
          </div>
          @if (k.activeByTier.length > 0) {
            <div class="mt-5 flex flex-col items-center gap-6 sm:flex-row">
              <div class="relative h-36 w-36 shrink-0">
                <svg viewBox="0 0 140 140" class="h-full w-full -rotate-90" role="img" aria-label="رسم دائري لتوزيع الأعضاء النشطين حسب الفئة">
                  <circle cx="70" cy="70" r="52" fill="none" stroke="#f0f2f7" stroke-width="16" />
                  @for (seg of tierDonutSegments(); track seg.label) {
                    <circle
                      cx="70"
                      cy="70"
                      r="52"
                      fill="none"
                      [attr.stroke]="seg.color"
                      stroke-width="16"
                      [attr.stroke-dasharray]="seg.dashArray"
                      [attr.stroke-dashoffset]="seg.dashOffset"
                    />
                  }
                </svg>
                <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span class="text-2xl font-extrabold tabular-nums text-[#23224E]">{{ num(k.activeByTier.length) }}</span>
                  <span class="text-[11px] font-semibold text-[#666666]">فئات</span>
                </div>
              </div>
              <ul class="w-full flex-1 space-y-3">
                @for (t of k.activeByTier; track t.tierCode; let i = $index) {
                  <li>
                    <div class="flex items-baseline justify-between text-sm">
                      <span class="flex items-center gap-2 font-semibold text-[#23224E]">
                        <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.background-color]="tierColor(i)" aria-hidden="true"></span>
                        <span>{{ t.tierNameAr }}</span>
                      </span>
                      <span class="font-bold tabular-nums text-[#3D3D96]">{{ num(t.members) }}</span>
                    </div>
                    <div class="mt-1 h-2 overflow-hidden rounded-full bg-[#f0f2f7]" aria-hidden="true">
                      <div class="h-full rounded-full" [style.background-color]="tierColor(i)" [style.width.%]="share(t.members, tierMax())"></div>
                    </div>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <p class="mt-6 text-sm text-[#666666]">لا يوجد أعضاء نشطون بعد.</p>
          }
        </section>

        <!-- Diagram 3: Unresolved Tickets by Department -->
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <h2 class="text-base font-extrabold text-[#23224E]">التذاكر غير المحلولة حسب القسم</h2>
          <ul class="mt-5 space-y-4">
            @for (d of k.unresolvedByDepartment; track d.department) {
              <li>
                <a [routerLink]="'/admin/tickets'" [queryParams]="{ department: d.department }" class="-m-1.5 block rounded-xl p-1.5 transition hover:bg-[#f8f9fa]">
                  <div class="flex items-baseline justify-between text-sm">
                    <span class="font-semibold text-[#23224E]">{{ DEPARTMENT[d.department] }}</span>
                    <span class="font-bold tabular-nums text-[#23224E]">{{ num(d.tickets) }}</span>
                  </div>
                  <div class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#f0f2f7]" aria-hidden="true">
                    <div class="h-full rounded-full bg-[#1E7A4D]" [style.width.%]="share(d.tickets, deptMax())"></div>
                  </div>
                </a>
              </li>
            } @empty {
              <li class="text-sm text-[#666666]">لا توجد تذاكر معلّقة. ممتاز!</li>
            }
          </ul>
        </section>

        <!-- Diagram 4: CES by Touchpoint -->
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-extrabold text-[#23224E]">سهولة التجربة (CES) حسب المحطة</h2>
            <span class="text-xs text-[#666666]">دون ٤ من ٧ = تعثر</span>
          </div>
          <ul class="mt-5 space-y-3.5">
            @for (tp of k.cesByTouchpoint ?? []; track tp.touchpoint) {
              <li class="ui-card ui-reveal rounded-xl border border-[#f0f2f7] bg-[#f8f9fa]/60 p-3.5">
                <div class="flex items-baseline justify-between gap-2 text-sm">
                  <span class="font-bold text-[#23224E]">{{ touchpointLabel(tp.touchpoint) }}</span>
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-extrabold tabular-nums text-[#23224E]">{{ tp.averageScore.toFixed(1) }} / 7</span>
                    <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" [class]="touchpointStatus(tp.averageScore).tone">
                      {{ touchpointStatus(tp.averageScore).label }}
                    </span>
                  </div>
                </div>
                <div class="mt-2 h-2 overflow-hidden rounded-full bg-[#e5e7eb]" aria-hidden="true">
                  <div
                    class="h-full rounded-full"
                    [class]="touchpointStatus(tp.averageScore).bar"
                    [style.width.%]="touchpointPercent(tp.averageScore)"
                  ></div>
                </div>
              </li>
            } @empty {
              <li class="text-sm text-[#666666]">لا توجد تقييمات سهولة مسجّلة خلال آخر 30 يوماً.</li>
            }
          </ul>
        </section>
      </div>
    } @else if (loading()) {
      <div class="mt-6 grid gap-4 sm:grid-cols-3" aria-hidden="true">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <div class="h-32 ui-skeleton rounded-2xl bg-[#f0f2f7]"></div>
        }
      </div>
    }

    @if (criticalTickets().length > 0) {
      <section class="mt-6 rounded-2xl border border-red-200 bg-red-50/40 p-6">
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-2.5">
            <span class="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true"></span>
            <h2 class="text-base font-extrabold text-red-900">تذاكر عاجلة تتطلب تدخلاً فورياً</h2>
            <span class="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">{{ num(kpis()?.highPriorityTickets ?? criticalTickets().length) }}</span>
          </div>
          <a routerLink="/admin/tickets" [queryParams]="{ priority: 'HIGH' }" class="text-sm font-bold text-red-800 hover:underline">عرض العاجلة <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></a>
        </div>
        <ul class="mt-4 divide-y divide-red-100">
          @for (t of criticalTickets(); track t.id) {
            <li class="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span class="rounded-md px-2 py-0.5 text-xs font-bold" [class]="priorityBadge(t.priority).tone">{{ priorityBadge(t.priority).label }}</span>
              <span class="rounded-md px-2 py-0.5 text-xs font-semibold" [class]="TICKET_STATUS[t.status].tone">{{ TICKET_STATUS[t.status].label }}</span>
              <a routerLink="/admin/tickets" class="min-w-0 flex-1 truncate font-semibold text-[#23224E] hover:text-red-800">
                {{ t.summaryAr ?? t.questionRedacted }}
              </a>
              <span class="text-xs text-[#666666]">{{ date(t.createdAt) }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class AdminOverviewComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  protected readonly kpis = signal<AdminKpis | null>(null);
  protected readonly criticalTickets = signal<TicketRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private loadSeq = 0;

  protected readonly unresolvedTicketsTotal = computed(() => this.kpis()?.openTickets ?? 0);

  protected readonly tierMax = computed(() => Math.max(1, ...(this.kpis()?.activeByTier ?? []).map((t) => t.members)));
  protected readonly deptMax = computed(() =>
    Math.max(1, ...(this.kpis()?.unresolvedByDepartment ?? []).map((d) => d.tickets)),
  );
  protected readonly cesTone = computed(() => {
    const avg = this.kpis()?.ces30dAverage;
    if (avg == null) return 'text-[#23224E]';
    return avg >= 5.5 ? 'text-[#1E7A4D]' : avg >= 4 ? 'text-amber-600' : 'text-red-700';
  });
  protected readonly cesStroke = computed(() => {
    const avg = this.kpis()?.ces30dAverage;
    if (avg == null) return '#cbd5e1';
    return avg >= 5.5 ? '#1E7A4D' : avg >= 4 ? '#d97706' : '#dc2626';
  });
  protected readonly cesGaugeDash = computed(() => {
    const avg = this.kpis()?.ces30dAverage ?? 0;
    const arcLen = Math.PI * 40;
    const filled = Math.min(arcLen, Math.max(0, (avg / 7) * arcLen));
    return `${filled} ${arcLen}`;
  });

  protected readonly statusBreakdown = computed(() => {
    const k = this.kpis();
    if (!k) return [];
    return [
      { label: 'نشط', count: k.activeMembers, color: '#1E7A4D' },
      { label: 'فترة سماح', count: k.gracePeriodMembers ?? 0, color: '#0284c7' },
      { label: 'بانتظار المراجعة', count: k.pendingReview, color: '#3D3D96' },
      { label: 'بانتظار السداد', count: k.pendingApplications, color: '#d97706' },
      { label: 'منتهية أو موقوفة', count: k.expiredMembers + k.suspendedMembers, color: '#dc2626' },
    ];
  });
  protected readonly totalTrackedMembers = computed(() =>
    this.statusBreakdown().reduce((sum, item) => sum + item.count, 0),
  );
  protected readonly statusDonutSegments = computed(() => buildDonutSegments(this.statusBreakdown()));
  protected readonly tierDonutSegments = computed(() =>
    buildDonutSegments(
      (this.kpis()?.activeByTier ?? []).map((t, i) => ({
        label: t.tierNameAr,
        count: t.members,
        color: this.tierColor(i),
      })),
    ),
  );

  protected readonly sar = sar;
  protected readonly num = num;
  protected readonly date = date;
  protected readonly dateTime = dateTime;
  protected readonly DEPARTMENT = DEPARTMENT;
  protected readonly TICKET_STATUS = TICKET_STATUS;
  protected readonly priorityBadge = priorityBadge;
  protected readonly touchpointLabel = touchpointLabel;

  ngOnInit(): void {
    void this.load(false);
  }

  protected async load(fresh: boolean): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    // Independent requests: a failing ticket list must not hide KPIs that loaded fine (and vice versa).
    const [kpis, tickets] = await Promise.allSettled([
      this.api.kpis(fresh),
      this.api.tickets({ status: null, department: null, priority: 'HIGH' }),
    ]);
    if (seq !== this.loadSeq) return; // a newer refresh already started
    if (kpis.status === 'fulfilled') this.kpis.set(kpis.value);
    if (tickets.status === 'fulfilled') {
      this.criticalTickets.set(tickets.value.filter((t) => t.status !== 'CLOSED').slice(0, 5));
    }
    const failed = [kpis, tickets].find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) this.error.set(errorMessage(failed.reason));
    this.loading.set(false);
  }

  protected tierColor(index: number): string {
    return TIER_COLORS[index % TIER_COLORS.length];
  }

  protected share(value: number, max: number): number {
    return Math.round((value / max) * 100);
  }

  protected touchpointPercent(score: number): number {
    return Math.min(100, Math.max(0, Math.round((score / 7) * 100)));
  }

  protected touchpointStatus(score: number): { label: string; tone: string; bar: string } {
    if (score < 4) {
      return { label: 'محطة تعثر', tone: 'bg-red-100 text-red-800', bar: 'bg-red-600' };
    }
    if (score < 5.5) {
      return { label: 'تحتاج تحسين', tone: 'bg-amber-100 text-amber-900', bar: 'bg-amber-500' };
    }
    return { label: 'تجربة سلسة', tone: 'bg-emerald-100 text-emerald-900', bar: 'bg-[#1E7A4D]' };
  }
}
