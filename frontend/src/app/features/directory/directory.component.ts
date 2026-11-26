import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DirectoryEntry } from '../../core/models/athar.models';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'athar-directory',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 sm:px-2">
          <div>
            <span class="cxa-eyebrow">مجتمع أثر المهني</span>
            <h1 class="mt-3 text-3xl font-extrabold text-white sm:text-4xl">دليل أعضاء تجربة العميل</h1>
            <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
              خبراء وممارسو تجربة العميل الموافقون على مشاركة ملفاتهم المهنية في الدليل العام.
            </p>
          </div>
          <a
            [routerLink]="auth.isLoggedIn() ? '/directory/me' : '/login'"
            [queryParams]="auth.isLoggedIn() ? null : { returnUrl: '/directory/me' }"
            class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#0b0e1d] shadow-sm transition hover:bg-white/90"
          >
            تحديث ملفي في الدليل
          </a>
        </div>
      </div>

      <section class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        @if (allSpecialties().length > 0) {
          <div class="flex flex-wrap gap-2" role="group" aria-label="تصفية حسب التخصص">
            <button
              type="button"
              (click)="selectedSpecialty.set(null)"
              class="rounded-full border px-4 py-1.5 text-xs font-semibold transition"
              [class]="selectedSpecialty() === null ? 'border-[#323A89] bg-[#323A89] text-white' : 'border-[#e5e7eb] bg-white text-[#0b0e1d] hover:border-[#323A89]'"
            >
              الكل ({{ entries().length }})
            </button>
            @for (spec of allSpecialties(); track spec) {
              <button
                type="button"
                (click)="selectedSpecialty.set(spec)"
                class="rounded-full border px-4 py-1.5 text-xs font-semibold transition"
                [class]="selectedSpecialty() === spec ? 'border-[#323A89] bg-[#323A89] text-white' : 'border-[#e5e7eb] bg-white text-[#0b0e1d] hover:border-[#323A89]'"
              >
                {{ spec }}
              </button>
            }
          </div>
        }

        @if (error()) {
          <p role="alert" class="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">{{ error() }}</p>
        }

        @if (loading()) {
          <div class="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            @for (i of [1, 2, 3]; track i) {
              <div class="h-48 animate-pulse rounded-2xl bg-slate-200/70"></div>
            }
          </div>
        } @else {
          <div class="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (entry of filtered(); track entry.fullNameAr + entry.tierNameAr) {
              <article class="flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <h2 class="text-lg font-bold text-[#0b0e1d]">{{ entry.fullNameAr }}</h2>
                      @if (entry.fullNameEn) {
                        <p class="text-xs text-[#666666]" dir="ltr">{{ entry.fullNameEn }}</p>
                      }
                    </div>
                    <span class="rounded-full bg-[#323A89]/10 px-3 py-1 text-xs font-bold text-[#323A89]">
                      {{ entry.tierNameAr }}
                    </span>
                  </div>

                  @if (entry.bioAr) {
                    <p class="mt-3 text-sm leading-relaxed text-[#666666]">{{ entry.bioAr }}</p>
                  }

                  @if (entry.specialties.length > 0) {
                    <ul class="mt-4 flex flex-wrap gap-1.5" aria-label="التخصصات">
                      @for (s of entry.specialties; track s) {
                        <li class="rounded-full border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-0.5 text-xs font-medium text-[#333333]">
                          {{ s }}
                        </li>
                      }
                    </ul>
                  }
                </div>

                @if (entry.speakerAvailable) {
                  <p class="mt-4 border-t border-gray-100 pt-3 text-xs font-semibold text-[#012f18]">
                    ● متاح كمتحدث في فعاليات الجمعية
                  </p>
                }
              </article>
            } @empty {
              <div class="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                لا توجد ملفات منشورة مطابقة حالياً.
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class DirectoryComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly entries = signal<DirectoryEntry[]>([]);
  protected readonly selectedSpecialty = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly allSpecialties = computed(() => {
    const set = new Set<string>();
    for (const e of this.entries()) {
      for (const s of e.specialties) set.add(s);
    }
    return Array.from(set);
  });

  protected readonly filtered = computed(() => {
    const spec = this.selectedSpecialty();
    if (!spec) return this.entries();
    return this.entries().filter((e) => e.specialties.includes(spec));
  });

  async ngOnInit(): Promise<void> {
    try {
      this.entries.set(await firstValueFrom(this.api.getDirectory()));
    } catch {
      this.error.set('تعذر تحميل دليل الأعضاء حالياً.');
    } finally {
      this.loading.set(false);
    }
  }
}
