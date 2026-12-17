import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../../core/services/toast.service';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime, num } from '../admin-format';
import { BylawSummary } from '../admin.models';

function formatArticles(n: number): string {
  if (n === 0) return 'لا توجد مواد — راجع تنسيق العناوين';
  if (n === 1) return 'مادة واحدة';
  if (n === 2) return 'مادتان';
  if (n >= 3 && n <= 10) return `${num(n)} مواد`;
  return `${num(n)} مادة`;
}

function formatBylaws(n: number): string {
  if (n === 1) return 'لائحة واحدة';
  if (n === 2) return 'لائحتين';
  if (n >= 3 && n <= 10) return `${num(n)} لوائح`;
  return `${num(n)} لائحة`;
}

/** /admin/bylaws — what the AI assistant knows (RAG index), staff Markdown editor, and one-click reindex. */
@Component({
  selector: 'athar-admin-bylaws',
  standalone: true,
  imports: [FormsModule],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#3D3D96]">قاعدة معرفة المساعد الذكي</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">فهرس اللوائح للمساعد الذكي</h1>
        <p class="mt-1 text-sm text-[#666666]">يجيب المساعد فقط من هذه اللوائح. اضغط على أي لائحة لتعديل محتواها وإعادة الفهرسة تلقائياً.</p>
      </div>
      <button
        type="button"
        (click)="reindex()"
        [disabled]="reindexing() || loading() || aiDisabled()"
        class="inline-flex items-center gap-2 rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" [class.animate-spin]="reindexing()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ reindexing() ? 'جارٍ إعادة الفهرسة…' : 'إعادة فهرسة اللوائح' }}
      </button>
    </header>

    <div aria-live="polite">
      @if (notice()) {
        <p class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
      }
    </div>
    @if (aiDisabled()) {
      <p role="alert" class="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
        المساعد الذكي غير مفعّل على هذا الخادم (ATHAR_AI_ENABLED=false)، لذلك لا يوجد فهرس لوائح.
      </p>
    } @else if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <section class="mt-6 grid gap-4 sm:grid-cols-2" aria-label="ملخص الفهرس">
      <article class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
        <h2 class="text-xs font-bold text-[#666666]">ملفات اللوائح</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[#23224E]">{{ num(bylaws().length) }}</p>
      </article>
      <article class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
        <h2 class="text-xs font-bold text-[#666666]">المواد المفهرسة</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[#3D3D96]">{{ num(totalArticles()) }}</p>
      </article>
    </section>

    <section class="mt-6 rounded-2xl border border-[#e5e7eb] bg-white p-6">
      <h2 class="text-base font-extrabold text-[#23224E]">اللوائح المفهرسة</h2>
      <ul class="mt-4 space-y-2.5">
        @for (b of bylaws(); track b.file) {
          <li>
            <button
              type="button"
              (click)="openEditor(b)"
              [disabled]="loadingEditor()"
              class="group flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f0f2f7] bg-[#f8f9fa]/80 px-4 py-3.5 text-start transition hover:border-[#3D3D96]/40 hover:bg-white disabled:opacity-60"
            >
              <span class="min-w-0">
                <span class="block font-bold text-[#23224E]">{{ b.title }}</span>
                <span class="font-mono text-xs text-[#666666]" dir="ltr">{{ b.file }}</span>
              </span>
              <span class="flex items-center gap-2.5">
                <span class="rounded-md px-2.5 py-1 text-xs font-bold" [class]="b.articles > 0 ? 'bg-[#1E7A4D]/10 text-[#1E7A4D]' : 'bg-red-100 text-red-800'">
                  {{ formatArticles(b.articles) }}
                </span>
                <span class="rounded-xl border border-[#e5e7eb] bg-white px-3 py-1 text-xs font-bold text-[#23224E] transition group-hover:border-[#3D3D96]/40 group-hover:bg-[#f4f6fb]">
                  تعديل
                </span>
              </span>
            </button>
          </li>
        } @empty {
          <li class="text-sm text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد لوائح في الفهرس.' }}</li>
        }
      </ul>
      <p class="mt-4 text-xs text-[#666666]">
        تنسيق الملف: عنوان اللائحة بسطر <span class="font-mono" dir="ltr"># العنوان</span> ثم كل مادة بسطر
        <span class="font-mono" dir="ltr">## المادة 1: العنوان</span>.
        @if (lastReindex()) { آخر إعادة فهرسة: {{ dateTime(lastReindex()) }}. }
      </p>
    </section>

    <dialog #editDialog closedby="any" aria-labelledby="bylaw-edit-title" (close)="onEditorClosed()" class="m-auto w-full max-w-3xl rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (editing(); as doc) {
        <form (submit)="saveEditor($event)" class="p-6">
          <div class="flex items-start justify-between gap-4 border-b border-[#f0f2f7] pb-4">
            <div>
              <h2 id="bylaw-edit-title" class="text-lg font-extrabold text-[#23224E]">تعديل {{ doc.title }}</h2>
              <p class="mt-0.5 font-mono text-xs text-[#666666]" dir="ltr">{{ doc.file }}</p>
            </div>
            <button type="button" (click)="editDialog.close()" aria-label="إغلاق" class="rounded-xl px-2.5 py-1 text-[#666666] hover:bg-[#f4f6fb]">✕</button>
          </div>

          <div class="mt-4">
            <label for="bylaw-markdown" class="block text-xs font-bold text-[#23224E]">محتوى اللائحة (Markdown)</label>
            <textarea
              id="bylaw-markdown"
              name="content"
              rows="14"
              required
              [(ngModel)]="editorContent"
              class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] bg-[#f4f6fb] p-3.5 text-sm leading-relaxed text-[#23224E]"
            ></textarea>
            <p class="mt-1.5 text-xs text-[#666666]">استخدم <span class="font-mono" dir="ltr"># العنوان</span> للائحة و<span class="font-mono" dir="ltr">## المادة N: ...</span> لكل مادة.</p>
          </div>

          @if (editError()) {
            <p role="alert" class="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">{{ editError() }}</p>
          }

          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" (click)="editDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#23224E] hover:bg-[#f4f6fb]">إلغاء</button>
            <button type="submit" [disabled]="saving()" class="rounded-xl bg-[#23224E] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-60">
              {{ saving() ? 'جارٍ الحفظ والفهرسة…' : 'حفظ وإعادة الفهرسة' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class AdminBylawsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');

  protected readonly bylaws = signal<BylawSummary[]>([]);
  protected readonly totalArticles = computed(() => this.bylaws().reduce((sum, b) => sum + b.articles, 0));
  protected readonly loading = signal(false);
  protected readonly loadingEditor = signal(false);
  protected readonly reindexing = signal(false);
  protected readonly saving = signal(false);
  protected readonly aiDisabled = signal(false);
  protected readonly lastReindex = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly editing = signal<{ file: string; title: string } | null>(null);
  protected editorContent = '';
  private editSession = 0;

  protected readonly num = num;
  protected readonly dateTime = dateTime;
  protected readonly formatArticles = formatArticles;

  ngOnInit(): void {
    void this.load();
  }

  protected async openEditor(b: BylawSummary): Promise<void> {
    const session = ++this.editSession;
    this.loadingEditor.set(true);
    this.error.set(null);
    this.editError.set(null);
    try {
      const doc = await this.api.bylawContent(b.file);
      if (session !== this.editSession) return;
      this.editing.set({ file: doc.file, title: doc.title });
      this.editorContent = doc.content;
      this.editDialog().nativeElement.showModal();
    } catch (e) {
      if (session === this.editSession) this.error.set(errorMessage(e));
    } finally {
      if (session === this.editSession) this.loadingEditor.set(false);
    }
  }

  protected onEditorClosed(): void {
    this.editSession++;
    this.editing.set(null);
    this.editError.set(null);
  }

  protected async saveEditor(event: Event): Promise<void> {
    event.preventDefault();
    const doc = this.editing();
    if (!doc || this.saving()) return;
    const trimmed = this.editorContent.trim();
    if (!trimmed) {
      this.editError.set('لا يمكن حفظ محتوى فارغ.');
      return;
    }
    const session = this.editSession;
    this.saving.set(true);
    this.editError.set(null);
    try {
      const updated = await this.api.updateBylaw(doc.file, trimmed);
      if (updated.indexed) {
        this.lastReindex.set(new Date().toISOString());
      }
      if (session === this.editSession) {
        this.editDialog().nativeElement.close();
      }
      await this.load();
      if (updated.indexed && updated.persisted) {
        const msg = `تم تحديث «${updated.title}» (${formatArticles(updated.articles)}) وإعادة فهرسة المساعد الذكي.`;
        this.notice.set(msg);
        this.toast.success('تم التحديث', msg);
      } else if (updated.indexed && !updated.persisted) {
        const msg = `تم تحديث «${updated.title}» (${formatArticles(updated.articles)}) وإعادة فهرسته في الذاكرة فقط — لن يُحفظ التعديل بعد إعادة تشغيل الخادم.`;
        this.notice.set(msg);
        this.toast.warning('حفظ مؤقت', msg);
      } else {
        const msg = `تم حفظ تعديل «${updated.title}»${updated.persisted ? '' : ' في الذاكرة فقط (لن يستمر بعد إعادة التشغيل)'} ولكن تعذّرت إعادة الفهرسة حالياً. اضغط «إعادة فهرسة اللوائح» لإعادة المحاولة.`;
        this.error.set(msg);
        this.toast.warning('تعذّرت الفهرسة', msg);
      }
    } catch (e) {
      const msg = errorMessage(e);
      if (session === this.editSession) {
        this.editError.set(msg);
      } else {
        this.error.set(msg);
      }
      this.toast.error('تعذر الحفظ', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected async reindex(): Promise<void> {
    this.reindexing.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const res = await this.api.reindexBylaws();
      const refreshed = await this.load();
      if (!res?.indexed) {
        const msg = 'تعذّرت فهرسة اللوائح في قاعدة المتجهات حالياً. تحقق من إعدادات المساعد الذكي ثم أعد المحاولة.';
        this.error.set(msg);
        this.toast.error('تعذّرت الفهرسة', msg);
        return;
      }
      this.lastReindex.set(new Date().toISOString());
      if (refreshed) {
        const msg = `تمت إعادة الفهرسة: ${formatArticles(this.totalArticles())} من ${formatBylaws(this.bylaws().length)}.`;
        this.notice.set(msg);
        this.toast.success('تمت إعادة الفهرسة', msg);
      } else {
        const msg = 'تمت إعادة الفهرسة، لكن تعذر تحديث القائمة. حدّث الصفحة لرؤية الأعداد الجديدة.';
        this.notice.set(msg);
        this.toast.warning('تمت إعادة الفهرسة', msg);
      }
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذّرت الفهرسة', msg);
    } finally {
      this.reindexing.set(false);
    }
  }

  /** Returns true when the list was refreshed. */
  private async load(): Promise<boolean> {
    this.loading.set(true);
    try {
      this.bylaws.set(await this.api.bylaws());
      this.aiDisabled.set(false);
      return true;
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) this.aiDisabled.set(true);
      else this.error.set(errorMessage(e));
      return false;
    } finally {
      this.loading.set(false);
    }
  }
}
