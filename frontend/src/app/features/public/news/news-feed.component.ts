import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NewsArticle } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { enableDialogLightDismiss } from '../../../shared/utils/dialog-light-dismiss';

interface MarkdownBlock {
  kind: 'heading' | 'bullet' | 'paragraph';
  text: string;
}

function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((line) => {
      if (line.startsWith('## ') || line.startsWith('# ')) {
        return { kind: 'heading' as const, text: line.replace(/^#+\s*/, '') };
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return { kind: 'bullet' as const, text: line.slice(2).trim() };
      }
      return { kind: 'paragraph' as const, text: line };
    });
}

@Component({
  selector: 'athar-news-feed',
  standalone: true,
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto max-w-6xl sm:px-2">
          <h1 class="text-3xl font-extrabold text-white sm:text-4xl">الأخبار والإعلانات</h1>
          <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
            أحدث أخبار جمعية تجربة العميل السعودية، ومواعيد الملتقيات، والمبادرات المهنية.
          </p>
        </div>
      </div>

      <section class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        @if (categories().length > 0) {
          <div class="flex flex-wrap gap-2" role="group" aria-label="تصفية حسب التصنيف">
            <button
              type="button"
              (click)="selectedCategory.set(null)"
              class="inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold transition"
              [class]="selectedCategory() === null ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
            >
              الكل ({{ articles().length }})
            </button>
            @for (cat of categories(); track cat) {
              <button
                type="button"
                (click)="selectedCategory.set(cat)"
                class="inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold transition"
                [class]="selectedCategory() === cat ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
              >
                {{ cat }}
              </button>
            }
          </div>
        }

        @if (loading()) {
          <div class="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            @for (i of [1, 2, 3]; track i) {
              <div class="h-48 ui-skeleton rounded-2xl bg-slate-200/70"></div>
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
            @for (article of filtered(); track article.id) {
              <article class="ui-card ui-reveal flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                <div>
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="rounded-full bg-[#3D3D96]/10 px-3 py-1 font-bold text-[#3D3D96]">{{ article.category }}</span>
                    <span class="text-[#666666]">{{ formatDate(article.publishedAt ?? article.createdAt) }}</span>
                  </div>
                  <h2 class="mt-4 text-lg font-extrabold text-[#23224E]">{{ article.titleAr }}</h2>
                  @if (article.summaryAr) {
                    <p class="mt-2 text-sm leading-relaxed text-[#666666]">{{ article.summaryAr }}</p>
                  }
                </div>
                <div class="mt-5 flex items-center justify-between border-t border-[#f0f2f7] pt-3">
                  <span class="text-xs text-[#666666]">{{ article.authorNameAr }}</span>
                  <button
                    type="button"
                    (click)="openArticle(article)"
                    class="text-xs font-bold text-[#3D3D96] hover:underline"
                  >
                    اقرأ التفاصيل <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
                  </button>
                </div>
              </article>
            } @empty {
              <div class="col-span-full rounded-2xl border border-dashed border-[#dfe3ee] bg-white p-10 text-center text-sm text-[#666666]">
                لا توجد أخبار منشورة حالياً.
              </div>
            }
          </div>
        }
      </section>

      <dialog
        #readerDialog
        closedby="any"
        aria-labelledby="news-dialog-title"
        class="m-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        @if (activeArticle(); as art) {
          <div class="flex items-start justify-between gap-4 border-b border-[#f0f2f7] pb-4">
            <div>
              <span class="rounded-full bg-[#3D3D96]/10 px-3 py-1 text-xs font-bold text-[#3D3D96]">{{ art.category }}</span>
              <h2 id="news-dialog-title" class="mt-3 text-xl font-extrabold text-[#23224E]">{{ art.titleAr }}</h2>
              <p class="mt-1 text-xs text-[#666666]">
                {{ art.authorNameAr }} · {{ formatDate(art.publishedAt ?? art.createdAt) }}
              </p>
            </div>
            <button
              type="button"
              autofocus
              (click)="readerDialog.close()"
              aria-label="إغلاق الخبر"
              class="rounded-lg border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إغلاق
            </button>
          </div>

          <div class="mt-5 space-y-3 text-sm leading-relaxed text-[#23224E]">
            @for (block of parsedBody(); track $index) {
              @if (block.kind === 'heading') {
                <h3 class="pt-2 text-base font-extrabold text-[#23224E]">{{ block.text }}</h3>
              } @else if (block.kind === 'bullet') {
                <p class="ps-4">• {{ block.text }}</p>
              } @else {
                <p class="text-[#414651]">{{ block.text }}</p>
              }
            }
          </div>
        }
      </dialog>
    </div>
  `,
})
export class NewsFeedComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly readerDialog = viewChild<ElementRef<HTMLDialogElement>>('readerDialog');

  protected readonly articles = signal<NewsArticle[]>([]);
  protected readonly activeArticle = signal<NewsArticle | null>(null);
  protected readonly selectedCategory = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly categories = computed(() =>
    Array.from(new Set(this.articles().map((a) => a.category).filter(Boolean))),
  );

  protected readonly filtered = computed(() => {
    const cat = this.selectedCategory();
    if (!cat) return this.articles();
    return this.articles().filter((a) => a.category === cat);
  });

  protected readonly parsedBody = computed(() =>
    parseMarkdownBlocks(this.activeArticle()?.bodyMd ?? ''),
  );

  async ngOnInit(): Promise<void> {
    const el = this.readerDialog()?.nativeElement;
    if (el) {
      const cleanup = enableDialogLightDismiss(el);
      this.destroyRef.onDestroy(cleanup);
    }
    await this.load();
    const slug = this.route.snapshot.paramMap.get('slug');
    if (slug) {
      const fromList = this.articles().find((a) => a.slug === slug);
      if (fromList) {
        this.openArticle(fromList);
      } else {
        try {
          const single = await firstValueFrom(this.api.getPublicNewsBySlug(slug));
          this.openArticle(single);
        } catch {
          this.error.set('لم يتم العثور على المقال المطلوب.');
        }
      }
    }
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.articles.set(await firstValueFrom(this.api.getPublicNews()));
    } catch {
      this.error.set('تعذر تحميل الأخبار والإعلانات.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openArticle(article: NewsArticle): void {
    this.activeArticle.set(article);
    queueMicrotask(() => this.readerDialog()?.nativeElement.showModal());
  }

  protected formatDate(iso: string | null): string {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }
}
