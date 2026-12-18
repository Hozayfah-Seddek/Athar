import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  MemberServiceItem,
  MemberServiceType,
  ServiceDeliveryMode,
} from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { enableDialogLightDismiss } from '../../../shared/utils/dialog-light-dismiss';

const DELIVERY_LABELS: Record<ServiceDeliveryMode, string> = {
  REMOTE: 'عن بُعد',
  IN_PERSON: 'حضوري',
  HYBRID: 'هجين',
};

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

@Component({
  selector: 'athar-services-marketplace',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 sm:px-2">
          <div>
            <h1 class="text-3xl font-extrabold text-white sm:text-4xl">الخدمات المهنية والتطوعية</h1>
            <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
              استشارات وخدمات متخصصة يقدّمها أعضاء جمعية تجربة العميل السعودية بنظام العمل المدفوع أو التطوعي، مع طلب مباشر داخل المنصة دون كشف البيانات الشخصية.
            </p>
          </div>
          @if (auth.hasUnlockedPortal()) {
            <a
              routerLink="/member/services"
              class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#23224E] shadow-sm transition hover:bg-white/90"
            >
              إدارة خدماتي والطلبات
            </a>
          } @else if (!auth.isLoggedIn()) {
            <a
              routerLink="/register"
              class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#23224E] shadow-sm transition hover:bg-white/90"
            >
              انضم لتقديم خدمتك
            </a>
          }
        </div>
      </div>

      <section class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        @if (notice()) {
          <p role="status" class="mb-5 rounded-xl border border-[#1E7A4D]/25 bg-[var(--cxa-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--cxa-success-text)]">
            {{ notice() }}
          </p>
        }

        <div class="flex flex-col gap-4 rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-xs">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap gap-2" role="group" aria-label="تصفية الخدمات حسب النوع">
              <button
                type="button"
                (click)="selectType(null)"
                class="inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold transition"
                [class]="filterType() === null ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
              >
                الكل
              </button>
              <button
                type="button"
                (click)="selectType('PAID')"
                class="inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold transition"
                [class]="filterType() === 'PAID' ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
              >
                خدمات مدفوعة
              </button>
              <button
                type="button"
                (click)="selectType('VOLUNTEER')"
                class="inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold transition"
                [class]="filterType() === 'VOLUNTEER' ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
              >
                خدمات تطوعية
              </button>
            </div>

            <label class="relative w-full sm:w-72">
              <span class="sr-only">بحث في الخدمات</span>
              <svg class="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
              <input
                type="search"
                [ngModel]="search()"
                (ngModelChange)="search.set($event)"
                placeholder="ابحث بالعنوان أو التخصص أو العضو..."
                class="min-h-11 w-full rounded-xl border border-[#dfe3ee] bg-white ps-10 pe-3.5 text-sm"
              />
            </label>
          </div>

          <div class="flex flex-wrap items-center gap-3 border-t border-[#f0f2f7] pt-3">
            <label class="flex items-center gap-2 text-xs font-bold text-[#23224E]">
              <span>طريقة التقديم:</span>
              <select
                [ngModel]="filterDelivery()"
                (ngModelChange)="filterDelivery.set($event || null)"
                class="!min-h-9 rounded-lg border border-[#dfe3ee] bg-white px-2.5 text-xs font-semibold"
              >
                <option value="">الكل</option>
                <option value="REMOTE">عن بُعد</option>
                <option value="IN_PERSON">حضوري</option>
                <option value="HYBRID">هجين</option>
              </select>
            </label>

            @if (categories().length > 0) {
              <label class="flex items-center gap-2 text-xs font-bold text-[#23224E]">
                <span>التصنيف:</span>
                <select
                  [ngModel]="filterCategory()"
                  (ngModelChange)="filterCategory.set($event || null)"
                  class="!min-h-9 rounded-lg border border-[#dfe3ee] bg-white px-2.5 text-xs font-semibold"
                >
                  <option value="">جميع التصنيفات</option>
                  @for (cat of categories(); track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
              </label>
            }
          </div>
        </div>

        @if (loading()) {
          <div class="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            @for (i of [1, 2, 3]; track i) {
              <div class="ui-skeleton h-56 rounded-2xl"></div>
            }
          </div>
        } @else if (error()) {
          <div role="alert" class="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>{{ error() }}</span>
            <button
              type="button"
              (click)="load()"
              class="rounded-xl border border-red-300 bg-white px-4 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
            >
              إعادة المحاولة
            </button>
          </div>
        } @else {
          <div class="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (item of filtered(); track item.id) {
              <article class="ui-card ui-reveal flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                <div>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span
                        class="rounded-full px-3 py-1 text-xs font-bold"
                        [class]="item.serviceType === 'VOLUNTEER' ? 'bg-[var(--cxa-success-soft)] text-[var(--cxa-success-text)]' : 'bg-[var(--cxa-mist)] text-[var(--cxa-ink)]'"
                      >
                        {{ item.serviceType === 'VOLUNTEER' ? 'تطوعية' : 'مدفوعة' }}
                      </span>
                      <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {{ deliveryLabel(item.deliveryMode) }}
                      </span>
                    </div>
                    <span class="text-xs font-extrabold" [class]="item.serviceType === 'VOLUNTEER' ? 'text-[var(--cxa-success-text)]' : 'text-[#23224E]'">
                      {{ priceLabel(item) }}
                    </span>
                  </div>

                  @if (item.category) {
                    <p class="mt-3 text-xs font-bold text-[#3D3D96]">{{ item.category }}</p>
                  }
                  <h2 class="mt-1.5 text-lg font-extrabold text-[#23224E]">{{ item.title }}</h2>
                  @if (item.description) {
                    <p class="mt-2 text-sm leading-relaxed text-[#666666]">{{ item.description }}</p>
                  }
                </div>

                <div class="mt-5 space-y-3 border-t border-[#f0f2f7] pt-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span class="text-[#666666]">مقدّم الخدمة: </span>
                      <strong class="font-bold text-[#23224E]">{{ item.providerNameAr }}</strong>
                      <span class="ms-1.5 rounded-full bg-[#3D3D96]/10 px-2 py-0.5 text-[11px] font-bold text-[#3D3D96]">
                        {{ item.providerTierNameAr }}
                      </span>
                    </div>
                    @if (safeUrl(item.providerLinkedinUrl); as url) {
                      <a
                        [href]="url"
                        target="_blank"
                        rel="noopener noreferrer"
                        dir="ltr"
                        class="font-bold text-[#3D3D96] hover:underline"
                      >
                        LinkedIn ↗
                      </a>
                    }
                  </div>

                  @if (auth.hasUnlockedPortal()) {
                    <button
                      type="button"
                      (click)="openRequestDialog(item)"
                      class="w-full rounded-xl bg-[#23224E] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#3D3D96]"
                    >
                      اطلب هذه الخدمة
                    </button>
                  } @else if (!auth.isLoggedIn()) {
                    <a
                      routerLink="/login"
                      [queryParams]="{ returnUrl: '/services' }"
                      class="block w-full rounded-xl border border-[#dfe3ee] px-4 py-2 text-center text-xs font-bold text-[#23224E] transition hover:border-[#3D3D96] hover:bg-[#f4f6fb]"
                    >
                      سجّل الدخول لطلب الخدمة
                    </a>
                  }
                </div>
              </article>
            } @empty {
              <div class="col-span-full rounded-2xl border border-dashed border-[#dfe3ee] bg-white p-10 text-center text-sm text-[#666666]">
                لا توجد خدمات مطابقة للخيارات المحددة حالياً.
              </div>
            }
          </div>
        }
      </section>

      <dialog
        #requestDialog
        closedby="any"
        aria-labelledby="service-request-dialog-title"
        class="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        @if (selectedService(); as svc) {
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-xs font-bold text-[#3D3D96]">طلب خدمة من {{ svc.providerNameAr }}</p>
              <h2 id="service-request-dialog-title" class="mt-1 text-lg font-extrabold text-[#23224E]">
                {{ svc.title }}
              </h2>
            </div>
            <button
              type="button"
              (click)="requestDialog.close()"
              aria-label="إغلاق نافذة الطلب"
              class="rounded-lg border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إغلاق
            </button>
          </div>

          <form (submit)="submitRequest($event)" class="mt-5 space-y-4">
            <div>
              <label for="req-message" class="block text-xs font-bold text-[#23224E]">تفاصيل طلبك *</label>
              <textarea
                id="req-message"
                name="message"
                required
                autofocus
                rows="4"
                maxlength="1000"
                [(ngModel)]="requestMessage"
                placeholder="اشرح احتياجك بإيجاز، والوقت المناسب للتنفيذ. (تُحجب أرقام الهواتف والإيميلات تلقائياً حفاظاً على الخصوصية)"
                class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white p-3 text-sm"
              ></textarea>
            </div>
            @if (dialogError()) {
              <p role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{{ dialogError() }}</p>
            }
            <div class="flex justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="requestDialog.close()"
                class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                إلغاء
              </button>
              <button
                type="submit"
                [disabled]="submitting()"
                class="rounded-xl bg-[#23224E] px-5 py-2 text-sm font-bold text-white hover:bg-[#3D3D96] disabled:opacity-50"
              >
                {{ submitting() ? 'جارٍ الإرسال…' : 'إرسال الطلب' }}
              </button>
            </div>
          </form>
        }
      </dialog>
    </div>
  `,
})
export class ServicesMarketplaceComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly requestDialog = viewChild<ElementRef<HTMLDialogElement>>('requestDialog');

  protected readonly items = signal<MemberServiceItem[]>([]);
  protected readonly selectedService = signal<MemberServiceItem | null>(null);
  protected readonly filterType = signal<MemberServiceType | null>(null);
  protected readonly filterDelivery = signal<ServiceDeliveryMode | null>(null);
  protected readonly filterCategory = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected requestMessage = '';

  protected readonly categories = computed(() =>
    Array.from(new Set(this.items().map((i) => i.category).filter((c): c is string => !!c))),
  );

  protected readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const delivery = this.filterDelivery();
    const category = this.filterCategory();
    return this.items().filter((item) => {
      if (delivery && item.deliveryMode !== delivery) return false;
      if (category && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q) ||
        (item.category ?? '').toLowerCase().includes(q) ||
        item.providerNameAr.toLowerCase().includes(q)
      );
    });
  });

  async ngOnInit(): Promise<void> {
    const el = this.requestDialog()?.nativeElement;
    if (el) {
      this.destroyRef.onDestroy(enableDialogLightDismiss(el));
    }
    await this.load();
  }

  protected async selectType(type: MemberServiceType | null): Promise<void> {
    this.filterType.set(type);
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.getPublicServices(this.filterType())));
    } catch {
      this.error.set('تعذر تحميل سوق خدمات الأعضاء.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openRequestDialog(item: MemberServiceItem): void {
    this.selectedService.set(item);
    this.requestMessage = '';
    this.dialogError.set(null);
    queueMicrotask(() => this.requestDialog()?.nativeElement.showModal());
  }

  protected async submitRequest(event: Event): Promise<void> {
    event.preventDefault();
    const svc = this.selectedService();
    const msg = this.requestMessage.trim();
    if (!svc || !msg || this.submitting()) return;

    this.submitting.set(true);
    this.dialogError.set(null);
    this.notice.set(null);
    try {
      await firstValueFrom(this.api.createServiceRequest(svc.id, msg));
      this.requestDialog()?.nativeElement.close();
      const okMsg = 'تم إرسال طلبك بنجاح. يمكنك متابعة حالته من صفحة «خدماتي المهنية».';
      this.notice.set(okMsg);
      this.toast.success('تم إرسال الطلب', okMsg);
    } catch {
      const errMsg = 'تعذر إرسال الطلب. لا يمكنك طلب خدمتك الخاصة وتأكد من تفعيل عضويتك.';
      this.dialogError.set(errMsg);
      this.toast.error('تعذر إرسال الطلب', errMsg);
    } finally {
      this.submitting.set(false);
    }
  }

  protected deliveryLabel(mode: ServiceDeliveryMode): string {
    return DELIVERY_LABELS[mode] ?? mode;
  }

  protected priceLabel(item: MemberServiceItem): string {
    if (item.serviceType === 'VOLUNTEER') return 'مجانية';
    if (item.priceHalalas == null) return 'عند التواصل';
    const sar = item.priceHalalas / 100;
    return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(sar)} ر.س`;
  }

  protected safeUrl(raw: string | null | undefined): string | null {
    return safeHttpUrl(raw);
  }
}
