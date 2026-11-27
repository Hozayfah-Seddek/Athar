import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { date, dateTime, DEPARTMENT, num, priorityBadge, sar, TICKET_STATUS, touchpointLabel } from '../admin-format';
import { AdminKpis, TicketRow } from '../admin.models';

/** /admin — executive KPIs, membership mix, unresolved AI tickets. */
@Component({
  selector: 'athar-admin-overview',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#323A89]">لوحة المؤشرات التنفيذية</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#0b0e1d] sm:text-3xl">نظرة عامة على العمليات</h1>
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
        class="inline-flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-2.5 text-sm font-bold text-[#0b0e1d] transition hover:border-[#323A89]/40 hover:bg-white disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4 text-[#323A89]" [class.animate-spin]="loading()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ loading() ? 'جارٍ التحديث…' : 'تحديث المؤشرات' }}
      </button>
    </header>

    @if (error()) {
      <p role="alert" class="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    @if (kpis(); as k) {
      <section aria-label="المؤشرات الرئيسية" class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#012f18] via-[#072226] to-[#0b0e1d] p-5 text-white shadow-sm">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-semibold text-white/75">الأعضاء النشطون</h2>
            <span class="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">نشط</span>
          </div>
          <p class="mt-3 text-4xl font-extrabold tabular-nums">{{ num(k.activeMembers) }}</p>
          <p class="mt-2 text-xs text-white/70">{{ num(k.expiredMembers) }} منتهية · {{ num(k.suspendedMembers) }} موقوفة</p>
        </article>

        <article class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5 transition hover:border-[#323A89]/30 hover:bg-white">
          <h2 class="text-xs font-semibold text-[#666666]">الإيراد السنوي للعضويات النشطة</h2>
          <p class="mt-3 flex items-center gap-1.5 text-3xl font-extrabold text-[#0b0e1d] tabular-nums">
            <span dir="ltr">{{ sar(k.annualRevenueHalalas) }}</span>
            <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="h-5 w-auto" />
          </p>
          <p class="mt-2 text-xs text-[#666666]">مجموع رسوم فئات الأعضاء النشطين</p>
        </article>

        <article class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5 transition hover:border-[#323A89]/30 hover:bg-white">
          <h2 class="text-xs font-semibold text-[#666666]">مؤشر جهد العميل CES (30 يوماً)</h2>
          <p class="mt-3 text-3xl font-extrabold tabular-nums" [class]="cesTone()">
            {{ k.ces30dAverage !== null ? k.ces30dAverage.toFixed(1) : '—' }}<span class="text-base font-semibold text-[#666666]"> / 7</span>
          </p>
          <p class="mt-2 text-xs text-[#666666]">{{ num(k.ces30dResponses) }} استجابة</p>
        </article>

        <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_REVIEW' }" class="group rounded-2xl border border-[#323A89]/25 bg-[#323A89]/6 p-5 transition hover:border-[#323A89]/50 hover:bg-[#323A89]/10">
          <h2 class="text-xs font-bold text-[#323A89]">طلبات بانتظار المراجعة</h2>
          <p class="mt-3 text-3xl font-extrabold text-[#0b0e1d] tabular-nums">{{ num(k.pendingReview) }}</p>
          <p class="mt-2 text-xs font-bold text-[#323A89] group-hover:underline">مراجعة الطلبات ←</p>
        </a>

        <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_PAYMENT' }" class="group rounded-2xl border border-amber-200 bg-amber-50/80 p-5 transition hover:border-amber-300 hover:bg-amber-50">
          <h2 class="text-xs font-bold text-amber-800">طلبات بانتظار السداد</h2>
          <p class="mt-3 text-3xl font-extrabold text-amber-950 tabular-nums">{{ num(k.pendingApplications) }}</p>
          <p class="mt-2 text-xs font-bold text-amber-800 group-hover:underline">متابعة السداد ←</p>
        </a>

        <article class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5 transition hover:border-[#323A89]/30 hover:bg-white">
          <h2 class="text-xs font-semibold text-[#666666]">حضور آخر 30 يوماً</h2>
          <p class="mt-3 text-3xl font-extrabold text-[#0b0e1d] tabular-nums">{{ num(k.attendance30d) }}</p>
          <p class="mt-2 text-xs text-[#666666]">تسجيل حضور في الفعاليات والتطوع</p>
        </article>

        <a routerLink="/admin/activities" class="group rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5 transition hover:border-[#323A89]/40 hover:bg-white">
          <h2 class="text-xs font-semibold text-[#666666]">فعاليات قادمة</h2>
          <p class="mt-3 text-3xl font-extrabold text-[#0b0e1d] tabular-nums">{{ num(k.upcomingActivities) }}</p>
          <p class="mt-2 text-xs font-bold text-[#323A89] group-hover:underline">إدارة الفعاليات ←</p>
        </a>

        <a routerLink="/admin/tickets" class="group rounded-2xl border border-red-200 bg-gradient-to-l from-red-50 to-white p-5 transition hover:border-red-300 sm:col-span-2 xl:col-span-1">
          <h2 class="text-xs font-bold text-red-800">تذاكر الدعم المفتوحة</h2>
          <div class="mt-3 flex flex-wrap items-baseline gap-2.5">
            <p class="text-3xl font-extrabold text-red-700 tabular-nums">{{ num(k.openTickets) }}</p>
            @if (k.highPriorityTickets > 0) {
              <span class="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">{{ num(k.highPriorityTickets) }} عاجلة</span>
            }
          </div>
          <p class="mt-2 text-xs font-bold text-red-800 group-hover:underline">فتح صندوق التذاكر ←</p>
        </a>

        <a routerLink="/admin/applications" [queryParams]="{ status: 'GRACE_PERIOD' }" class="group rounded-2xl border border-sky-200 bg-sky-50/70 p-5 transition hover:border-sky-300 hover:bg-sky-50">
          <h2 class="text-xs font-bold text-sky-900">تنبيه مبكر للتجديد</h2>
          <p class="mt-3 text-3xl font-extrabold text-sky-950 tabular-nums">{{ num((k.gracePeriodMembers ?? 0) + (k.expiringSoonMembers ?? 0)) }}</p>
          <p class="mt-2 text-xs text-sky-900">{{ num(k.gracePeriodMembers ?? 0) }} فترة سماح · {{ num(k.expiringSoonMembers ?? 0) }} تنتهي خلال ٣٠ يوماً</p>
        </a>

        <a routerLink="/admin/applications" [queryParams]="{ status: 'ACTIVE' }" class="group rounded-2xl border border-slate-200 bg-[#f8f9fa]/70 p-5 transition hover:border-[#323A89]/40 hover:bg-white">
          <h2 class="text-xs font-semibold text-[#666666]">جوازات فارغة (بلا نقاط)</h2>
          <p class="mt-3 text-3xl font-extrabold text-[#0b0e1d] tabular-nums">{{ num(k.zeroPointsActiveMembers ?? 0) }}</p>
          <p class="mt-2 text-xs text-[#666666]">أعضاء نشطون بدون مشاركة مسجّلة</p>
        </a>
      </section>

      <div class="mt-6 grid gap-6 xl:grid-cols-2">
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <h2 class="text-base font-extrabold text-[#0b0e1d]">الأعضاء النشطون حسب الفئة</h2>
          <ul class="mt-5 space-y-4">
            @for (t of k.activeByTier; track t.tierCode) {
              <li>
                <div class="flex items-baseline justify-between text-sm">
                  <span class="font-semibold text-[#0b0e1d]">{{ t.tierNameAr }}</span>
                  <span class="font-bold tabular-nums text-[#323A89]">{{ num(t.members) }}</span>
                </div>
                <div class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#f0f2f7]" aria-hidden="true">
                  <div class="h-full rounded-full bg-gradient-to-l from-[#2e3bff] to-[#323A89]" [style.width.%]="share(t.members, tierMax())"></div>
                </div>
              </li>
            } @empty {
              <li class="text-sm text-[#666666]">لا يوجد أعضاء نشطون بعد.</li>
            }
          </ul>
        </section>

        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6">
          <h2 class="text-base font-extrabold text-[#0b0e1d]">التذاكر غير المحلولة حسب القسم</h2>
          <ul class="mt-5 space-y-4">
            @for (d of k.unresolvedByDepartment; track d.department) {
              <li>
                <a [routerLink]="'/admin/tickets'" [queryParams]="{ department: d.department }" class="block rounded-xl p-1.5 -m-1.5 transition hover:bg-[#f8f9fa]">
                  <div class="flex items-baseline justify-between text-sm">
                    <span class="font-semibold text-[#0b0e1d]">{{ DEPARTMENT[d.department] }}</span>
                    <span class="font-bold tabular-nums text-[#0b0e1d]">{{ num(d.tickets) }}</span>
                  </div>
                  <div class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#f0f2f7]" aria-hidden="true">
                    <div class="h-full rounded-full bg-[#012f18]" [style.width.%]="share(d.tickets, deptMax())"></div>
                  </div>
                </a>
              </li>
            } @empty {
              <li class="text-sm text-[#666666]">لا توجد تذاكر معلّقة. ممتاز!</li>
            }
          </ul>
        </section>
        <section class="rounded-2xl border border-[#e5e7eb] bg-white p-6 xl:col-span-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-extrabold text-[#0b0e1d]">متوسط سهولة التجربة (CES) حسب المحطة (٣٠ يوماً)</h2>
            <span class="text-xs text-[#666666]">المحطات دون ٤ من ٧ تُميَّز كمحطة تعثر</span>
          </div>
          <ul class="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            @for (tp of k.cesByTouchpoint ?? []; track tp.touchpoint) {
              <li class="rounded-xl border border-[#f0f2f7] bg-[#f8f9fa]/60 p-4">
                <div class="flex items-baseline justify-between gap-2 text-sm">
                  <span class="font-bold text-[#0b0e1d]">{{ touchpointLabel(tp.touchpoint) }}</span>
                  <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" [class]="touchpointStatus(tp.averageScore).tone">
                    {{ touchpointStatus(tp.averageScore).label }}
                  </span>
                </div>
                <div class="mt-2 flex items-baseline justify-between text-xs text-[#666666]">
                  <span class="text-lg font-extrabold tabular-nums text-[#0b0e1d]">
                    {{ tp.averageScore.toFixed(1) }} <span class="text-xs font-normal text-[#666666]">/ 7</span>
                  </span>
                  <span>{{ num(tp.responses) }} استجابة</span>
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
              <li class="text-sm text-[#666666]">لا توجد تقييمات سهولة مسجّلة خلال آخر ٣٠ يوماً.</li>
            }
          </ul>
        </section>
      </div>

    } @else if (loading()) {
      <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
        @for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) {
          <div class="h-32 animate-pulse rounded-2xl bg-[#f0f2f7]"></div>
        }
      </div>
    }

    <section class="mt-6 rounded-2xl border border-[#e5e7eb] bg-white p-6">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-base font-extrabold text-[#0b0e1d]">أحدث التذاكر المفتوحة</h2>
        <a routerLink="/admin/tickets" class="text-sm font-bold text-[#323A89] hover:underline">عرض الكل ←</a>
      </div>
      <ul class="mt-4 divide-y divide-[#f0f2f7]">
        @for (t of recentTickets(); track t.id) {
          <li class="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span class="rounded-md px-2 py-0.5 text-xs font-bold" [class]="priorityBadge(t.priority).tone">{{ priorityBadge(t.priority).label }}</span>
            <span class="rounded-md px-2 py-0.5 text-xs font-semibold" [class]="TICKET_STATUS[t.status].tone">{{ TICKET_STATUS[t.status].label }}</span>
            <a routerLink="/admin/tickets" class="min-w-0 flex-1 truncate font-semibold text-[#0b0e1d] hover:text-[#323A89]">
              {{ t.summaryAr ?? t.questionRedacted }}
            </a>
            <span class="text-xs text-[#666666]">{{ date(t.createdAt) }}</span>
          </li>
        } @empty {
          <li class="py-3 text-sm text-[#666666]">{{ ticketsFailed() ? 'تعذر تحميل التذاكر.' : ticketsLoaded() ? 'لا توجد تذاكر مفتوحة.' : 'جارٍ تحميل التذاكر…' }}</li>
        }
      </ul>
    </section>
  `,
})
export class AdminOverviewComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  protected readonly kpis = signal<AdminKpis | null>(null);
  protected readonly recentTickets = signal<TicketRow[]>([]);
  protected readonly ticketsFailed = signal(false);
  /** False until the first ticket request answers, so "no tickets" is never shown before we know. */
  protected readonly ticketsLoaded = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private loadSeq = 0;

  protected readonly tierMax = computed(() => Math.max(1, ...(this.kpis()?.activeByTier ?? []).map((t) => t.members)));
  protected readonly deptMax = computed(() =>
    Math.max(1, ...(this.kpis()?.unresolvedByDepartment ?? []).map((d) => d.tickets)),
  );
  protected readonly cesTone = computed(() => {
    const avg = this.kpis()?.ces30dAverage;
    if (avg == null) return 'text-[#0b0e1d]';
    return avg >= 5.5 ? 'text-[#012f18]' : avg >= 4 ? 'text-amber-600' : 'text-red-700';
  });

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
      this.api.tickets({ status: 'OPEN', department: null }),
    ]);
    if (seq !== this.loadSeq) return; // a newer refresh already started
    if (kpis.status === 'fulfilled') this.kpis.set(kpis.value);
    if (tickets.status === 'fulfilled') this.recentTickets.set(tickets.value.slice(0, 5));
    this.ticketsFailed.set(tickets.status === 'rejected');
    if (tickets.status === 'fulfilled') this.ticketsLoaded.set(true);
    const failed = [kpis, tickets].find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) this.error.set(errorMessage(failed.reason));
    this.loading.set(false);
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
    return { label: 'تجربة سلسة', tone: 'bg-emerald-100 text-emerald-900', bar: 'bg-[#012f18]' };
  }
}
