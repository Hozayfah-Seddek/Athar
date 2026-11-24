import { Component, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { date, MEMBER_STATUS, num } from '../admin-format';
import { ApplicationRow, MemberStatus } from '../admin.models';

type Action = 'approve' | 'reject' | 'suspend' | 'reinstate';

const ACTION_COPY: Record<Action, { title: string; body: string; confirm: string; tone: string; done: string }> = {
  approve: {
    title: 'قبول طلب العضوية',
    body: 'سيُطلب من المتقدم سداد الرسوم لتفعيل العضوية.',
    confirm: 'قبول الطلب',
    tone: 'bg-emerald-700 hover:bg-emerald-800',
    done: 'تم قبول الطلب',
  },
  reject: {
    title: 'رفض طلب العضوية',
    body: 'لن يتمكن المتقدم من تسجيل الدخول. هذا الإجراء نهائي.',
    confirm: 'رفض الطلب',
    tone: 'bg-red-700 hover:bg-red-800',
    done: 'تم رفض الطلب',
  },
  suspend: {
    title: 'إيقاف العضوية',
    body: 'لن يتمكن العضو من تسجيل الدخول أو تسجيل الحضور حتى تُعاد العضوية.',
    confirm: 'إيقاف العضوية',
    tone: 'bg-red-700 hover:bg-red-800',
    done: 'تم إيقاف العضوية',
  },
  reinstate: {
    title: 'إعادة تفعيل العضوية',
    body: 'ستعود العضوية لحالتها السابقة: نشطة إذا لم ينتهِ تاريخها، أو منتهية، أو بانتظار السداد إذا لم تُدفع بعد.',
    confirm: 'إعادة التفعيل',
    tone: 'bg-emerald-700 hover:bg-emerald-800',
    done: 'تمت إعادة العضوية',
  },
};

/** /admin/applications — searchable member registry with suspend / reinstate. */
@Component({
  selector: 'athar-admin-applications',
  standalone: true,
  template: `
    <header>
      <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">سجل العضويات والطلبات</h1>
      <p class="mt-1 text-sm text-slate-600">ابحث بالاسم أو البريد أو رقم العضوية، وأدِر حالات الأعضاء.</p>
    </header>

    <form class="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" role="search" (submit)="onSearch($event)">
      <div class="flex flex-col gap-3 sm:flex-row">
        <label for="app-search" class="visually-hidden">بحث في السجل</label>
        <input
          id="app-search"
          name="q"
          type="search"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          placeholder="مثال: ATH-00001001 أو سارة"
          [value]="q()"
          (input)="onQueryInput($any($event.target).value)"
          class="w-full flex-1 rounded-xl border border-slate-300 bg-white px-4"
        />
        <button type="submit" class="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800">بحث</button>
      </div>
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500">الحالة</legend>
        <div class="mt-2 flex flex-wrap gap-2">
          @for (opt of statusOptions; track opt.value) {
            <label class="cursor-pointer">
              <input type="radio" name="status" class="peer visually-hidden" [value]="opt.value ?? ''" [checked]="status() === opt.value" (change)="setStatus(opt.value)" />
              <span class="inline-block rounded-full border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 peer-checked:border-emerald-700 peer-checked:bg-emerald-700 peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-emerald-700">
                {{ opt.label }}
              </span>
            </label>
          }
        </div>
      </fieldset>
    </form>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ error() }}</p>
    }

    <section class="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm" [attr.aria-busy]="loading()">
      <h2 class="visually-hidden">نتائج السجل</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th scope="col" class="px-4 py-3 text-start font-semibold">العضو</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">رقم العضوية</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">الفئة</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">الحالة</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">النقاط</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">تنتهي في</th>
              <th scope="col" class="px-4 py-3 text-start font-semibold">إجراءات</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            @for (row of rows(); track row.id) {
              <tr class="hover:bg-slate-50/60">
                <td class="px-4 py-3">
                  <p class="font-semibold text-slate-900">{{ row.fullNameAr }}</p>
                  <p class="text-xs text-slate-500" dir="ltr">{{ row.email }}</p>
                </td>
                <td class="px-4 py-3 font-mono text-xs" dir="ltr">{{ row.membershipNumber }}</td>
                <td class="px-4 py-3">{{ row.tierNameAr }}</td>
                <td class="px-4 py-3">
                  <span class="rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap" [class]="MEMBER_STATUS[row.status].tone">{{ MEMBER_STATUS[row.status].label }}</span>
                </td>
                <td class="px-4 py-3 tabular-nums">{{ num(row.points) }}</td>
                <td class="px-4 py-3 whitespace-nowrap text-slate-600">{{ date(row.expiresAt) }}</td>
                <td class="px-4 py-3">
                  <div class="flex flex-wrap gap-2">
                    @if (row.status === 'PENDING_REVIEW') {
                      <button type="button" (click)="ask(row, 'approve')" class="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">قبول</button>
                      <button type="button" (click)="ask(row, 'reject')" class="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50">رفض</button>
                    } @else if (row.status === 'REJECTED') {
                      <span class="text-xs text-slate-400">—</span>
                    } @else if (row.status === 'SUSPENDED') {
                      <button type="button" (click)="ask(row, 'reinstate')" class="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100">إعادة التفعيل</button>
                    } @else {
                      <button type="button" (click)="ask(row, 'suspend')" class="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50">إيقاف</button>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="px-4 py-10 text-center text-slate-500">
                  {{ loading() ? 'جارٍ التحميل…' : 'لا توجد نتائج مطابقة.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <nav aria-label="صفحات السجل" class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm">
        <p class="text-slate-600">{{ num(total()) }} عضو · صفحة {{ num(page() + 1) }} من {{ num(Math.max(totalPages(), 1)) }}</p>
        <div class="flex gap-2">
          <button type="button" (click)="goTo(page() - 1)" [disabled]="page() === 0 || loading()" class="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40">السابق</button>
          <button type="button" (click)="goTo(page() + 1)" [disabled]="page() + 1 >= totalPages() || loading()" class="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40">التالي</button>
        </div>
      </nav>
    </section>

    <dialog #confirmDialog closedby="any" (close)="onDialogClosed()" class="m-auto w-full max-w-md rounded-2xl p-0 shadow-xl">
      @if (pending(); as p) {
        <div class="p-6">
          <h2 class="text-lg font-bold text-slate-900">{{ copy[p.action].title }}</h2>
          <p class="mt-2 text-sm text-slate-700">
            <span class="font-semibold">{{ p.row.fullNameAr }}</span>
            <span class="font-mono text-xs" dir="ltr"> ({{ p.row.membershipNumber }})</span>
          </p>
          <p class="mt-2 text-sm text-slate-600">{{ copy[p.action].body }}</p>
          @if (dialogError()) {
            <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ dialogError() }}</p>
          }
          <div class="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" (click)="confirmDialog.close()" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">إلغاء</button>
            <button type="button" (click)="run()" [disabled]="busy()" class="rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-60" [class]="copy[p.action].tone">
              {{ busy() ? 'جارٍ التنفيذ…' : copy[p.action].confirm }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class AdminApplicationsComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly statusOptions: { value: MemberStatus | null; label: string }[] = [
    { value: null, label: 'الكل' },
    { value: 'PENDING_REVIEW', label: MEMBER_STATUS.PENDING_REVIEW.label },
    { value: 'PENDING_PAYMENT', label: MEMBER_STATUS.PENDING_PAYMENT.label },
    { value: 'ACTIVE', label: MEMBER_STATUS.ACTIVE.label },
    { value: 'GRACE_PERIOD', label: MEMBER_STATUS.GRACE_PERIOD.label },
    { value: 'EXPIRED', label: MEMBER_STATUS.EXPIRED.label },
    { value: 'SUSPENDED', label: MEMBER_STATUS.SUSPENDED.label },
    { value: 'REJECTED', label: MEMBER_STATUS.REJECTED.label },
  ];

  protected readonly rows = signal<ApplicationRow[]>([]);
  protected readonly q = signal('');
  protected readonly status = signal<MemberStatus | null>(null);
  protected readonly page = signal(0);
  protected readonly total = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly pending = signal<{ row: ApplicationRow; action: Action } | null>(null);

  protected readonly copy = ACTION_COPY;
  protected readonly MEMBER_STATUS = MEMBER_STATUS;
  protected readonly Math = Math;
  protected readonly num = num;
  protected readonly date = date;

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private requestSeq = 0;

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const status = qp.get('status') as MemberStatus | null;
    if (status && status in MEMBER_STATUS) this.status.set(status);
    this.q.set(qp.get('q') ?? '');
    void this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  protected onQueryInput(value: string): void {
    this.q.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.reset(), 350);
  }

  protected onSearch(event: Event): void {
    event.preventDefault();
    clearTimeout(this.searchTimer);
    this.reset();
  }

  protected setStatus(value: MemberStatus | null): void {
    this.status.set(value);
    this.reset();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    void this.load();
  }

  protected ask(row: ApplicationRow, action: Action): void {
    this.dialogError.set(null);
    this.pending.set({ row, action });
    this.dialog().nativeElement.showModal();
  }

  protected onDialogClosed(): void {
    this.pending.set(null);
    this.dialogError.set(null);
  }

  protected async run(): Promise<void> {
    const p = this.pending();
    if (!p) return;
    this.busy.set(true);
    this.error.set(null);
    this.dialogError.set(null);
    try {
      const updated = await this.api.applicationAction(p.row.id, p.action);
      // Show the new state at once (dropping the row if it no longer matches the status filter),
      // then reload: load() bumps requestSeq, so an older search can no longer overwrite this result.
      const filter = this.status();
      this.rows.update((rows) =>
        filter && updated.status !== filter
          ? rows.filter((r) => r.id !== updated.id)
          : rows.map((r) => (r.id === updated.id ? updated : r)),
      );
      this.notice.set(`${ACTION_COPY[p.action].done}: ${updated.fullNameAr}`);
      if (this.pending() === p) this.dialog().nativeElement.close();
      void this.load();
    } catch (e) {
      // Keep the confirmation open and explain why, unless staff already closed it.
      if (this.pending() === p) this.dialogError.set(errorMessage(e));
      else this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  private reset(): void {
    this.page.set(0);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { status: this.status(), q: this.q().trim() || null },
      replaceUrl: true,
    });
    void this.load();
  }

  private async load(): Promise<void> {
    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.api.applications({ page: this.page(), size: 20, status: this.status(), q: this.q() });
      if (seq !== this.requestSeq) return; // a newer search already started
      if (res.content.length === 0 && this.page() > 0 && res.page.totalPages > 0) {
        // The last row of this page went away (e.g. after a status change): show the last real page.
        this.page.set(res.page.totalPages - 1);
        void this.load();
        return;
      }
      this.rows.set(res.content);
      this.total.set(res.page.totalElements);
      this.totalPages.set(res.page.totalPages);
    } catch (e) {
      if (seq === this.requestSeq) this.error.set(errorMessage(e));
    } finally {
      if (seq === this.requestSeq) this.loading.set(false);
    }
  }
}
