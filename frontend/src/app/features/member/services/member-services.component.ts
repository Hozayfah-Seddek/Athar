import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CreateMemberServiceRequest,
  MemberServiceItem,
  MemberServiceRequestItem,
  MemberServiceType,
  ServiceApprovalStatus,
  ServiceDeliveryMode,
  ServiceRequestStatus,
} from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';

const DELIVERY_LABELS: Record<ServiceDeliveryMode, string> = {
  REMOTE: 'عن بُعد',
  IN_PERSON: 'حضوري',
  HYBRID: 'هجين',
};

const REQUEST_STATUS_LABELS: Record<ServiceRequestStatus, string> = {
  PENDING: 'بانتظار الرد',
  ACCEPTED: 'مقبول',
  DECLINED: 'مرفوض',
  CANCELLED: 'ملغى',
};

const REQUEST_STATUS_CLASSES: Record<ServiceRequestStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-200',
  ACCEPTED: 'bg-emerald-50 text-[#1E7A4D] ring-emerald-200',
  DECLINED: 'bg-red-50 text-red-700 ring-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

@Component({
  selector: 'athar-member-services',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-4 sm:px-2">
          <div>
            <h1 class="text-3xl font-extrabold text-white sm:text-4xl">
              {{ auth.isOrganization() ? 'إدارة خدمات المنشأة والطلبات' : 'طلبات خدمات المنشآت' }}
            </h1>
            <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
              {{
                auth.isOrganization()
                  ? 'أضف أو عدّل خدمات منشأتك الاستشارية والتطوعية لإرسالها لاعتماد فريق الجمعية، وتابع الطلبات الواردة والصادرة.'
                  : 'تابع الطلبات التي أرسلتها للمنشآت الأعضاء عبر بوابة خدمات المنشآت.'
              }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <a routerLink="/services" class="rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">
              تصفح خدمات المنشآت
            </a>
            <a routerLink="/member" class="rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#23224E] hover:bg-white/90">
              لوحة العضو
            </a>
          </div>
        </div>
      </div>

      <section class="mx-auto max-w-5xl space-y-10 px-4 pt-8 sm:px-6">
        @if (notice()) {
          <p role="status" class="rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
        }
        @if (error()) {
          <p role="alert" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
        }

        @if (auth.isOrganization()) {
        <form (submit)="save($event)" class="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-extrabold text-[#23224E]">
              {{ editingId() ? 'تعديل الخدمة' : 'نشر خدمة جديدة' }}
            </h2>
            @if (editingId()) {
              <button type="button" (click)="resetForm()" class="text-xs font-bold text-[#3D3D96] hover:underline">
                إلغاء التعديل
              </button>
            }
          </div>

          <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="sm:col-span-2">
              <label for="svc-title" class="block text-xs font-bold text-[#23224E]">عنوان الخدمة *</label>
              <input
                id="svc-title"
                name="title"
                required
                maxlength="200"
                [(ngModel)]="title"
                placeholder="مثال: جلسة مراجعة رحلة العميل الرقمية"
                class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label for="svc-type" class="block text-xs font-bold text-[#23224E]">نوع الخدمة *</label>
              <select
                id="svc-type"
                name="serviceType"
                [(ngModel)]="serviceType"
                class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm"
              >
                <option value="VOLUNTEER">تطوعية (مجانية)</option>
                <option value="PAID">مدفوعة</option>
              </select>
            </div>
            <div>
              <label for="svc-delivery" class="block text-xs font-bold text-[#23224E]">طريقة التقديم *</label>
              <select
                id="svc-delivery"
                name="deliveryMode"
                [(ngModel)]="deliveryMode"
                class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm"
              >
                <option value="REMOTE">عن بُعد</option>
                <option value="IN_PERSON">حضوري</option>
                <option value="HYBRID">هجين</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label for="svc-cat" class="block text-xs font-bold text-[#23224E]">التصنيف / المجال (اختياري)</label>
              <input
                id="svc-cat"
                name="category"
                maxlength="80"
                [(ngModel)]="category"
                placeholder="مثال: تصميم الرحلات، قياس الأثر، تدريب"
                class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3.5 text-sm"
              />
            </div>
            @if (serviceType === 'PAID') {
              <div class="sm:col-span-2">
                <label for="svc-price" class="block text-xs font-bold text-[#23224E]">السعر التقديري بالريال (اختياري — اتركه فارغاً لـ «عند التواصل»)</label>
                <input
                  id="svc-price"
                  name="priceSar"
                  type="number"
                  min="0"
                  step="1"
                  dir="ltr"
                  [(ngModel)]="priceSar"
                  placeholder="1500"
                  class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3.5 text-sm"
                />
              </div>
            }
          </div>

          <div class="mt-4">
            <label for="svc-desc" class="block text-xs font-bold text-[#23224E]">وصف مختصر</label>
            <textarea
              id="svc-desc"
              name="description"
              rows="3"
              maxlength="2000"
              [(ngModel)]="description"
              placeholder="نطاق الخدمة، الفئة المستهدفة، والمخرجات المتوقعة..."
              class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white p-3.5 text-sm"
            ></textarea>
          </div>
          <div class="mt-4 flex justify-end">
            <button
              type="submit"
              [disabled]="saving()"
              class="rounded-xl bg-[#23224E] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-50"
            >
              {{ saving() ? 'جارٍ الحفظ…' : editingId() ? 'حفظ التعديلات' : '+ نشر الخدمة' }}
            </button>
          </div>
        </form>

        <div>
          <h2 class="text-lg font-extrabold text-[#23224E]">خدماتي المنشورة ({{ items().length }})</h2>
          @if (loading()) {
            <p class="mt-4 text-sm text-[#666666]" role="status">جارٍ التحميل…</p>
          } @else {
            <ul class="mt-4 space-y-3">
              @for (item of items(); track item.id) {
                <li class="ui-card ui-reveal flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-xs">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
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
                      <span
                        class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1"
                        [class]="approvalClass(item.approvalStatus)"
                      >
                        {{ approvalLabel(item.approvalStatus) }}
                      </span>
                      <span
                        class="rounded-full px-2.5 py-0.5 text-xs font-bold"
                        [class]="item.active ? 'bg-emerald-50 text-[#1E7A4D]' : 'bg-slate-100 text-slate-600'"
                      >
                        {{ item.active ? 'نشطة' : 'موقوفة' }}
                      </span>
                    </div>
                    <h3 class="mt-2 text-base font-extrabold text-[#23224E]">
                      {{ item.title }}
                      <span class="ms-2 text-xs font-bold text-[#666666]">({{ priceLabel(item) }})</span>
                    </h3>
                    @if (item.description) {
                      <p class="mt-1 text-sm text-[#666666]">{{ item.description }}</p>
                    }
                    @if (item.approvalStatus === 'REJECTED' && item.rejectionReason) {
                      <p class="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800">
                        <strong>سبب الرفض:</strong> {{ item.rejectionReason }}
                      </p>
                    }
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      (click)="edit(item)"
                      [disabled]="saving()"
                      class="rounded-xl border border-[#dfe3ee] px-3 py-1.5 text-xs font-bold text-[#23224E] hover:bg-[#f4f6fb] disabled:opacity-50"
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      (click)="toggle(item)"
                      [disabled]="saving()"
                      class="rounded-xl border border-[#dfe3ee] px-3 py-1.5 text-xs font-bold text-[#23224E] hover:border-[#3D3D96] hover:bg-[#f4f6fb] disabled:opacity-50"
                    >
                      {{ item.active ? 'إيقاف مؤقت' : 'تفعيل' }}
                    </button>
                    <button
                      type="button"
                      (click)="remove(item)"
                      [disabled]="saving()"
                      class="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      حذف
                    </button>
                  </div>
                </li>
              } @empty {
                <li class="ui-card ui-reveal rounded-2xl border border-dashed border-[#dfe3ee] bg-white p-8 text-center text-sm text-[#666666]">
                  لم تضف أي خدمة بعد. استخدم النموذج أعلاه لإضافة أول خدمة.
                </li>
              }
            </ul>
          }
        </div>
        } @else {
          <div class="rounded-2xl border border-[#3D3D96]/20 bg-[#3D3D96]/5 p-5 text-sm text-[#23224E]">
            <strong>ملاحظة:</strong> إضافة وإدارة الخدمات متاحة لحسابات <strong>المنشآت الأعضاء</strong> فقط وتخضع لمراجعة واعتماد فريق الجمعية. يمكنك تصفح خدمات المنشآت المعتمدة ومتابعة طلباتك الصادرة أدناه.
          </div>
        }

        <div class="grid gap-8" [class.lg:grid-cols-2]="auth.isOrganization()">
          @if (auth.isOrganization()) {
          <div class="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
            <h2 class="text-lg font-extrabold text-[#23224E]">الطلبات الواردة ({{ incomingRequests().length }})</h2>
            <p class="mt-1 text-xs text-[#666666]">طلبات الأعضاء الراغبين في الاستفادة من خدماتك.</p>
            <ul class="mt-4 space-y-3">
              @for (r of incomingRequests(); track r.id) {
                <li class="ui-card ui-reveal rounded-xl border border-[#e5e7eb] bg-[#FAF8F5]/70 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-extrabold text-[#23224E]">{{ r.serviceTitle }}</span>
                    <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1" [class]="statusClass(r.status)">
                      {{ statusLabel(r.status) }}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-[#666666]">
                    من: <strong class="text-[#23224E]">{{ r.requesterNameAr }}</strong> ({{ r.requesterTierNameAr }})
                    @if (safeUrl(r.requesterLinkedinUrl); as url) {
                      · <a [href]="url" target="_blank" rel="noopener noreferrer" dir="ltr" class="font-bold text-[#3D3D96] hover:underline">LinkedIn ↗</a>
                    }
                  </p>
                  <p class="mt-2 rounded-lg bg-white p-2.5 text-xs leading-relaxed text-[#414651] ring-1 ring-slate-100">{{ r.message }}</p>
                  @if (r.status === 'PENDING') {
                    <div class="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        (click)="updateRequest(r, 'ACCEPTED')"
                        [disabled]="saving()"
                        class="rounded-lg bg-[#1E7A4D] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        قبول الطلب
                      </button>
                      <button
                        type="button"
                        (click)="updateRequest(r, 'DECLINED')"
                        [disabled]="saving()"
                        class="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        رفض
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="py-6 text-center text-sm text-[#666666]">لا توجد طلبات واردة حالياً.</li>
              }
            </ul>
          </div>
          }

          <div class="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
            <h2 class="text-lg font-extrabold text-[#23224E]">طلباتي الصادرة ({{ outgoingRequests().length }})</h2>
            <p class="mt-1 text-xs text-[#666666]">الطلبات التي أرسلتها لمقدّمي خدمات المنشآت.</p>
            <ul class="mt-4 space-y-3">
              @for (r of outgoingRequests(); track r.id) {
                <li class="ui-card ui-reveal rounded-xl border border-[#e5e7eb] bg-[#FAF8F5]/70 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-extrabold text-[#23224E]">{{ r.serviceTitle }}</span>
                    <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1" [class]="statusClass(r.status)">
                      {{ statusLabel(r.status) }}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-[#666666]">
                    إلى: <strong class="text-[#23224E]">{{ r.providerNameAr }}</strong>
                    @if (r.status === 'ACCEPTED' && safeUrl(r.providerLinkedinUrl); as url) {
                      · <a [href]="url" target="_blank" rel="noopener noreferrer" dir="ltr" class="font-bold text-[#1E7A4D] hover:underline">تواصل عبر LinkedIn ↗</a>
                    }
                  </p>
                  <p class="mt-2 rounded-lg bg-white p-2.5 text-xs leading-relaxed text-[#414651] ring-1 ring-slate-100">{{ r.message }}</p>
                  @if (r.status === 'PENDING') {
                    <div class="mt-3">
                      <button
                        type="button"
                        (click)="updateRequest(r, 'CANCELLED')"
                        [disabled]="saving()"
                        class="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        إلغاء الطلب
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="py-6 text-center text-sm text-[#666666]">لم ترسل أي طلب خدمة بعد.</li>
              }
            </ul>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class MemberServicesComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);

  protected readonly items = signal<MemberServiceItem[]>([]);
  protected readonly requests = signal<MemberServiceRequestItem[]>([]);
  protected readonly editingId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected title = '';
  protected description = '';
  protected serviceType: MemberServiceType = 'VOLUNTEER';
  protected category = '';
  protected deliveryMode: ServiceDeliveryMode = 'REMOTE';
  protected priceSar: number | null = null;

  protected readonly incomingRequests = computed(() =>
    this.requests().filter((r) => r.myRole === 'PROVIDER'),
  );
  protected readonly outgoingRequests = computed(() =>
    this.requests().filter((r) => r.myRole === 'REQUESTER'),
  );

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [services, reqs] = await Promise.all([
        firstValueFrom(this.api.getMyServices()),
        firstValueFrom(this.api.getMyServiceRequests()),
      ]);
      this.items.set(services);
      this.requests.set(reqs);
    } catch {
      this.error.set('تعذر تحميل خدماتك أو الطلبات.');
    } finally {
      this.loading.set(false);
    }
  }

  protected approvalLabel(status?: ServiceApprovalStatus): string {
    if (status === 'APPROVED') return 'معتمدة';
    if (status === 'REJECTED') return 'مرفوضة';
    return 'بانتظار الاعتماد';
  }

  protected approvalClass(status?: ServiceApprovalStatus): string {
    if (status === 'APPROVED') return 'bg-emerald-50 text-[#1E7A4D] ring-emerald-200';
    if (status === 'REJECTED') return 'bg-red-50 text-red-700 ring-red-200';
    return 'bg-amber-50 text-amber-800 ring-amber-200';
  }

  protected edit(item: MemberServiceItem): void {
    this.editingId.set(item.id);
    this.title = item.title;
    this.description = item.description ?? '';
    this.serviceType = item.serviceType;
    this.category = item.category ?? '';
    this.deliveryMode = item.deliveryMode;
    this.priceSar = item.priceHalalas != null ? item.priceHalalas / 100 : null;
    this.notice.set(null);
    this.error.set(null);
  }

  protected resetForm(): void {
    this.editingId.set(null);
    this.title = '';
    this.description = '';
    this.serviceType = 'VOLUNTEER';
    this.category = '';
    this.deliveryMode = 'REMOTE';
    this.priceSar = null;
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const cleanTitle = this.title.trim();
    if (!cleanTitle || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    const parsedSar =
      this.serviceType === 'PAID' && this.priceSar !== null && String(this.priceSar) !== ''
        ? Math.max(0, Math.round(Number(this.priceSar) * 100))
        : null;

    const payload: CreateMemberServiceRequest = {
      title: cleanTitle,
      description: this.description.trim() || undefined,
      serviceType: this.serviceType,
      category: this.category.trim() || undefined,
      deliveryMode: this.deliveryMode,
      priceHalalas: parsedSar,
    };

    try {
      const id = this.editingId();
      if (id) {
        const updated = await firstValueFrom(this.api.updateMyService(id, payload));
        this.items.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        const msg = 'تم تحديث الخدمة وإرسالها لإعادة الاعتماد من فريق الجمعية.';
        this.notice.set(msg);
        this.toast.success('تم التحديث', msg);
      } else {
        const created = await firstValueFrom(this.api.createMyService(payload));
        this.items.update((list) => [created, ...list]);
        const msg = 'تم إرسال الخدمة للمراجعة. ستظهر للأعضاء بعد اعتماد فريق الجمعية.';
        this.notice.set(msg);
        this.toast.success('تم الإرسال للاعتماد', msg);
      }
      this.resetForm();
    } catch {
      const msg = 'تعذر حفظ الخدمة. تأكد من تفعيل عضويتك واكتمال البيانات.';
      this.error.set(msg);
      this.toast.error('تعذر الحفظ', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggle(item: MemberServiceItem): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const updated = await firstValueFrom(this.api.toggleMyService(item.id));
      this.items.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      const msg = updated.active ? 'تم تفعيل الخدمة في السوق العام.' : 'تم إيقاف الخدمة مؤقتاً.';
      this.notice.set(msg);
      this.toast.success('تم التحديث', msg);
    } catch {
      const msg = 'تعذر تحديث حالة الخدمة.';
      this.error.set(msg);
      this.toast.error('تعذر التحديث', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected remove(item: MemberServiceItem): void {
    if (this.saving()) return;
    this.warning.confirm(
      `هل أنت متأكد من حذف الخدمة «${item.title}»؟ لا يمكن التراجع عن هذا الإجراء.`,
      () => void this.executeRemove(item),
      undefined,
      'حذف الخدمة',
      'danger',
      'حذف الخدمة',
      'إلغاء',
    );
  }

  private async executeRemove(item: MemberServiceItem): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await firstValueFrom(this.api.deleteMyService(item.id));
      this.items.update((list) => list.filter((x) => x.id !== item.id));
      if (this.editingId() === item.id) this.resetForm();
      const msg = 'تم حذف الخدمة.';
      this.notice.set(msg);
      this.toast.success('تم الحذف', msg);
    } catch {
      const msg = 'تعذر حذف الخدمة.';
      this.error.set(msg);
      this.toast.error('تعذر الحذف', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected updateRequest(req: MemberServiceRequestItem, status: ServiceRequestStatus): void {
    if (this.saving()) return;
    if (status === 'DECLINED' || status === 'CANCELLED') {
      const isDecline = status === 'DECLINED';
      this.warning.confirm(
        isDecline ? 'هل أنت متأكد من رفض هذا الطلب؟' : 'هل أنت متأكد من إلغاء هذا الطلب؟',
        () => void this.executeUpdateRequest(req, status),
        undefined,
        isDecline ? 'رفض الطلب' : 'إلغاء الطلب',
        'warning',
        isDecline ? 'رفض الطلب' : 'إلغاء الطلب',
        'تراجع',
      );
      return;
    }
    void this.executeUpdateRequest(req, status);
  }

  private async executeUpdateRequest(req: MemberServiceRequestItem, status: ServiceRequestStatus): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const updated = await firstValueFrom(this.api.updateServiceRequestStatus(req.id, status));
      this.requests.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
      const msg = 'تم تحديث حالة الطلب.';
      this.notice.set(msg);
      this.toast.success('تم التحديث', msg);
    } catch {
      const msg = 'تعذر تحديث حالة الطلب.';
      this.error.set(msg);
      this.toast.error('تعذر التحديث', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected deliveryLabel(mode: ServiceDeliveryMode): string {
    return DELIVERY_LABELS[mode] ?? mode;
  }

  protected priceLabel(item: MemberServiceItem): string {
    if (item.serviceType === 'VOLUNTEER') return 'مجانية';
    if (item.priceHalalas == null) return 'عند التواصل';
    return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(item.priceHalalas / 100)} ر.س`;
  }

  protected statusLabel(status: ServiceRequestStatus): string {
    return REQUEST_STATUS_LABELS[status] ?? status;
  }

  protected statusClass(status: ServiceRequestStatus): string {
    return REQUEST_STATUS_CLASSES[status] ?? '';
  }

  protected safeUrl(raw: string | null | undefined): string | null {
    return safeHttpUrl(raw);
  }
}
