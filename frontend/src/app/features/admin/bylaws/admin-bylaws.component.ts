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
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#323A89]">قاعدة معرفة المساعد الذكي</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#0b0e1d] sm:text-3xl">فهرس اللوائح للمساعد الذكي</h1>
        <p class="mt-1 text-sm text-[#666666]">يجيب المساعد فقط من هذه اللوائح. أعد الفهرسة بعد أي تعديل على ملفات اللوائح.</p>
      </div>
      <button
        type="button"
        (click)="reindex()"
        [disabled]="reindexing() || loading() || aiDisabled()"
        class="inline-flex items-center gap-2 rounded-xl bg-[#0b0e1d] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#323A89] disabled:opacity-60"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" [class.animate-spin]="reindexing()" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></svg>
        {{ reindexing() ? 'جارٍ إعادة الفهرسة…' : 'إعادة فهرسة اللوائح' }}
      </button>
    </header>

    <div aria-live="polite">
      @if (notice()) {
        <p class="mt-4 rounded-xl border border-[#323A89]/20 bg-[#323A89]/8 px-4 py-3 text-sm font-semibold text-[#323A89]">{{ notice() }}</p>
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
      <article class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
        <h2 class="text-xs font-bold text-[#666666]">ملفات اللوائح</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[#0b0e1d]">{{ num(bylaws().length) }}</p>
      </article>
      <article class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-5">
        <h2 class="text-xs font-bold text-[#666666]">المواد المفهرسة</h2>
        <p class="mt-2 text-3xl font-extrabold tabular-nums text-[#323A89]">{{ num(totalArticles()) }}</p>
      </article>
    </section>

    <section class="mt-6 rounded-2xl border border-[#e5e7eb] bg-white p-6">
      <h2 class="text-base font-extrabold text-[#0b0e1d]">اللوائح المفهرسة</h2>
      <ul class="mt-4 space-y-2.5">
        @for (b of bylaws(); track b.file) {
          <li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f0f2f7] bg-[#f8f9fa]/80 px-4 py-3">
            <span class="min-w-0">
              <span class="block font-bold text-[#0b0e1d]">{{ b.title }}</span>
              <span class="font-mono text-xs text-[#666666]" dir="ltr">{{ b.file }}</span>
            </span>
            <span class="rounded-md px-2.5 py-1 text-xs font-bold" [class]="b.articles > 0 ? 'bg-[#012f18]/10 text-[#012f18]' : 'bg-red-100 text-red-800'">
              {{ b.articles > 0 ? num(b.articles) + ' مادة' : 'لا توجد مواد — راجع تنسيق العناوين' }}
            </span>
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
