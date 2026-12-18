import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MemberServiceItem, ServiceApprovalStatus, ServiceDeliveryMode } from '../../../core/models/athar.models';
import { ToastService } from '../../../core/services/toast.service';
import { enableDialogLightDismiss } from '../../../shared/utils/dialog-light-dismiss';
import { AdminApiService } from '../admin-api.service';

const DELIVERY_LABELS: Record<ServiceDeliveryMode, string> = {
  REMOTE: 'عن بُعد',
  IN_PERSON: 'حضوري',
  HYBRID: 'هجين',
};

const APPROVAL_LABELS: Record<ServiceApprovalStatus, string> = {
  PENDING: 'بانتظار الاعتماد',
  APPROVED: 'معتمدة',
  REJECTED: 'مرفوضة',
};

const APPROVAL_CLASSES: Record<ServiceApprovalStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-200',
  APPROVED: 'bg-emerald-50 text-[#1E7A4D] ring-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
};

@Component({
  selector: 'athar-admin-services',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-2xl font-extrabold text-[#23224E]">مراجعة خدمات المنشآت</h1>
          <p class="mt-1 text-sm text-[#666666]">
            اعتماد أو رفض الخدمات المقدمة من المنشآت الأعضاء قبل ظهورها في بوابة الأعضاء.
          </p>
        </div>
        <button
          type="button"
          (click)="load()"
          [disabled]="loading()"
          class="rounded-xl border border-[#dfe3ee] bg-white px-4 py-2 text-xs font-bold text-[#23224E] transition hover:bg-[#f4f6fb] disabled:opacity-50"
        >
          تحديث القائمة
        </button>
      </div>

      <div class="flex flex-wrap gap-2" role="group" aria-label="تصفية حسب حالة الاعتماد">
        @for (tab of tabs; track tab.label) {
          <button
            type="button"
            (click)="selectFilter(tab.value)"
            class="rounded-full border px-4 py-1.5 text-xs font-bold transition"
            [class]="
              filter() === tab.value
                ? 'border-[#23224E] bg-[#23224E] text-white'
                : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'
            "
          >
            {{ tab.label }}
            @if (tab.value === 'PENDING' && pendingCount() > 0) {
              <span class="ms-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-[#23224E]">
                {{ pendingCount() }}
              </span>
            }
          </button>
        }
      </div>

      @if (error()) {
        <div role="alert" class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
          {{ error() }}
        </div>
      }

      @if (loading()) {
        <p role="status" class="text-sm text-[#666666]">جارٍ تحميل الخدمات…</p>
      } @else {
        <ul class="space-y-4">
          @for (item of items(); track item.id) {
            <li class="rounded-2xl border border-[#e5e7eb] bg-[#FAF8F5]/50 p-5">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0 flex-1 space-y-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1"
                      [class]="approvalClass(item.approvalStatus)"
                    >
                      {{ approvalLabel(item.approvalStatus) }}
                    </span>
                    <span
                      class="rounded-full px-2.5 py-0.5 text-xs font-bold"
                      [class]="item.serviceType === 'VOLUNTEER' ? 'bg-emerald-50 text-[#1E7A4D]' : 'bg-amber-50 text-[#9A6A1E]'"
                    >
                      {{ item.serviceType === 'VOLUNTEER' ? 'تطوعية' : 'مدفوعة' }}
                    </span>
                    <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {{ deliveryLabel(item.deliveryMode) }}
                    </span>
                    @if (item.category) {
                      <span class="rounded-full bg-[#3D3D96]/10 px-2.5 py-0.5 text-xs font-bold text-[#3D3D96]">
                        {{ item.category }}
                      </span>
                    }
                    @if (!item.active) {
                      <span class="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        موقوفة من المنشأة
                      </span>
                    }
                  </div>

                  <h2 class="text-base font-extrabold text-[#23224E]">
                    {{ item.title }}
                    <span class="ms-2 text-xs font-bold text-[#666666]">({{ priceLabel(item) }})</span>
                  </h2>

                  @if (item.description) {
                    <p class="text-sm leading-relaxed text-[#555555]">{{ item.description }}</p>
                  }

                  <p class="text-xs text-[#666666]">
                    المنشأة:
                    <strong class="text-[#23224E]">{{ item.providerOrganizationName || item.providerNameAr }}</strong>
                    <span class="mx-1.5">·</span>
                    الممثل: {{ item.providerNameAr }}
                    <span class="mx-1.5">·</span>
                    الفئة: {{ item.providerTierNameAr }}
                  </p>

                  @if (item.approvalStatus === 'REJECTED' && item.rejectionReason) {
                    <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      <strong>سبب الرفض:</strong> {{ item.rejectionReason }}
                    </p>
                  }
                </div>

                <div class="flex shrink-0 flex-wrap items-center gap-2">
                  @if (item.approvalStatus !== 'APPROVED') {
                    <button
                      type="button"
                      (click)="approve(item)"
                      [disabled]="isBusy(item.id)"
                      class="rounded-xl bg-[#1E7A4D] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#17613d] disabled:opacity-50"
                    >
                      اعتماد
                    </button>
                  }
                  @if (item.approvalStatus !== 'REJECTED') {
                    <button
                      type="button"
                      (click)="openReject(item)"
                      [disabled]="isBusy(item.id)"
                      class="rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      رفض
                    </button>
                  }
                </div>
              </div>
            </li>
          } @empty {
            <li class="rounded-2xl border border-dashed border-[#dfe3ee] bg-white p-10 text-center text-sm text-[#666666]">
              لا توجد خدمات ضمن هذه التصفية حالياً.
            </li>
          }
        </ul>
      }
    </div>

    <dialog
      #rejectDialog
      closedby="any"
      aria-labelledby="reject-service-title"
      class="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
    >
      @if (rejectTarget(); as target) {
        <h2 id="reject-service-title" class="text-lg font-extrabold text-[#23224E]">رفض الخدمة</h2>
        <p class="mt-1 text-xs text-[#666666]">{{ target.title }}</p>
        <form (submit)="confirmReject($event)" class="mt-4 space-y-4">
          <div>
            <label for="reject-reason" class="block text-xs font-bold text-[#23224E]">سبب الرفض (اختياري)</label>
            <textarea
              id="reject-reason"
              name="reason"
              rows="3"
              maxlength="500"
              [(ngModel)]="rejectReason"
              placeholder="اكتب ملاحظة واضحة تساعد المنشأة على تعديل الخدمة وإعادة إرسالها..."
              class="mt-1 w-full rounded-xl border border-[#dfe3ee] p-3 text-sm"
            ></textarea>
          </div>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              (click)="closeReject()"
              class="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              إلغاء
            </button>
            <button
              type="submit"
              [disabled]="isBusy(target.id)"
              class="rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
            >
              تأكيد الرفض
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class AdminServicesComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly rejectDialog = viewChild<ElementRef<HTMLDialogElement>>('rejectDialog');

  protected readonly tabs: { value: ServiceApprovalStatus | null; label: string }[] = [
    { value: 'PENDING', label: 'بانتظار الاعتماد' },
    { value: null, label: 'الكل' },
    { value: 'APPROVED', label: 'معتمدة' },
    { value: 'REJECTED', label: 'مرفوضة' },
  ];

  protected readonly filter = signal<ServiceApprovalStatus | null>('PENDING');
  protected readonly items = signal<MemberServiceItem[]>([]);
  protected readonly pendingCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());
  protected readonly error = signal<string | null>(null);
  protected readonly rejectTarget = signal<MemberServiceItem | null>(null);
  protected rejectReason = '';
  private loadSeq = 0;
  private rejectSession = 0;

  protected isBusy(id: string): boolean {
    return this.busyIds().has(id);
  }

  private setBusy(id: string, active: boolean): void {
    this.busyIds.update((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async ngOnInit(): Promise<void> {
    const dlg = this.rejectDialog()?.nativeElement;
    if (dlg) enableDialogLightDismiss(dlg);
    await this.load();
  }

  protected async selectFilter(value: ServiceApprovalStatus | null): Promise<void> {
    this.filter.set(value);
    await this.load();
  }

  protected async load(): Promise<void> {
    const seq = ++this.loadSeq;
    const currentFilter = this.filter();
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.api.services(currentFilter);
      if (seq !== this.loadSeq) return;
      this.items.set(list);
      if (currentFilter === 'PENDING') {
        this.pendingCount.set(list.length);
      } else if (currentFilter === null) {
        this.pendingCount.set(list.filter((s) => s.approvalStatus === 'PENDING').length);
      }
    } catch {
      if (seq !== this.loadSeq) return;
      this.error.set('تعذر تحميل قائمة خدمات المنشآت.');
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
      }
    }
  }

  protected async approve(item: MemberServiceItem): Promise<void> {
    if (this.isBusy(item.id)) return;
    this.setBusy(item.id, true);
    try {
      await this.api.approveService(item.id, item.version);
      this.toast.success('تم اعتماد الخدمة', `أصبحت خدمة «${item.title}» ظاهرة للأعضاء.`);
      await this.load();
    } catch (e: unknown) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 409) {
        this.toast.warning('تغيرت بيانات الخدمة', 'تم تعديل الخدمة بعد تحميلها؛ جارٍ تحديث القائمة.');
        await this.load();
      } else {
        this.toast.error('تعذر الاعتماد', 'حدث خطأ أثناء اعتماد الخدمة.');
      }
    } finally {
      this.setBusy(item.id, false);
    }
  }

  protected openReject(item: MemberServiceItem): void {
    this.rejectSession++;
    this.rejectTarget.set(item);
    this.rejectReason = '';
    this.rejectDialog()?.nativeElement.showModal();
  }

  protected closeReject(): void {
    this.rejectSession++;
    this.rejectDialog()?.nativeElement.close();
    this.rejectTarget.set(null);
    this.rejectReason = '';
  }

  protected async confirmReject(event: Event): Promise<void> {
    event.preventDefault();
    const target = this.rejectTarget();
    if (!target || this.isBusy(target.id)) return;
    const session = this.rejectSession;
    const reason = this.rejectReason.trim() || undefined;
    this.setBusy(target.id, true);
    try {
      await this.api.rejectService(target.id, reason, target.version);
      this.toast.info('تم رفض الخدمة', `تم رفض خدمة «${target.title}».`);
      if (session === this.rejectSession) {
        this.closeReject();
      }
      await this.load();
    } catch (e: unknown) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 409) {
        this.toast.warning('تغيرت بيانات الخدمة', 'تم تعديل الخدمة بعد تحميلها؛ جارٍ تحديث القائمة.');
        if (session === this.rejectSession) {
          this.closeReject();
        }
        await this.load();
      } else {
        this.toast.error('تعذر الرفض', 'حدث خطأ أثناء رفض الخدمة.');
      }
    } finally {
      this.setBusy(target.id, false);
    }
  }

  protected deliveryLabel(mode: ServiceDeliveryMode): string {
    return DELIVERY_LABELS[mode] ?? mode;
  }

  protected approvalLabel(status?: ServiceApprovalStatus): string {
    return status ? APPROVAL_LABELS[status] : APPROVAL_LABELS.PENDING;
  }

  protected approvalClass(status?: ServiceApprovalStatus): string {
    return status ? APPROVAL_CLASSES[status] : APPROVAL_CLASSES.PENDING;
  }

  protected priceLabel(item: MemberServiceItem): string {
    if (item.serviceType === 'VOLUNTEER') return 'مجانية / تطوعية';
    if (item.priceHalalas == null) return 'حسب الاتفاق';
    return `${(item.priceHalalas / 100).toLocaleString('en-US')} ر.س`;
  }
}
