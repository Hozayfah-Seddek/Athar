import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NewsArticle } from '../../../core/models/athar.models';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { NewsArticleInput } from '../admin.models';

/** /admin/news — staff editorial announcements & news manager. */
@Component({
  selector: 'athar-admin-news',
  standalone: true,
  imports: [FormsModule],
  template: `
    <header class="border-b border-[#f0f2f7] pb-5">
      <p class="text-xs font-bold text-[#3D3D96]">المركز الإعلامي</p>
      <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">الأخبار والإعلانات</h1>
      <p class="mt-1 text-sm text-[#666666]">إنشاء ونشر أخبار الجمعية وإعلاناتها الرسمية في الواجهة العامة.</p>
    </header>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <form (submit)="save($event)" class="mt-5 space-y-4 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/80 p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-base font-extrabold text-[#23224E]">{{ editingId() ? 'تعديل المقال' : 'إضافة خبر جديد' }}</h2>
        @if (editingId()) {
          <button type="button" (click)="resetForm()" class="text-xs font-bold text-[#3D3D96] hover:underline">إلغاء التعديل</button>
        }
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="sm:col-span-2">
          <label for="news-title" class="block text-xs font-bold text-[#23224E]">العنوان بالعربية *</label>
          <input id="news-title" name="titleAr" required maxlength="250" [(ngModel)]="titleAr" class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
        </div>
        <div>
          <label for="news-cat" class="block text-xs font-bold text-[#23224E]">التصنيف</label>
          <input id="news-cat" name="category" maxlength="80" [(ngModel)]="category" class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="news-slug" class="block text-xs font-bold text-[#23224E]">الرابط المختصر (Slug بالإنجليزية — اختياري)</label>
          <input id="news-slug" name="slug" dir="ltr" maxlength="160" pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$" placeholder="cxa-summit-2026" [(ngModel)]="slug" class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
        </div>
        <div>
          <label for="news-summary" class="block text-xs font-bold text-[#23224E]">ملخص قصير</label>
          <input id="news-summary" name="summaryAr" maxlength="600" [(ngModel)]="summaryAr" class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm" />
        </div>
      </div>

      <div>
        <label for="news-body" class="block text-xs font-bold text-[#23224E]">نص الخبر (يدعم العناوين ## والقوائم -) *</label>
        <textarea id="news-body" name="bodyMd" required rows="5" maxlength="20000" [(ngModel)]="bodyMd" class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white p-3 text-sm"></textarea>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <label class="inline-flex items-center gap-2 text-sm font-semibold text-[#23224E]">
          <input type="checkbox" name="published" [(ngModel)]="published" class="h-4 w-4 rounded" />
          نشر الخبر مباشرة في الصفحة العامة
        </label>
        <button type="submit" [disabled]="saving() || loading()" class="rounded-xl bg-[#23224E] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-50">
          {{ saving() ? 'جارٍ الحفظ…' : editingId() ? 'حفظ التعديلات' : '+ حفظ الخبر' }}
        </button>
      </div>
    </form>

    <ul class="mt-6 space-y-3">
      @for (a of articles(); track a.id) {
        <li class="ui-card ui-reveal flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e7eb] bg-white p-4">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-[#3D3D96]/10 px-2.5 py-0.5 text-xs font-bold text-[#3D3D96]">{{ a.category }}</span>
              <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" [class]="a.published ? 'bg-emerald-50 text-[#1E7A4D]' : 'bg-slate-100 text-slate-600'">
                {{ a.published ? 'منشور' : 'مسودة' }}
              </span>
              <code class="text-xs text-[#666666]" dir="ltr">/news/{{ a.slug }}</code>
            </div>
            <p class="mt-1.5 font-extrabold text-[#23224E]">{{ a.titleAr }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" (click)="edit(a)" [disabled]="saving()" class="rounded-xl border border-[#dfe3ee] px-3 py-1.5 text-xs font-bold text-[#23224E] hover:bg-[#f4f6fb]">
              تعديل
            </button>
            <button type="button" (click)="togglePublish(a)" [disabled]="saving()" class="rounded-xl border px-3 py-1.5 text-xs font-bold" [class]="a.published ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-[#1E7A4D]'">
              {{ a.published ? 'إلغاء النشر' : 'نشر' }}
            </button>
            <button type="button" (click)="remove(a)" [disabled]="saving()" class="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50">
              حذف
            </button>
          </div>
        </li>
      } @empty {
        <li class="text-sm text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد أخبار مضافة بعد.' }}</li>
      }
    </ul>
  `,
})
export class AdminNewsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);

  protected readonly articles = signal<NewsArticle[]>([]);
  protected readonly editingId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected slug = '';
  protected titleAr = '';
  protected summaryAr = '';
  protected bodyMd = '';
  protected category = 'أخبار الجمعية';
  protected published = true;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.articles.set(await this.api.news());
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected edit(a: NewsArticle): void {
    this.editingId.set(a.id);
    this.slug = a.slug;
    this.titleAr = a.titleAr;
    this.summaryAr = a.summaryAr ?? '';
    this.bodyMd = a.bodyMd;
    this.category = a.category;
    this.published = a.published;
    this.notice.set(null);
    this.error.set(null);
  }

  protected resetForm(): void {
    this.editingId.set(null);
    this.slug = '';
    this.titleAr = '';
    this.summaryAr = '';
    this.bodyMd = '';
    this.category = 'أخبار الجمعية';
    this.published = true;
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.titleAr.trim() || !this.bodyMd.trim() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    const payload: NewsArticleInput = {
      slug: this.slug.trim() || undefined,
      titleAr: this.titleAr.trim(),
      summaryAr: this.summaryAr.trim() || undefined,
      bodyMd: this.bodyMd.trim(),
      category: this.category.trim() || 'أخبار الجمعية',
      published: this.published,
    };

    try {
      const id = this.editingId();
      if (id) {
        const updated = await this.api.updateNews(id, payload);
        this.articles.update((list) => list.map((a) => (a.id === updated.id ? updated : a)));
        const msg = 'تم تحديث المقال بنجاح.';
        this.notice.set(msg);
        this.toast.success('تم التحديث', msg);
      } else {
        const created = await this.api.createNews(payload);
        this.articles.update((list) => [created, ...list]);
        const msg = 'تم حفظ الخبر بنجاح.';
        this.notice.set(msg);
        this.toast.success('تم الحفظ', msg);
      }
      this.resetForm();
    } catch (err) {
      const msg = errorMessage(err);
      this.error.set(msg);
      this.toast.error('تعذر الحفظ', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected async togglePublish(a: NewsArticle): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const updated = await this.api.updateNews(a.id, {
        slug: a.slug,
        titleAr: a.titleAr,
        summaryAr: a.summaryAr ?? undefined,
        bodyMd: a.bodyMd,
        category: a.category,
        published: !a.published,
      });
      this.articles.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      const msg = updated.published ? 'تم نشر الخبر.' : 'تم تحويل الخبر إلى مسودة.';
      this.notice.set(msg);
      this.toast.success('تم التحديث', msg);
    } catch (err) {
      const msg = errorMessage(err);
      this.error.set(msg);
      this.toast.error('تعذر التحديث', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected remove(a: NewsArticle): void {
    if (this.saving()) return;
    this.warning.confirm(
      `حذف الخبر «${a.titleAr}»؟ لا يمكن التراجع عن هذا الإجراء.`,
      () => void this.executeRemove(a),
      undefined,
      'حذف الخبر',
      'danger',
      'حذف الخبر',
      'إلغاء',
    );
  }

  private async executeRemove(a: NewsArticle): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.deleteNews(a.id);
      this.articles.update((list) => list.filter((x) => x.id !== a.id));
      if (this.editingId() === a.id) this.resetForm();
      const msg = 'تم حذف الخبر.';
      this.notice.set(msg);
      this.toast.success('تم الحذف', msg);
    } catch (err) {
      const msg = errorMessage(err);
      this.error.set(msg);
      this.toast.error('تعذر الحذف', msg);
    } finally {
      this.saving.set(false);
    }
  }
}
