import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CxDomain } from '../../../core/models/athar.models';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { AdminApiService, errorMessage } from '../admin-api.service';

/** /admin/domains — admin-managed CX domains & categories (Q8). */
@Component({
  selector: 'athar-admin-domains',
  standalone: true,
  template: `
    <header class="border-b border-[#f0f2f7] pb-5">
      <p class="text-xs font-bold text-[#3D3D96]">دليل الأعضاء</p>
      <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">تخصصات الأعضاء</h1>
      <p class="mt-1 text-sm text-[#666666]">إدارة تخصصات تجربة العميل المعتمدة التي يختارها الأعضاء في ملفاتهم وتُستخدم للتصفية في دليل الأعضاء.</p>
    </header>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <form (submit)="create($event)" class="mt-5 grid gap-3 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/80 p-4 sm:grid-cols-4">
      <div>
        <label for="dom-name-ar" class="block text-xs font-bold text-[#23224E]">المجال بالعربية *</label>
        <input id="dom-name-ar" name="nameAr" required maxlength="120" placeholder="مثال: تصميم الخدمات" class="mt-1 min-h-12 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
      </div>
      <div>
        <label for="dom-name-en" class="block text-xs font-bold text-[#23224E]">المجال بالإنجليزية</label>
        <input id="dom-name-en" name="nameEn" maxlength="120" dir="ltr" placeholder="Service Design" class="mt-1 min-h-12 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-start text-sm" />
      </div>
      <div>
        <label for="dom-cat" class="block text-xs font-bold text-[#23224E]">التصنيف</label>
        <input id="dom-cat" name="category" maxlength="80" value="تجربة العميل" list="dom-cat-options" class="mt-1 min-h-12 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
        <datalist id="dom-cat-options">
          @for (c of categories(); track c) {
            <option [value]="c"></option>
          }
        </datalist>
      </div>
      <div class="flex items-end">
        <button type="submit" [disabled]="saving() || loading()" class="min-h-12 w-full rounded-xl bg-[#23224E] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-50">
          + إضافة مجال
        </button>
      </div>
    </form>

    <ul class="mt-6 grid gap-3 sm:grid-cols-2">
      @for (d of domains(); track d.id) {
        <li class="ui-card ui-reveal flex items-center justify-between gap-3 rounded-2xl border border-[#e5e7eb] bg-white p-4">
          <div>
            <p class="font-bold text-[#23224E]">{{ d.nameAr }}</p>
            <p class="mt-0.5 text-xs text-[#666666]">
              {{ d.category }}
              @if (d.nameEn) {
                · <span dir="ltr">{{ d.nameEn }}</span>
              }
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="d.active"
              [attr.aria-label]="'إظهار المجال ' + d.nameAr"
              (click)="toggleActive(d)"
              [disabled]="saving()"
              class="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs font-bold text-[var(--cxa-slate)] disabled:opacity-50"
            >
              <span
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                [class]="d.active ? 'bg-[var(--cxa-success)]' : 'bg-[var(--cxa-line-strong)]'"
                aria-hidden="true"
              >
                <span
                  class="absolute h-5 w-5 rounded-full bg-white shadow transition-[inset-inline-start]"
                  [style.inset-inline-start]="d.active ? '1.375rem' : '0.125rem'"
                ></span>
              </span>
              {{ d.active ? 'ظاهر' : 'مخفي' }}
            </button>
            <button
              type="button"
              (click)="remove(d)"
              [disabled]="saving()"
              [attr.aria-label]="'حذف المجال ' + d.nameAr"
              title="حذف"
              class="inline-grid h-11 w-11 place-items-center rounded-xl text-[var(--cxa-error)] transition hover:bg-[var(--cxa-error-soft)] disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" /><path d="M10 11v6M14 11v6" />
              </svg>
            </button>
          </div>
        </li>
      } @empty {
        <li class="col-span-full text-sm text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد مجالات مضافة.' }}</li>
      }
    </ul>
  `,
})
export class AdminDomainsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);

  protected readonly domains = signal<CxDomain[]>([]);
  protected readonly categories = computed(() => [...new Set(this.domains().map((d) => d.category).filter(Boolean))]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading()) return;
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const nameAr = String(data.get('nameAr') ?? '').trim();
    if (!nameAr) return;
    const nameEn = String(data.get('nameEn') ?? '').trim() || null;
    if (/[،,]/.test(nameAr) || (nameEn && /[،,]/.test(nameEn))) {
      this.error.set('لا يُسمح باستخدام الفواصل «،» أو «,» داخل اسم المجال.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const created = await this.api.createDomain({
        nameAr,
        nameEn,
        category: String(data.get('category') ?? 'المجالات المهنية').trim(),
        active: true,
        sortOrder: this.domains().length + 1,
      });
      this.domains.update((list) => [...list, created]);
      form.reset();
      const msg = `تمت إضافة المجال «${created.nameAr}».`;
      this.notice.set(msg);
      this.toast.success('تمت الإضافة', msg);
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذرت الإضافة', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggleActive(d: CxDomain): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const updated = await this.api.updateDomain(d.id, {
        nameAr: d.nameAr,
        nameEn: d.nameEn,
        category: d.category,
        active: !d.active,
        sortOrder: d.sortOrder,
      });
      this.domains.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      this.toast.success('تم التحديث', updated.active ? `تم تفعيل المجال «${updated.nameAr}».` : `تم تعطيل المجال «${updated.nameAr}».`);
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذر التحديث', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected remove(d: CxDomain): void {
    if (this.saving()) return;
    this.warning.confirm(
      `حذف المجال «${d.nameAr}»؟ لا يمكن التراجع عن هذا الإجراء.`,
      () => void this.executeRemove(d),
      undefined,
      'حذف المجال',
      'danger',
      'حذف المجال',
      'إلغاء',
    );
  }

  private async executeRemove(d: CxDomain): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.deleteDomain(d.id);
      this.domains.update((list) => list.filter((x) => x.id !== d.id));
      const msg = `تم حذف المجال «${d.nameAr}».`;
      this.notice.set(msg);
      this.toast.success('تم الحذف', msg);
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذر الحذف', msg);
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.domains.set(await this.api.domains());
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
