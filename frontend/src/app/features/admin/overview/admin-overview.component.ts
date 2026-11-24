import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { date, dateTime, DEPARTMENT, num, priorityBadge, sar } from '../admin-format';
import { AdminKpis, TicketRow } from '../admin.models';

/** /admin — executive KPIs, membership mix, unresolved AI tickets. */
@Component({
  selector: 'athar-admin-overview',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">نظرة عامة على العمليات</h1>
        <p class="mt-1 text-sm text-slate-600">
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
        class="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" [class.animate-spin]="loading()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ loading() ? 'جارٍ التحديث…' : 'تحديث المؤشرات' }}
      </button>
    </header>

    @if (error()) {
      <p role="alert" class="mt-6 rounded-xl bg-red-50 p-4 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ error() }}</p>
    }

    @if (kpis(); as k) {
      <section aria-label="المؤشرات الرئيسية" class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article class="rounded-2xl bg-emerald-800 p-5 text-white shadow-sm">
          <h2 class="text-xs font-semibold text-emerald-100">الأعضاء النشطون</h2>
          <p class="mt-2 text-4xl font-extrabold tabular-nums">{{ num(k.activeMembers) }}</p>
          <p class="mt-1 text-xs text-emerald-100">{{ num(k.expiredMembers) }} منتهية · {{ num(k.suspendedMembers) }} موقوفة</p>
        </article>
        <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-xs font-semibold text-slate-500">الإيراد السنوي للعضويات النشطة</h2>
          <p class="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">{{ sar(k.annualRevenueHalalas) }}</p>
          <p class="mt-1 text-xs text-slate-500">مجموع رسوم فئات الأعضاء النشطين</p>
        </article>
        <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-xs font-semibold text-slate-500">مؤشر جهد العميل CES (30 يوماً)</h2>
          <p class="mt-2 text-3xl font-extrabold tabular-nums" [class]="cesTone()">
            {{ k.ces30dAverage !== null ? k.ces30dAverage.toFixed(1) : '—' }}<span class="text-base font-semibold text-slate-400"> / 7</span>
          </p>
          <p class="mt-1 text-xs text-slate-500">{{ num(k.ces30dResponses) }} استجابة</p>
        </article>
        <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_REVIEW' }" class="group rounded-2xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm transition hover:border-indigo-300">
          <h2 class="text-xs font-semibold text-indigo-800">طلبات بانتظار المراجعة</h2>
          <p class="mt-2 text-3xl font-extrabold text-indigo-900 tabular-nums">{{ num(k.pendingReview) }}</p>
          <p class="mt-1 text-xs font-semibold text-indigo-800 group-hover:underline">مراجعة الطلبات ←</p>
        </a>
        <a routerLink="/admin/applications" [queryParams]="{ status: 'PENDING_PAYMENT' }" class="group rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm transition hover:border-amber-300">
          <h2 class="text-xs font-semibold text-amber-800">طلبات بانتظار السداد</h2>
          <p class="mt-2 text-3xl font-extrabold text-amber-900 tabular-nums">{{ num(k.pendingApplications) }}</p>
          <p class="mt-1 text-xs font-semibold text-amber-800 group-hover:underline">مراجعة الطلبات ←</p>
        </a>
        <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 class="text-xs font-semibold text-slate-500">حضور آخر 30 يوماً</h2>
          <p class="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">{{ num(k.attendance30d) }}</p>
          <p class="mt-1 text-xs text-slate-500">تسجيل حضور في الفعاليات والتطوع</p>
        </article>
        <a routerLink="/admin/activities" class="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300">
          <h2 class="text-xs font-semibold text-slate-500">فعاليات قادمة</h2>
          <p class="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">{{ num(k.upcomingActivities) }}</p>
          <p class="mt-1 text-xs font-semibold text-emerald-700 group-hover:underline">إدارة الفعاليات ←</p>
        </a>
        <a routerLink="/admin/tickets" class="group rounded-2xl border border-red-200 bg-red-50 p-5 shadow-sm transition hover:border-red-300 sm:col-span-2">
          <h2 class="text-xs font-semibold text-red-800">تذاكر المساعد الذكي المفتوحة</h2>
          <div class="mt-2 flex items-baseline gap-4">
            <p class="text-3xl font-extrabold text-red-800 tabular-nums">{{ num(k.openTickets) }}</p>
            @if (k.highPriorityTickets > 0) {
              <p class="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">{{ num(k.highPriorityTickets) }} بأولوية عالية</p>
            }
          </div>
          <p class="mt-1 text-xs font-semibold text-red-800 group-hover:underline">فرز التذاكر ←</p>
        </a>
      </section>

      <div class="mt-6 grid gap-6 xl:grid-cols-2">
        <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 class="text-lg font-bold text-slate-900">الأعضاء النشطون حسب الفئة</h2>
          <ul class="mt-5 space-y-4">
            @for (t of k.activeByTier; track t.tierCode) {
              <li>
                <div class="flex items-baseline justify-between text-sm">
                  <span class="font-semibold text-slate-800">{{ t.tierNameAr }}</span>
                  <span class="tabular-nums text-slate-600">{{ num(t.members) }}</span>
                </div>
                <div class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div class="h-full rounded-full bg-emerald-600" [style.width.%]="share(t.members, tierMax())"></div>
                </div>
              </li>
            } @empty {
              <li class="text-sm text-slate-500">لا يوجد أعضاء نشطون بعد.</li>
            }
          </ul>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 class="text-lg font-bold text-slate-900">التذاكر غير المحلولة حسب القسم</h2>
          <ul class="mt-5 space-y-4">
            @for (d of k.unresolvedByDepartment; track d.department) {
              <li>
                <a [routerLink]="'/admin/tickets'" [queryParams]="{ department: d.department }" class="block rounded-lg hover:bg-slate-50">
                  <div class="flex items-baseline justify-between text-sm">
                    <span class="font-semibold text-slate-800">{{ DEPARTMENT[d.department] }}</span>
                    <span class="tabular-nums text-slate-600">{{ num(d.tickets) }}</span>
                  </div>
                  <div class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <div class="h-full rounded-full bg-amber-500" [style.width.%]="share(d.tickets, deptMax())"></div>
                  </div>
                </a>
              </li>
            } @empty {
              <li class="text-sm text-slate-500">لا توجد تذاكر معلّقة. ممتاز!</li>
            }
          </ul>
        </section>
      </div>

    } @else if (loading()) {
      <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
        @for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) {
          <div class="h-32 animate-pulse rounded-2xl bg-slate-200/70"></div>
        }
      </div>
    }

    <section class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-lg font-bold text-slate-900">أحدث التذاكر المفتوحة</h2>
        <a routerLink="/admin/tickets" class="text-sm font-semibold text-emerald-700 hover:underline">عرض الكل</a>
      </div>
      <ul class="mt-4 divide-y divide-slate-100">
        @for (t of recentTickets(); track t.id) {
          <li class="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span class="rounded-md px-2 py-0.5 text-xs font-bold" [class]="priorityBadge(t.priority).tone">{{ priorityBadge(t.priority).label }}</span>
            <span class="min-w-0 flex-1 truncate font-medium text-slate-800">{{ t.summaryAr ?? t.questionRedacted }}</span>
            <span class="text-xs text-slate-500">{{ date(t.createdAt) }}</span>
          </li>
        } @empty {
          <li class="py-3 text-sm text-slate-500">{{ ticketsFailed() ? 'تعذر تحميل التذاكر.' : ticketsLoaded() ? 'لا توجد تذاكر مفتوحة.' : 'جارٍ تحميل التذاكر…' }}</li>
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
    if (avg == null) return 'text-slate-900';
    return avg >= 5.5 ? 'text-emerald-700' : avg >= 4 ? 'text-amber-600' : 'text-red-700';
  });

  protected readonly sar = sar;
  protected readonly num = num;
  protected readonly date = date;
  protected readonly dateTime = dateTime;
  protected readonly DEPARTMENT = DEPARTMENT;
  protected readonly priorityBadge = priorityBadge;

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
}
