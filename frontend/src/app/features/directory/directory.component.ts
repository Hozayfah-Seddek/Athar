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
    <section class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span class="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            مجتمع أثر
          </span>
          <h1 class="mt-2 text-3xl font-extrabold text-slate-900">دليل أعضاء تجربة العميل</h1>
          <p class="mt-1 text-sm text-slate-600">
            خبراء وممارسو تجربة العميل الموافقون على مشاركة ملفاتهم المهنية في الدليل العام.
          </p>
        </div>
        <a
          [routerLink]="auth.isLoggedIn() ? '/directory/me' : '/login'"
          [queryParams]="auth.isLoggedIn() ? null : { returnUrl: '/directory/me' }"
          class="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
        >
          تحديث ملفي في الدليل
        </a>
      </header>

      @if (allSpecialties().length > 0) {
        <div class="mt-6 flex flex-wrap gap-2" role="group" aria-label="تصفية حسب التخصص">
          <button
            type="button"
            (click)="selectedSpecialty.set(null)"
            class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
            [class]="selectedSpecialty() === null ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'"
          >
            الكل ({{ entries().length }})
          </button>
          @for (spec of allSpecialties(); track spec) {
            <button
              type="button"
              (click)="selectedSpecialty.set(spec)"
              class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
              [class]="selectedSpecialty() === spec ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'"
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
        <div class="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          @for (i of [1, 2, 3]; track i) {
            <div class="h-44 animate-pulse rounded-2xl bg-slate-200/70"></div>
          }
        </div>
      } @else {
        <div class="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          @for (entry of filtered(); track entry.fullNameAr + entry.tierNameAr) {
            <article class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <h2 class="text-lg font-bold text-slate-900">{{ entry.fullNameAr }}</h2>
                    @if (entry.fullNameEn) {
                      <p class="text-xs text-slate-500" dir="ltr">{{ entry.fullNameEn }}</p>
                    }
                  </div>
                  <span class="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    {{ entry.tierNameAr }}
                  </span>
                </div>

                @if (entry.bioAr) {
                  <p class="mt-3 text-sm leading-relaxed text-slate-600">{{ entry.bioAr }}</p>
                }

                @if (entry.specialties.length > 0) {
                  <ul class="mt-4 flex flex-wrap gap-1.5" aria-label="التخصصات">
                    @for (s of entry.specialties; track s) {
                      <li class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {{ s }}
                      </li>
                    }
                  </ul>
                }
              </div>

              @if (entry.speakerAvailable) {
                <p class="mt-4 border-t border-slate-100 pt-3 text-xs font-semibold text-sky-800">
                  ● متاح كمتحدث في فعاليات الجمعية
                </p>
              }
            </article>
          } @empty {
            <div class="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              لا توجد ملفات منشورة مطابقة حالياً.
            </div>
          }
        </div>
      }
    </section>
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
