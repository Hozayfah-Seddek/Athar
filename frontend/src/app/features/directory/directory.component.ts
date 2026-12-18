import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CxDomain, DirectoryEntry, OrgDirectoryEntry } from '../../core/models/athar.models';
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
            <h1 class="text-3xl font-extrabold text-white sm:text-4xl">دليل الأعضاء والمنشآت</h1>
            <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
              خبراء وممارسو تجربة العميل والمنشآت المعتمدة الموافقة على مشاركة ملفاتها في الدليل العام.
            </p>
          </div>
          <a
            [routerLink]="auth.isLoggedIn() ? '/directory/me' : '/login'"
            [queryParams]="auth.isLoggedIn() ? null : { returnUrl: '/directory/me' }"
            class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#23224E] shadow-sm transition hover:bg-white/90"
          >
            تحديث ملفي في الدليل
          </a>
        </div>
      </div>

      <section class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        <!-- Segmented Tab Switcher: Members vs Organizations -->
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div role="tablist" aria-label="أقسام الدليل" class="inline-flex rounded-xl border border-[#e5e7eb] bg-white p-1 shadow-xs">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="tab() === 'MEMBERS'"
              (click)="tab.set('MEMBERS')"
              class="min-h-10 rounded-lg px-4 text-sm font-bold transition"
              [class]="tab() === 'MEMBERS' ? 'bg-[#23224E] text-white' : 'text-[#666666] hover:text-[#23224E]'"
            >
              دليل الأعضاء ({{ entries().length }})
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="tab() === 'ORGS'"
              (click)="tab.set('ORGS')"
              class="min-h-10 rounded-lg px-4 text-sm font-bold transition"
              [class]="tab() === 'ORGS' ? 'bg-[#23224E] text-white' : 'text-[#666666] hover:text-[#23224E]'"
            >
              دليل المنشآت ({{ orgs().length }})
            </button>
          </div>
        </div>

        @if (tab() === 'MEMBERS' && allSpecialties().length > 0) {
          <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="تصفية حسب التخصص والمجال">
            <button
              type="button"
              (click)="selectedSpecialty.set(null)"
              class="inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition"
              [class]="selectedSpecialty() === null ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
            >
              الكل ({{ entries().length }})
            </button>
            @for (spec of allSpecialties(); track spec) {
              <button
                type="button"
                (click)="selectedSpecialty.set(spec)"
                class="inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition"
                [class]="selectedSpecialty() === spec ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#e5e7eb] bg-white text-[#23224E] hover:border-[#3D3D96]'"
              >
                {{ spec }}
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
        } @else if (tab() === 'MEMBERS') {
          @if (error()) {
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
              @for (entry of filtered(); track entry.fullNameAr + entry.tierNameAr) {
                <article class="ui-card ui-reveal flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                  <div>
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-3">
                        <span class="inline-grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--cxa-indigo-soft)] text-base font-extrabold text-[var(--cxa-indigo)]" aria-hidden="true">{{ entry.fullNameAr.trim().charAt(0) }}</span>
                      <div class="min-w-0">
                        <h2 class="text-lg font-bold text-[#23224E]">{{ entry.fullNameAr }}</h2>
                        @if (entry.fullNameEn) {
                          <p class="text-xs text-[#666666]" dir="ltr">{{ entry.fullNameEn }}</p>
                        }
                      </div>
                      </div>
                      <span class="rounded-full bg-[#3D3D96]/10 px-3 py-1 text-xs font-bold text-[#3D3D96]">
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
                    <p class="mt-4 border-t border-gray-100 pt-3 text-xs font-semibold text-[#1E7A4D]">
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
        } @else {
          @if (orgsError()) {
            <div role="alert" class="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <span>{{ orgsError() }}</span>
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
              @for (org of orgs(); track org.id) {
                <article class="ui-card ui-reveal flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                  <div>
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-3">
                        <span class="ui-icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18ZM6 12H4a2 2 0 0 0-2 2v8h4M18 9h2a2 2 0 0 1 2 2v11h-4M10 6h4M10 10h4M10 14h4M10 18h4" /></svg></span>
                        <h2 class="text-lg font-bold text-[#23224E]">{{ org.companyName }}</h2>
                      </div>
                      <span class="rounded-full bg-[#1E7A4D]/10 px-3 py-1 text-xs font-bold text-[#1E7A4D]">
                        {{ org.tierNameAr }}
                      </span>
                    </div>

                    @if (org.descriptionAr) {
                      <p class="mt-3 text-sm leading-relaxed text-[#666666]">{{ org.descriptionAr }}</p>
                    }

                    @if (org.productsSummaryAr) {
                      <div class="mt-4 rounded-xl bg-[#f8f9fa] p-3 text-xs text-[#333333]">
                        <p class="font-bold text-[#3D3D96]">منتجات وخدمات الجهة:</p>
                        <p class="mt-1 leading-relaxed">{{ org.productsSummaryAr }}</p>
                      </div>
                    }
                  </div>

                  @if (org.websiteUrl) {
                    <p class="mt-4 border-t border-gray-100 pt-3 text-xs">
                      <a [href]="org.websiteUrl" target="_blank" rel="noopener" dir="ltr" class="font-semibold text-[#3D3D96] hover:underline">
                        {{ org.websiteUrl }} ↗
                      </a>
                    </p>
                  }
                </article>
              } @empty {
                <div class="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  لا توجد منشآت منشورة في الدليل حالياً.
                </div>
              }
            </div>
          }
        }
      </section>
    </div>
  `,
})
export class DirectoryComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly tab = signal<'MEMBERS' | 'ORGS'>('MEMBERS');
  protected readonly entries = signal<DirectoryEntry[]>([]);
  protected readonly orgs = signal<OrgDirectoryEntry[]>([]);
  protected readonly domains = signal<CxDomain[]>([]);
  protected readonly selectedSpecialty = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly orgsError = signal<string | null>(null);
  private didInitSessionSync = false;
  private loadSeq = 0;

  constructor() {
    effect(() => {
      this.auth.sessionVersion();
      if (!this.didInitSessionSync) {
        this.didInitSessionSync = true;
        return;
      }
      untracked(() => {
        void this.load();
      });
    });
  }

  protected readonly allSpecialties = computed(() => {
    const set = new Set<string>();
    for (const d of this.domains()) {
      set.add(d.nameAr);
    }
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

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    this.orgsError.set(null);
    try {
      const [membersRes, orgsRes, domainsRes] = await Promise.allSettled([
        firstValueFrom(this.api.getDirectory()),
        firstValueFrom(this.api.getOrganizationDirectory()),
        firstValueFrom(this.api.getPublicDomains()),
      ]);
      if (seq !== this.loadSeq) return;
      if (membersRes.status === 'fulfilled') {
        this.entries.set(membersRes.value);
      } else {
        this.error.set('تعذر تحميل دليل الأعضاء حالياً.');
      }
      if (orgsRes.status === 'fulfilled') {
        this.orgs.set(orgsRes.value);
      } else {
        this.orgs.set([]);
        this.orgsError.set('تعذر تحميل دليل المنشآت حالياً. يرجى المحاولة مرة أخرى.');
      }
      this.domains.set(domainsRes.status === 'fulfilled' ? domainsRes.value : []);
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
      }
    }
  }
}
