import { Component, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BankTransferPayment } from '../../../core/models/athar.models';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { date, dateTime, MEMBER_STATUS, num, sar } from '../admin-format';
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
    <header class="border-b border-[#f0f2f7] pb-5">
      <p class="text-xs font-bold text-[#3D3D96]">إدارة الأعضاء والطلبات</p>
      <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">سجل العضويات والطلبات</h1>
      <p class="mt-1 text-sm text-[#666666]">ابحث بالاسم أو البريد أو رقم العضوية، وأدِر حالات الأعضاء.</p>
    </header>

    <form class="mt-5 space-y-4 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/80 p-4" role="search" (submit)="onSearch($event)">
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
          class="min-h-12 w-full flex-1 rounded-xl border border-[#dfe3ee] bg-white px-4"
        />
        <button type="submit" class="min-h-12 rounded-xl border border-[#dfe3ee] bg-white px-6 text-sm font-bold text-[#23224E] transition hover:bg-[#f4f6fb] sm:w-auto">بحث</button>
      </div>
      <fieldset>
        <legend class="text-xs font-bold text-[#666666]">الحالة</legend>
        <div class="mt-2 flex flex-wrap gap-2">
          @for (opt of statusOptions; track opt.value) {
            <label class="cursor-pointer">
              <input type="radio" name="status" class="peer sr-only" [value]="opt.value ?? ''" [checked]="status() === opt.value" (change)="setStatus(opt.value)" />
              <span class="inline-block rounded-xl border border-[#dfe3ee] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#23224E] transition hover:border-[#3D3D96]/40 peer-checked:border-[#23224E] peer-checked:bg-[#23224E] peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-[#3D3D96]">
                {{ opt.label }}
              </span>
            </label>
          }
        </div>
      </fieldset>
    </form>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    @if (transfersError()) {
      <div role="alert" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
        <span>تعذر تحميل التحويلات البنكية المعلقة: {{ transfersError() }}</span>
        <button
          type="button"
          (click)="loadBankTransfers()"
          [disabled]="transfersLoading()"
          class="rounded-xl border border-red-300 bg-white px-3.5 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100 disabled:opacity-50"
        >
          {{ transfersLoading() ? 'جارٍ التحديث…' : 'إعادة المحاولة' }}
        </button>
      </div>
    }
    @if (!transfersError() && pendingTransfers().length > 0) {
      <section class="mt-5 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold text-amber-950">التحويلات البنكية المعلقة للتحقق ({{ pendingTransfers().length }})</h2>
            <p class="text-xs text-amber-900">عند تأكيد التحويل تتفعّل العضوية تلقائياً.</p>
          </div>
        </div>
        <div class="mt-3 space-y-2">
          @for (bt of pendingTransfers(); track bt.id) {
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-4 py-3 text-xs">
              <div>
                <p class="font-bold text-[#23224E]">
                  {{ bt.fullNameAr }} · <span class="font-mono" dir="ltr">{{ bt.membershipNumber }}</span> · {{ bt.tierNameAr }}
                </p>
                <p class="mt-0.5 text-slate-600">
                  المرجع: <span class="font-mono font-bold text-slate-900" dir="ltr">{{ bt.bankTransferReference }}</span>
                  · المبلغ: <strong class="tabular-nums">{{ sar(bt.amountHalalas) }} ر.س</strong>
                  @if (bt.bankTransferNote) {
                    · {{ bt.bankTransferNote }}
                  }
                </p>
              </div>
              <div class="flex gap-2">
                <button
                  type="button"
                  (click)="resolveBankTransfer(bt, true)"
                  [disabled]="busy()"
                  class="rounded-xl bg-[#1E7A4D] px-3 py-1.5 font-bold text-white hover:bg-[#23224E] disabled:opacity-50"
                >
                  تأكيد وتفعيل
                </button>
                <button
                  type="button"
                  (click)="resolveBankTransfer(bt, false)"
                  [disabled]="busy()"
                  class="rounded-xl border border-red-200 bg-white px-3 py-1.5 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  رفض
                </button>
              </div>
            </div>
          }
        </div>
      </section>
    }

    <section class="mt-5 overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white" [attr.aria-busy]="loading()">
      <h2 class="visually-hidden">نتائج السجل</h2>
      <!-- Mobile: one card per member instead of a wide table -->
      <ul class="divide-y divide-[#f0f2f7] md:hidden">
        @for (row of rows(); track row.id) {
          <li class="ui-reveal flex items-start justify-between gap-3 p-4">
            <div class="min-w-0">
              <p class="truncate font-bold text-[#23224E]">{{ row.fullNameAr }}</p>
              <p class="mt-0.5 font-mono text-xs text-[#666666]" dir="ltr">{{ row.membershipNumber }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold" [class]="MEMBER_STATUS[row.status].tone">
                  <span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>{{ MEMBER_STATUS[row.status].label }}
                </span>
                <span class="text-[#23224E]">{{ row.tierNameAr }}</span>
                <span class="tabular-nums text-[#3D3D96]">{{ num(row.points) }} نقطة</span>
              </div>
            </div>
            <button
              type="button"
              (click)="openDetails(row)"
              [attr.aria-label]="'إجراءات ' + row.fullNameAr"
              class="inline-grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#e5e7eb] text-[#23224E] hover:bg-[#f4f6fb]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></svg>
            </button>
          </li>
        } @empty {
          <li class="px-4 py-10 text-center text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد نتائج مطابقة.' }}</li>
        }
      </ul>
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full text-sm">
          <thead class="sticky top-0 border-b border-[#e5e7eb] bg-[#f8f9fa] text-xs text-[#666666]">
            <tr>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">العضو</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">رقم العضوية</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">الفئة</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">الحالة</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">النقاط</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">تنتهي في</th>
              <th scope="col" class="px-4 py-3.5 text-start font-bold">إجراءات</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#f0f2f7]">
            @for (row of rows(); track row.id) {
              <tr class="transition hover:bg-[#f8f9fa]/80">
                <td class="px-4 py-3.5">
                  <p class="font-bold text-[#23224E]">{{ row.fullNameAr }}</p>
                  <p class="text-xs text-[#666666]" dir="ltr">{{ row.email }}</p>
                </td>
                <td class="px-4 py-3.5 font-mono text-xs font-semibold text-[#23224E]" dir="ltr">{{ row.membershipNumber }}</td>
                <td class="px-4 py-3.5 font-medium text-[#23224E]">{{ row.tierNameAr }}</td>
                <td class="px-4 py-3.5">
                  <span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap" [class]="MEMBER_STATUS[row.status].tone"><span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>{{ MEMBER_STATUS[row.status].label }}</span>
                </td>
                <td class="px-4 py-3.5 font-semibold tabular-nums text-[#3D3D96]">{{ num(row.points) }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap text-[#666666]">{{ date(row.expiresAt) }}</td>
                <td class="px-4 py-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    (click)="openDetails(row)"
                    class="rounded-xl border border-[#e5e7eb] bg-white px-3.5 py-1.5 text-xs font-bold text-[#23224E] transition hover:bg-[#f4f6fb]"
                  >
                    إجراءات
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="px-4 py-10 text-center text-[#666666]">
                  {{ loading() ? 'جارٍ التحميل…' : 'لا توجد نتائج مطابقة.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <nav aria-label="صفحات السجل" class="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7eb] bg-[#f8f9fa]/60 px-4 py-3 text-sm">
        <p class="font-medium text-[#666666]">{{ num(total()) }} عضو · صفحة {{ num(page() + 1) }} من {{ num(Math.max(totalPages(), 1)) }}</p>
        <div class="flex gap-2">
          <button type="button" (click)="goTo(page() - 1)" [disabled]="page() === 0 || loading()" class="rounded-xl border border-[#e5e7eb] bg-white px-3.5 py-1.5 font-semibold text-[#23224E] transition hover:bg-[#f4f6fb] disabled:opacity-40">السابق</button>
          <button type="button" (click)="goTo(page() + 1)" [disabled]="page() + 1 >= totalPages() || loading()" class="rounded-xl border border-[#e5e7eb] bg-white px-3.5 py-1.5 font-semibold text-[#23224E] transition hover:bg-[#f4f6fb] disabled:opacity-40">التالي</button>
        </div>
      </nav>
    </section>

    <dialog #detailsDialog closedby="any" aria-labelledby="app-details-title" (close)="onDetailsClosed()" class="m-auto w-full max-w-lg rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (inspecting(); as d) {
        <div class="p-6">
          <div class="flex items-start justify-between gap-4 border-b border-[#f0f2f7] pb-4">
            <div>
              <span class="rounded-md px-2.5 py-0.5 text-xs font-bold" [class]="MEMBER_STATUS[d.status].tone">{{ MEMBER_STATUS[d.status].label }}</span>
              <h1 id="app-details-title" class="mt-2 text-lg font-extrabold text-[#23224E]">{{ d.fullNameAr }}</h1>
              <p class="mt-0.5 font-mono text-xs text-[#666666]" dir="ltr">{{ d.membershipNumber }}</p>
            </div>
            <button type="button" (click)="detailsDialog.close()" aria-label="إغلاق" class="rounded-xl px-2.5 py-1 text-[#666666] hover:bg-[#f4f6fb]">✕</button>
          </div>
          <dl class="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[#f0f2f7] bg-[#f8f9fa] p-4 text-sm">
            <div class="col-span-2">
              <dt class="text-xs text-[#666666]">البريد الإلكتروني</dt>
              <dd class="mt-0.5 font-mono text-xs font-semibold text-[#23224E]" dir="ltr">{{ d.email }}</dd>
            </div>
            <div>
              <dt class="text-xs text-[#666666]">الفئة</dt>
              <dd class="mt-0.5 font-bold text-[#23224E]">{{ d.tierNameAr }} <span class="font-mono text-xs font-normal text-[#666666]" dir="ltr">({{ d.tierCode }})</span></dd>
            </div>
            <div>
              <dt class="text-xs text-[#666666]">نوع الحساب</dt>
              <dd class="mt-0.5 font-semibold text-[#23224E]">{{ d.accountType === 'COMPANY' ? 'جهة أو شركة' : 'فرد / ممارس' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-[#666666]">تاريخ التقديم</dt>
              <dd class="mt-0.5 text-xs font-semibold text-[#23224E]">{{ dateTime(d.createdAt) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-[#666666]">تنتهي في</dt>
              <dd class="mt-0.5 text-xs font-semibold text-[#23224E]">{{ date(d.expiresAt) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-[#666666]">النقاط</dt>
              <dd class="mt-0.5 font-semibold tabular-nums text-[#3D3D96]">{{ num(d.points) }}</dd>
            </div>
          </dl>
          <div
            class="mt-4 rounded-2xl border p-4 text-sm"
            [class]="
              d.statusReason && (d.status === 'SUSPENDED' || d.status === 'REJECTED')
                ? 'border-red-200 bg-red-50/70 text-red-950'
                : 'border-[#f0f2f7] bg-[#f8f9fa] text-[#23224E]'
            "
          >
            <p class="text-xs font-bold" [class]="d.statusReason && (d.status === 'SUSPENDED' || d.status === 'REJECTED') ? 'text-red-800' : 'text-[#666666]'">
              السبب / الملاحظة
            </p>
            @if (d.statusReason) {
              <p class="mt-1 whitespace-pre-line leading-relaxed">{{ d.statusReason }}</p>
            } @else {
              <p class="mt-1 text-xs text-[#666666]">لا توجد ملاحظة مسجلة.</p>
            }
          </div>
          <div class="mt-6 flex flex-wrap items-center justify-between gap-2">
            <button type="button" (click)="detailsDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#23224E] hover:bg-[#f4f6fb]">إغلاق</button>
            <div class="flex flex-wrap gap-2">
              @if (d.tierCode === 'AMBASSADOR' && d.welcomePostStatus === 'SCHEDULED') {
                <button type="button" (click)="publishWelcomePost(d)" [disabled]="busy()" class="rounded-xl border border-[#3D3D96]/30 bg-[#3D3D96]/8 px-4 py-2 text-sm font-bold text-[#3D3D96] hover:bg-[#3D3D96]/15 disabled:opacity-50">نشر الترحيب عبر Buffer</button>
              }
              @if (d.status === 'PENDING_REVIEW') {
                <button type="button" (click)="decideFromDetails(d, 'reject')" class="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50">رفض</button>
                <button type="button" (click)="decideFromDetails(d, 'approve')" class="rounded-xl bg-[#3D3D96] px-4 py-2 text-sm font-bold text-white hover:bg-[#32327D]">قبول الطلب</button>
              } @else if (d.status === 'SUSPENDED') {
                <button type="button" (click)="decideFromDetails(d, 'reinstate')" class="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">إعادة التفعيل</button>
              } @else if (d.status !== 'REJECTED') {
                <button type="button" (click)="decideFromDetails(d, 'suspend')" class="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50">إيقاف العضوية</button>
              }
            </div>
          </div>
        </div>
      }
    </dialog>

    <dialog #confirmDialog closedby="any" aria-labelledby="app-confirm-title" (close)="onDialogClosed()" class="m-auto w-full max-w-md rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (pending(); as p) {
        <div class="p-6">
          <h1 id="app-confirm-title" class="text-lg font-extrabold text-[#23224E]">{{ copy[p.action].title }}</h1>
          <p class="mt-2 text-sm text-[#23224E]">
            <span class="font-bold">{{ p.row.fullNameAr }}</span>
            <span class="font-mono text-xs text-[#666666]" dir="ltr"> ({{ p.row.membershipNumber }})</span>
          </p>
          <p class="mt-2 text-sm text-[#666666]">{{ copy[p.action].body }}</p>
          <div class="mt-4">
            <label for="app-action-reason" class="block text-xs font-bold text-[#23224E]">السبب أو الملاحظة (اختياري)</label>
            <textarea
              id="app-action-reason"
              rows="3"
              maxlength="500"
              [value]="reason()"
              (input)="reason.set($any($event.target).value)"
              placeholder="اكتب سبباً أو ملاحظة مختصرة لهذا الإجراء…"
              class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] bg-[#f8f9fa] px-3 py-2 text-sm text-[#23224E] focus:border-[#3D3D96] focus:bg-white focus:outline-none"
            ></textarea>
          </div>
          @if (dialogError()) {
            <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{{ dialogError() }}</p>
          }
          <div class="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" autofocus (click)="confirmDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#23224E] hover:bg-[#f4f6fb]">إلغاء</button>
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
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly detailsDialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailsDialog');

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
  protected readonly pendingTransfers = signal<BankTransferPayment[]>([]);
  protected readonly q = signal('');
  protected readonly status = signal<MemberStatus | null>(null);
  protected readonly page = signal(0);
  protected readonly total = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly loading = signal(false);
  protected readonly transfersLoading = signal(false);
  protected readonly transfersError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly pending = signal<{ row: ApplicationRow; action: Action } | null>(null);
  protected readonly inspecting = signal<ApplicationRow | null>(null);
  protected readonly reason = signal('');

  protected readonly copy = ACTION_COPY;
  protected readonly MEMBER_STATUS = MEMBER_STATUS;
  protected readonly Math = Math;
  protected readonly num = num;
  protected readonly date = date;
  protected readonly dateTime = dateTime;
  protected readonly sar = sar;

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private requestSeq = 0;

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const status = qp.get('status') as MemberStatus | null;
    if (status && status in MEMBER_STATUS) this.status.set(status);
    this.q.set(qp.get('q') ?? '');
    void this.load();
    void this.loadBankTransfers();
  }

  protected resolveBankTransfer(bt: BankTransferPayment, confirm: boolean): void {
    if (this.busy()) return;
    this.warning.confirm(
      confirm
        ? `تأكيد التحويل البنكي للعضو ${bt.fullNameAr} وتفعيل عضويته؟`
        : `رفض التحويل البنكي للعضو ${bt.fullNameAr}؟`,
      () => void this.executeResolveBankTransfer(bt, confirm),
      undefined,
      confirm ? 'تأكيد التحويل البنكي' : 'رفض التحويل البنكي',
      confirm ? 'info' : 'danger',
      confirm ? 'تأكيد التحويل' : 'رفض التحويل',
      'إلغاء',
    );
  }

  private async executeResolveBankTransfer(bt: BankTransferPayment, confirm: boolean): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      if (confirm) {
        await this.api.confirmBankTransfer(bt.id);
        const msg = `تم تأكيد التحويل البنكي وتفعيل عضوية ${bt.fullNameAr}`;
        this.notice.set(msg);
        this.toast.success('تم تأكيد التحويل', msg);
      } else {
        await this.api.rejectBankTransfer(bt.id);
        const msg = `تم رفض التحويل البنكي لـ ${bt.fullNameAr}`;
        this.notice.set(msg);
        this.toast.info('تم رفض التحويل', msg);
      }
      await Promise.all([this.load(), this.loadBankTransfers()]);
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذر معالجة التحويل', msg);
    } finally {
      this.busy.set(false);
    }
  }

  protected async publishWelcomePost(row: ApplicationRow): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await this.api.publishWelcomePost(row.id);
      const updated = res.member;
      this.rows.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
      if (this.inspecting()?.id === updated.id) this.inspecting.set(updated);
      const modeNote = res.mocked ? ' (وضع تجريبي)' : '';
      const imgNote = res.hasCardImage ? ' مع بطاقة الترحيب المحفوظة' : ' (نص فقط — لم يحفظ العضو بطاقة بعد)';
      const msg = `تمت جدولة/نشر ترحيب السفير لـ ${row.fullNameAr} عبر Buffer${modeNote}${imgNote}.`;
      this.notice.set(msg);
      this.toast.success('تم إرسال الترحيب', msg);
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذر التوثيق', msg);
    } finally {
      this.busy.set(false);
    }
  }

  protected async loadBankTransfers(): Promise<void> {
    if (this.transfersLoading()) return;
    this.transfersLoading.set(true);
    this.transfersError.set(null);
    try {
      const list = await this.api.bankTransfers();
      this.pendingTransfers.set(list.filter((t) => t.status === 'INITIATED'));
    } catch (e) {
      this.transfersError.set(errorMessage(e));
    } finally {
      this.transfersLoading.set(false);
    }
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

  protected openDetails(row: ApplicationRow): void {
    this.inspecting.set(row);
    this.detailsDialog().nativeElement.showModal();
  }

  protected onDetailsClosed(): void {
    this.inspecting.set(null);
  }

  protected decideFromDetails(row: ApplicationRow, action: Action): void {
    this.detailsDialog().nativeElement.close();
    this.ask(row, action);
  }

  protected ask(row: ApplicationRow, action: Action): void {
    this.dialogError.set(null);
    this.reason.set('');
    this.pending.set({ row, action });
    this.dialog().nativeElement.showModal();
  }

  protected onDialogClosed(): void {
    this.pending.set(null);
    this.dialogError.set(null);
    this.reason.set('');
  }

  protected async run(): Promise<void> {
    const p = this.pending();
    if (!p) return;
    this.busy.set(true);
    this.error.set(null);
    this.dialogError.set(null);
    try {
      const updated = await this.api.applicationAction(p.row.id, p.action, this.reason());
      // Show the new state at once (dropping the row if it no longer matches the status filter),
      // then reload: load() bumps requestSeq, so an older search can no longer overwrite this result.
      const filter = this.status();
      this.rows.update((rows) =>
        filter && updated.status !== filter
          ? rows.filter((r) => r.id !== updated.id)
          : rows.map((r) => (r.id === updated.id ? updated : r)),
      );
      const msg = `${ACTION_COPY[p.action].done}: ${updated.fullNameAr}`;
      this.notice.set(msg);
      this.toast.success(ACTION_COPY[p.action].title, msg);
      if (this.pending() === p) this.dialog().nativeElement.close();
      void this.load();
    } catch (e) {
      // Keep the confirmation open and explain why, unless staff already closed it.
      const msg = errorMessage(e);
      if (this.pending() === p) this.dialogError.set(msg);
      else this.error.set(msg);
      this.toast.error('تعذر تنفيذ الإجراء', msg);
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
