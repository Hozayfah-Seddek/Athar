import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime, num } from '../admin-format';
import { BylawSummary } from '../admin.models';

/** /admin/bylaws — what the AI assistant knows (RAG index) and a one-click reindex after bylaw edits. */
@Component({
  selector: 'athar-admin-bylaws',
  standalone: true,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">فهرس اللوائح للمساعد الذكي</h1>
        <p class="mt-1 text-sm text-slate-600">يجيب المساعد فقط من هذه اللوائح. أعد الفهرسة بعد أي تعديل على ملفات اللوائح.</p>
      </div>
      <button
        type="button"
        (click)="reindex()"
        [disabled]="reindexing() || loading() || aiDisabled()"
        class="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" [class.animate-spin]="reindexing()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ reindexing() ? 'جارٍ إعادة الفهرسة…' : 'إعادة فهرسة اللوائح' }}
      </button>
    </header>

    <div aria-live="polite">
      @if (notice()) {
        <p class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">{{ notice() }}</p>
      }
    </div>
    @if (aiDisabled()) {
      <p role="alert" class="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
        المساعد الذكي غير مفعّل على هذا الخادم (ATHAR_AI_ENABLED=false)، لذلك لا يوجد فهرس لوائح.
      </p>
    } @else if (error()) {
      <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ error() }}</p>
    }

    <section class="mt-6 grid gap-4 sm:grid-cols-2" aria-label="ملخص الفهرس">
      <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 class="text-xs font-semibold text-slate-500">ملفات اللوائح</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-slate-900">{{ num(bylaws().length) }}</p>
      </article>
      <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 class="text-xs font-semibold text-slate-500">المواد المفهرسة</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-emerald-700">{{ num(totalArticles()) }}</p>
      </article>
    </section>

    <section class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 class="text-lg font-bold text-slate-900">اللوائح المفهرسة</h2>
      <ul class="mt-4 space-y-2">
        @for (b of bylaws(); track b.file) {
          <li class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <span class="min-w-0">
              <span class="block font-bold text-slate-900">{{ b.title }}</span>
              <span class="font-mono text-xs text-slate-500" dir="ltr">{{ b.file }}</span>
            </span>
            <span class="rounded-md px-2.5 py-1 text-xs font-semibold" [class]="b.articles > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'">
              {{ b.articles > 0 ? num(b.articles) + ' مادة' : 'لا توجد مواد — راجع تنسيق العناوين' }}
            </span>
          </li>
        } @empty {
          <li class="text-sm text-slate-500">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد لوائح في الفهرس.' }}</li>
        }
      </ul>
      <p class="mt-4 text-xs text-slate-500">
        تنسيق الملف: عنوان اللائحة بسطر <span class="font-mono" dir="ltr"># العنوان</span> ثم كل مادة بسطر
        <span class="font-mono" dir="ltr">## المادة 1: العنوان</span>.
        @if (lastReindex()) { آخر إعادة فهرسة: {{ dateTime(lastReindex()) }}. }
      </p>
    </section>
  `,
})
export class AdminBylawsComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  protected readonly bylaws = signal<BylawSummary[]>([]);
  protected readonly totalArticles = computed(() => this.bylaws().reduce((sum, b) => sum + b.articles, 0));
  protected readonly loading = signal(false);
  protected readonly reindexing = signal(false);
  protected readonly aiDisabled = signal(false);
  protected readonly lastReindex = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly num = num;
  protected readonly dateTime = dateTime;

  ngOnInit(): void {
    void this.load();
  }

  protected async reindex(): Promise<void> {
    this.reindexing.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.reindexBylaws();
      this.lastReindex.set(new Date().toISOString());
      // Only announce counts that were actually re-read after the reindex.
      if (await this.load()) {
        this.notice.set(`تمت إعادة الفهرسة: ${num(this.totalArticles())} مادة من ${num(this.bylaws().length)} لائحة.`);
      } else {
        this.notice.set('تمت إعادة الفهرسة، لكن تعذر تحديث القائمة. حدّث الصفحة لرؤية الأعداد الجديدة.');
      }
    } catch (e) {
      this.error.set(errorMessage(e));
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
      // AI beans do not exist when athar.ai.enabled=false, so the endpoint is simply missing.
      if (e instanceof HttpErrorResponse && e.status === 404) this.aiDisabled.set(true);
      else this.error.set(errorMessage(e));
      return false;
    } finally {
      this.loading.set(false);
    }
  }
}
