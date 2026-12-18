import { NgTemplateOutlet } from '@angular/common';
import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../../../core/services/toast.service';
import { parseBenefits } from '../../public/tier-comparison/tier-benefits';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { sar, TIER_AUDIENCE, TIER_STATUS, TIER_VISIBILITY } from '../admin-format';
import { AccountType, AdminTier, TierStatus, TierVisibility } from '../admin.models';

interface CreateTierPrefill {
  code: string;
  nameAr: string;
  nameEn: string;
  feeSar: string;
  durationMonths: string;
  audience: AccountType;
  fromAi: boolean;
}

function formText(value: FormDataEntryValue | null, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** SAR typed by staff -> integer halalas sent to the API (never float money on the wire). */
function toHalalas(value: FormDataEntryValue | null): number {
  return Math.round(Number(formText(value, '0').replace(',', '.')) * 100);
}

function toMonths(value: FormDataEntryValue | null): number {
  const n = Math.round(Number(formText(value, '12')));
  return Number.isFinite(n) && n >= 1 ? Math.min(120, n) : 12;
}

/** /admin/tiers (and /admin/tiers/:id to deep-link straight into the editor) — tier pricing, benefits, publish/archive and visibility. */
@Component({
  selector: 'athar-admin-tiers',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#3D3D96]">باقات ورسوم العضوية</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">فئات العضوية</h1>
        <p class="mt-1 text-sm text-[#666666]">تظهر الفئة في صفحة الأسعار العامة فقط إذا كانت «منشورة» و«عامة».</p>
      </div>
      <button type="button" (click)="openCreate()" class="rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96]">+ فئة جديدة</button>
    </header>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    @if (tiers().length === 0) {
      <p class="mt-6 text-sm text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد فئات.' }}</p>
    } @else {
      @if (individualTiers().length > 0) {
        <section class="mt-6" aria-label="عضويات الأفراد">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#23224E]">عضويات الأفراد</h2>
            <span class="rounded-full bg-[#f4f6fb] px-2.5 py-0.5 text-xs font-bold text-[#666666]">{{ individualTiers().length }} فئات</span>
          </div>
          <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            @for (item of individualTiers(); track item.tier.id) {
              <li>
                <ng-container *ngTemplateOutlet="tierCard; context: { $implicit: item }" />
              </li>
            }
          </ul>
        </section>
      }

      @if (companyTiers().length > 0) {
        <section class="mt-8" aria-label="عضويات الجهات والشركات">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#23224E]">عضويات الجهات والشركات</h2>
            <span class="rounded-full bg-[#f4f6fb] px-2.5 py-0.5 text-xs font-bold text-[#666666]">{{ companyTiers().length }} فئات</span>
          </div>
          <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            @for (item of companyTiers(); track item.tier.id) {
              <li>
                <ng-container *ngTemplateOutlet="tierCard; context: { $implicit: item }" />
              </li>
            }
          </ul>
        </section>
      }

      <ng-template #tierCard let-item>
        <button
          type="button"
          (click)="openEdit(item.tier)"
          [disabled]="saving()"
          class="group flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-white text-start transition hover:border-[#3D3D96]/50 hover:shadow-md disabled:opacity-50"
          [class]="isLive(item.tier) ? 'border-[#3D3D96]/25' : 'border-[#e5e7eb]'"
        >
          <div class="h-1.5 w-full" [style.background]="tierAccent(item.tier.code)" aria-hidden="true"></div>
          <div class="flex flex-1 flex-col p-5">
            <div class="flex w-full items-start justify-between gap-3">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-lg font-extrabold text-[#23224E]">{{ item.tier.nameAr }}</h3>
                  <span class="rounded-md bg-[#f4f6fb] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#666666]" dir="ltr">{{ item.tier.code }}</span>
                </div>
                <p class="mt-0.5 text-xs text-[#666666]" dir="ltr">{{ item.tier.nameEn }}</p>
              </div>
              <span class="shrink-0 rounded-md px-2.5 py-0.5 text-xs font-bold" [class]="tierStatus(item.tier).tone">{{ tierStatus(item.tier).label }}</span>
            </div>

            <div class="mt-4 flex items-baseline gap-1.5 border-b border-[#f0f2f7] pb-4 tabular-nums">
              @if (item.tier.annualFeeHalalas === 0) {
                <span class="text-2xl font-extrabold text-[#23224E]">مجانية</span>
              } @else {
                <span class="text-2xl font-extrabold text-[#23224E]" dir="ltr">{{ sar(item.tier.annualFeeHalalas) }}</span>
                <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="h-4 w-auto self-center" />
                <span class="text-xs font-medium text-[#666666]">/ {{ item.tier.durationMonths ?? 12 }} شهراً</span>
              }
            </div>

            @if (item.benefits.length > 0) {
              <ul class="mt-4 flex-1 space-y-2 text-xs leading-relaxed text-[#414651]">
                @for (b of item.benefits.slice(0, 4); track $index) {
                  <li class="flex items-start gap-2">
                    <span class="mt-0.5 font-bold text-[#1E7A4D]" aria-hidden="true">✓</span>
                    <span>{{ b }}</span>
                  </li>
                }
                @if (item.benefits.length > 4) {
                  <li class="text-[11px] font-semibold text-[#3D3D96]">+ {{ item.benefits.length - 4 }} مزايا أخرى</li>
                }
              </ul>
            } @else {
              <p class="mt-4 flex-1 text-xs text-[#666666]">لم تُضف مزايا بعد.</p>
            }

            <div class="mt-5 flex w-full items-center justify-between gap-3 border-t border-[#f0f2f7] pt-3.5">
              <span class="text-xs font-bold" [class]="isLive(item.tier) ? 'text-[#1E7A4D]' : 'text-[#666666]'">
                {{ isLive(item.tier) ? '● ظاهرة للعموم' : '○ ' + tierVisibility(item.tier) + ' - غير ظاهرة' }}
              </span>
              <span class="rounded-xl border border-[#e5e7eb] px-3.5 py-1.5 text-xs font-bold text-[#23224E] transition group-hover:border-[#3D3D96]/40 group-hover:bg-[#f4f6fb]">تحرير</span>
            </div>
          </div>
        </button>
      </ng-template>

      @if (archivedTiers().length > 0) {
        <details class="group mt-8 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70 p-4">
          <summary class="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-[#666666] select-none [&::-webkit-details-marker]:hidden">
            <span>الفئات المؤرشفة ({{ archivedTiers().length }})</span>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="text-[#666666] transition-transform duration-300 group-open:rotate-180"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <ul class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            @for (t of archivedTiers(); track t.id) {
              <li>
                <button
                  type="button"
                  (click)="openEdit(t)"
                  [disabled]="saving()"
                  class="group flex h-full w-full flex-col rounded-2xl border border-[#e5e7eb] bg-white/80 p-4 text-start opacity-85 transition hover:border-[#3D3D96]/40 hover:opacity-100 disabled:opacity-50"
                >
                  <div class="flex w-full items-start justify-between gap-3">
                    <div>
                      <h3 class="text-base font-extrabold text-[#23224E]">{{ t.nameAr }}</h3>
                      <p class="mt-0.5 font-mono text-[11px] text-[#666666]" dir="ltr">{{ t.code }}</p>
                    </div>
                    <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" [class]="TIER_STATUS[t.status].tone">{{ TIER_STATUS[t.status].label }}</span>
                  </div>
                  <div class="mt-3 flex w-full items-center justify-between border-t border-[#f0f2f7] pt-3 text-xs">
                    <span class="font-bold tabular-nums text-[#23224E]" dir="ltr">{{ sar(t.annualFeeHalalas) }} ر.س</span>
                    <span class="font-bold text-[#3D3D96] group-hover:underline">تحرير <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg></span>
                  </div>
                </button>
              </li>
            }
          </ul>
        </details>
      }
    }

    <!-- Edit dialog -->
    <dialog #editDialog closedby="any" aria-labelledby="tier-edit-title" (close)="onEditClosed()" class="m-auto w-full max-w-2xl rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (editing(); as t) {
        <form (submit)="save($event, t)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <h1 id="tier-edit-title" class="text-xl font-extrabold text-[#23224E]">تحرير الفئة <span class="font-mono text-base text-[#666666]" dir="ltr">{{ t.code }}</span></h1>
            <button type="button" (click)="editDialog.close()" class="rounded-xl px-2.5 py-1 text-[#666666] hover:bg-[#f4f6fb]" aria-label="إغلاق">✕</button>
          </div>
          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label for="t-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
              <input id="t-name-ar" name="nameAr" required maxlength="120" [value]="t.nameAr" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
              <span class="error-msg">الاسم بالعربية مطلوب.</span>
            </div>
            <div>
              <label for="t-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
              <input id="t-name-en" name="nameEn" required maxlength="120" dir="ltr" [value]="t.nameEn" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
              <span class="error-msg">الاسم بالإنجليزية مطلوب.</span>
            </div>
            <div>
              <label for="t-fee" class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <span>رسوم الاشتراك (لمدة {{ t.durationMonths ?? 12 }} شهراً)</span>
                <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-3.5 w-auto" />
              </label>
              <p id="t-fee-hint" class="text-xs text-slate-500">اكتب 0 للفئة المجانية. تُحفظ داخلياً بالهللة.</p>
              <input id="t-fee" name="feeSar" type="number" inputmode="decimal" min="0" step="0.01" required [value]="t.annualFeeHalalas / 100" aria-describedby="t-fee-hint" class="mt-1 w-full rounded-xl border border-slate-300 px-3" dir="ltr" />
              <span class="error-msg">أدخل مبلغاً صحيحاً (0 أو أكثر).</span>
            </div>
            <div>
              <label for="t-duration" class="block text-sm font-semibold text-slate-800">المدة (بالأشهر)</label>
              <p class="text-xs text-slate-500">الافتراضي 12 شهراً (سنة ميلادية).</p>
              <input id="t-duration" name="durationMonths" type="number" min="1" max="120" required [value]="t.durationMonths ?? 12" class="mt-1 w-full rounded-xl border border-slate-300 px-3" dir="ltr" />
              <span class="error-msg">أدخل مدة بين 1 و 120 شهراً.</span>
            </div>
            <fieldset>
              <legend class="text-sm font-semibold text-slate-800">الجمهور المستهدف</legend>
              <div class="mt-2 flex flex-wrap gap-4">
                @for (a of audiences; track a) {
                  <label class="flex items-center gap-2 text-sm"><input type="radio" name="audience" [value]="a" [checked]="t.audience === a" class="h-4 w-4 accent-emerald-700" /> {{ TIER_AUDIENCE[a] }}</label>
                }
              </div>
            </fieldset>
            <fieldset>
              <legend class="text-sm font-semibold text-slate-800">حالة النشر</legend>
              <div class="mt-2 space-y-2">
                @for (s of statuses; track s) {
                  <label class="flex items-center gap-2 text-sm"><input type="radio" name="status" [value]="s" [checked]="t.status === s" class="h-4 w-4 accent-emerald-700" /> {{ TIER_STATUS[s].label }}</label>
                }
              </div>
            </fieldset>
            <fieldset>
              <legend class="text-sm font-semibold text-slate-800">الظهور</legend>
              <div class="mt-2 space-y-2">
                @for (v of visibilities; track v) {
                  <label class="flex items-center gap-2 text-sm"><input type="radio" name="visibility" [value]="v" [checked]="t.visibility === v" class="h-4 w-4 accent-emerald-700" /> {{ TIER_VISIBILITY[v] }}</label>
                }
              </div>
            </fieldset>
            <div class="sm:col-span-2">
              <label for="t-benefits" class="block text-sm font-semibold text-slate-800">المزايا</label>
              <p class="text-xs text-slate-500">افصل بين المزايا بفاصلة «،» لتظهر كنقاط في صفحة الأسعار.</p>
              <textarea id="t-benefits" name="benefitsAr" rows="3" maxlength="2000" [value]="t.benefitsAr ?? ''" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"></textarea>
            </div>
            <div class="sm:col-span-2">
              <label for="t-bg" class="block text-sm font-semibold text-slate-800">خلفية البطاقة (اختياري)</label>
              <p class="text-xs text-slate-500">PNG أو JPG أو WebP · الأبعاد المثالية: <strong dir="ltr">324×516</strong> بكسل (أو <strong dir="ltr">648×1032</strong> لدقة عالية، نسبة 5:8 عمودية) · الحد الأقصى 1 ميجابايت.</p>
              <div class="mt-2 flex flex-wrap items-center gap-3">
                @if (editCardBg(); as bg) {
                  <img [src]="bg" alt="معاينة خلفية البطاقة" class="h-20 w-[50px] shrink-0 rounded-lg border border-slate-200 object-cover shadow-xs" />
                }
                <input id="t-bg" type="file" accept="image/png,image/jpeg,image/webp" (change)="onBgFileSelected($event, 'edit')" class="block min-w-0 flex-1 text-xs text-slate-600 file:me-3 file:rounded-lg file:border-0 file:bg-[#EDEDF7] file:px-3 file:py-2 file:text-xs file:font-bold file:text-[#23224E] hover:file:bg-[#DEDEF2]" />
                @if (editCardBg()) {
                  <button type="button" (click)="clearBg('edit')" class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">إزالة</button>
                }
              </div>
              @if (editCardBgMeta(); as meta) {
                <p class="mt-1 text-xs text-slate-500" dir="ltr">{{ meta }}</p>
              }
            </div>
          </div>
          @if (editError()) {
            <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ editError() }}</p>
          }
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" (click)="editDialog.close()" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">إلغاء</button>
            <button type="submit" [disabled]="saving()" class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{{ saving() ? 'جارٍ الحفظ…' : 'حفظ التعديلات' }}</button>
          </div>
        </form>
      }
    </dialog>

    <!-- Create dialog -->
    <dialog #createDialog closedby="any" (close)="onCreateClosed()" class="m-auto w-full max-w-lg rounded-2xl p-0 shadow-xl">
      @if (createPrefill(); as prefill) {
        <form (submit)="create($event)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <h2 class="text-xl font-bold text-slate-900">فئة جديدة</h2>
            <button type="button" (click)="createDialog.close()" class="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="إغلاق">✕</button>
          </div>
          <p class="mt-1 text-sm text-slate-600">تُنشأ كمسودة خاصة، ثم تنشرها من «تحرير» بعد المراجعة.</p>
          @if (prefill.fromAi) {
            <p class="mt-3 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-3.5 py-2 text-xs font-semibold text-[#3D3D96]">
              تم تعبئة الحقول من مساعد أثر. راجعها وأكمل أي حقول ناقصة ثم اضغط «إنشاء المسودة».
            </p>
          }
          <div class="mt-5 space-y-4">
            <div>
              <label for="n-code" class="block text-sm font-semibold text-slate-800">رمز الفئة</label>
              <p class="text-xs text-slate-500">أحرف إنجليزية كبيرة وأرقام و _ فقط، مثل CORPORATE</p>
              <input id="n-code" name="code" required pattern="[A-Z][A-Z0-9_]{1,39}" dir="ltr" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" [value]="prefill.code" class="mt-1 w-full rounded-xl border border-slate-300 px-3 font-mono" />
              <span class="error-msg">الرمز يبدأ بحرف كبير ويتكون من 2 إلى 40 حرفاً.</span>
            </div>
            <div>
              <label for="n-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
              <input id="n-name-ar" name="nameAr" required maxlength="120" [value]="prefill.nameAr" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
              <span class="error-msg">الاسم بالعربية مطلوب.</span>
            </div>
            <div>
              <label for="n-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
              <input id="n-name-en" name="nameEn" required maxlength="120" dir="ltr" [value]="prefill.nameEn" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
              <span class="error-msg">الاسم بالإنجليزية مطلوب.</span>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label for="n-fee" class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <span>رسوم الاشتراك (للمدة المحددة)</span>
                  <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="inline-block h-3.5 w-auto" />
                </label>
                <input id="n-fee" name="feeSar" type="number" inputmode="decimal" min="0" step="0.01" required [value]="prefill.feeSar" dir="ltr" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
                <span class="error-msg">أدخل مبلغاً صحيحاً (0 أو أكثر).</span>
              </div>
              <div>
                <label for="n-duration" class="block text-sm font-semibold text-slate-800">المدة (بالأشهر)</label>
                <input id="n-duration" name="durationMonths" type="number" min="1" max="120" required [value]="prefill.durationMonths" dir="ltr" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
                <span class="error-msg">أدخل مدة بين 1 و 120 شهراً.</span>
              </div>
            </div>
            <fieldset>
              <legend class="text-sm font-semibold text-slate-800">الجمهور المستهدف</legend>
              <div class="mt-2 flex flex-wrap gap-4">
                @for (a of audiences; track a) {
                  <label class="flex items-center gap-2 text-sm"><input type="radio" name="audience" [value]="a" [checked]="a === prefill.audience" class="h-4 w-4 accent-emerald-700" /> {{ TIER_AUDIENCE[a] }}</label>
                }
              </div>
            </fieldset>
            <div>
              <label for="n-bg" class="block text-sm font-semibold text-slate-800">خلفية البطاقة (اختياري)</label>
              <p class="text-xs text-slate-500">PNG أو JPG أو WebP · الأبعاد المثالية: <strong dir="ltr">324×516</strong> بكسل (أو <strong dir="ltr">648×1032</strong> لدقة عالية، نسبة 5:8 عمودية) · الحد الأقصى 1 ميجابايت.</p>
              <div class="mt-2 flex flex-wrap items-center gap-3">
                @if (createCardBg(); as bg) {
                  <img [src]="bg" alt="معاينة خلفية البطاقة" class="h-20 w-[50px] shrink-0 rounded-lg border border-slate-200 object-cover shadow-xs" />
                }
                <input id="n-bg" type="file" accept="image/png,image/jpeg,image/webp" (change)="onBgFileSelected($event, 'create')" class="block min-w-0 flex-1 text-xs text-slate-600 file:me-3 file:rounded-lg file:border-0 file:bg-[#EDEDF7] file:px-3 file:py-2 file:text-xs file:font-bold file:text-[#23224E] hover:file:bg-[#DEDEF2]" />
                @if (createCardBg()) {
                  <button type="button" (click)="clearBg('create')" class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">إزالة</button>
                }
              </div>
              @if (createCardBgMeta(); as meta) {
                <p class="mt-1 text-xs text-slate-500" dir="ltr">{{ meta }}</p>
              }
            </div>
          </div>
          @if (createError()) {
            <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ createError() }}</p>
          }
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" (click)="createDialog.close()" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">إلغاء</button>
            <button type="submit" [disabled]="saving()" class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{{ saving() ? 'جارٍ الإنشاء…' : 'إنشاء المسودة' }}</button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class AdminTiersComponent implements OnInit, AfterViewInit {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');
  private readonly createDialog = viewChild.required<ElementRef<HTMLDialogElement>>('createDialog');

  protected readonly tiers = signal<AdminTier[]>([]);
  protected readonly createCardBg = signal<string | null>(null);
  protected readonly createCardBgMeta = signal<string | null>(null);
  protected readonly editCardBg = signal<string | null>(null);
  protected readonly editCardBgMeta = signal<string | null>(null);
  private editCardBgDirty = false;
  protected readonly individualTiers = computed(() =>
    this.tiers()
      .filter((t) => t.status !== 'ARCHIVED' && t.audience !== 'COMPANY')
      .map((tier) => ({ tier, benefits: parseBenefits(tier.benefitsAr) })),
  );
  protected readonly companyTiers = computed(() =>
    this.tiers()
      .filter((t) => t.status !== 'ARCHIVED' && t.audience === 'COMPANY')
      .map((tier) => ({ tier, benefits: parseBenefits(tier.benefitsAr) })),
  );
  protected readonly archivedTiers = computed(() =>
    this.tiers().filter((t) => t.status === 'ARCHIVED'),
  );
  protected readonly editing = signal<AdminTier | null>(null);
  protected readonly createPrefill = signal<CreateTierPrefill | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Save errors are shown inside the open dialog so staff keep what they typed. */
  protected readonly editError = signal<string | null>(null);
  protected readonly createError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly statuses: TierStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
  protected readonly visibilities: TierVisibility[] = ['PUBLIC', 'PRIVATE'];
  protected readonly audiences: AccountType[] = ['INDIVIDUAL', 'COMPANY'];
  protected readonly TIER_STATUS = TIER_STATUS;
  protected readonly TIER_VISIBILITY = TIER_VISIBILITY;
  protected readonly TIER_AUDIENCE = TIER_AUDIENCE;
  protected readonly sar = sar;

  /** Bumped whenever a dialog opens or closes, so a late response only touches the session that sent it. */
  private editSession = 0;
  /** Bumped on every list request, so only the newest answer is shown. */
  private loadSeq = 0;
  private createSession = 0;
  private viewReady = false;
  private pendingEditId: string | null = null;

  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    await this.load();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      if (this.viewReady) {
        const target = this.tiers().find((t) => t.id === id);
        if (target) this.openEdit(target);
      } else {
        this.pendingEditId = id;
      }
    }
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (this.pendingEditId) {
      const target = this.tiers().find((t) => t.id === this.pendingEditId);
      this.pendingEditId = null;
      if (target) this.openEdit(target);
    }

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params.get('create') !== '1') return;
      const rawCode = (params.get('code') ?? '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
      const rawFee = Number(params.get('feeSar'));
      const rawDur = Math.round(Number(params.get('durationMonths')));
      const rawAudience = (params.get('audience') ?? '').trim().toUpperCase();
      const prefill: CreateTierPrefill = {
        code: rawCode.slice(0, 40),
        nameAr: (params.get('nameAr') ?? '').trim().slice(0, 120),
        nameEn: (params.get('nameEn') ?? '').trim().slice(0, 120),
        feeSar: Number.isFinite(rawFee) && rawFee >= 0 ? String(rawFee) : '0',
        durationMonths: Number.isFinite(rawDur) && rawDur >= 1 ? String(Math.min(120, rawDur)) : '12',
        audience: rawAudience === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL',
        fromAi: true,
      };
      if (this.editDialog().nativeElement.open) {
        this.editDialog().nativeElement.close();
      }
      this.openCreate(prefill);
      if (this.createDialog().nativeElement.open) {
        void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
      }
    });
  }

  protected isLive(t: AdminTier): boolean {
    return t.status === 'PUBLISHED' && t.visibility === 'PUBLIC';
  }

  protected tierStatus(t: AdminTier): { label: string; tone: string } {
    return TIER_STATUS[t.status];
  }

  protected tierVisibility(t: AdminTier): string {
    return TIER_VISIBILITY[t.visibility];
  }

  protected tierAccent(code: string): string {
    switch (code) {
      case 'AFFILIATE':
        return 'linear-gradient(90deg, #1f2430, #4b5563)';
      case 'PRACTITIONER':
      case 'STARTUP_ORG':
        return 'linear-gradient(90deg, #1E7A4D, #10b981)';
      case 'AMBASSADOR':
        return 'linear-gradient(90deg, #122391, #3D3D96)';
      case 'GOLD_ORG':
        return 'linear-gradient(90deg, #785510, #d4af37)';
      case 'DIAMOND_ORG':
        return 'linear-gradient(90deg, #040d33, #3D3D96)';
      default:
        return 'linear-gradient(90deg, #3D3D96, #6366f1)';
    }
  }

  protected openEdit(t: AdminTier): void {
    if (this.saving()) return; // wait for the running save, so the editor never shows stale values
    this.editSession++;
    this.editError.set(null);
    this.editCardBg.set(t.cardBgImage ?? null);
    this.editCardBgMeta.set(null);
    this.editCardBgDirty = false;
    this.editing.set(t);
    this.editDialog().nativeElement.showModal();
  }

  protected onEditClosed(): void {
    this.editSession++;
    this.editing.set(null);
    this.editError.set(null);
    this.editCardBg.set(null);
    this.editCardBgMeta.set(null);
    this.editCardBgDirty = false;
  }

  protected openCreate(prefill?: CreateTierPrefill): void {
    this.createSession++;
    this.createError.set(null);
    this.createCardBg.set(null);
    this.createCardBgMeta.set(null);
    this.createPrefill.set(
      prefill ?? {
        code: '',
        nameAr: '',
        nameEn: '',
        feeSar: '0',
        durationMonths: '12',
        audience: 'INDIVIDUAL',
        fromAi: false,
      },
    );
    const dialog = this.createDialog().nativeElement;
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  protected onCreateClosed(): void {
    this.createSession++;
    this.createError.set(null);
    this.createCardBg.set(null);
    this.createCardBgMeta.set(null);
    this.createPrefill.set(null);
  }

  protected clearBg(mode: 'create' | 'edit'): void {
    if (mode === 'create') {
      this.createCardBg.set(null);
      this.createCardBgMeta.set(null);
    } else {
      this.editCardBg.set(null);
      this.editCardBgMeta.set(null);
      this.editCardBgDirty = true;
    }
  }

  protected onBgFileSelected(event: Event, mode: 'create' | 'edit'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const setErr = (msg: string | null) => (mode === 'create' ? this.createError.set(msg) : this.editError.set(msg));
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErr('يرجى اختيار صورة بصيغة PNG أو JPG أو WebP فقط.');
      input.value = '';
      return;
    }
    if (file.size > 1_048_576) {
      setErr('حجم الصورة يجب ألا يتجاوز 1 ميجابايت.');
      input.value = '';
      return;
    }
    setErr(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      if (mode === 'create') {
        this.createCardBg.set(dataUrl);
      } else {
        this.editCardBg.set(dataUrl);
        this.editCardBgDirty = true;
      }
      const img = new Image();
      img.onload = () => {
        const kb = Math.max(1, Math.round(file.size / 1024));
        const warn = img.naturalWidth < 162 || img.naturalHeight < 258 ? ' — دقة منخفضة (الموصى به 324×516)' : '';
        const text = `${img.naturalWidth}×${img.naturalHeight} px · ${kb} KB${warn}`;
        if (mode === 'create') this.createCardBgMeta.set(text);
        else this.editCardBgMeta.set(text);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  protected async save(event: Event, t: AdminTier): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    const session = this.editSession;
    const data = new FormData(event.target as HTMLFormElement);
    this.saving.set(true);
    this.editError.set(null);
    this.error.set(null); // a retry replaces any error left by an earlier, closed editor
    try {
      const updated = await this.api.updateTier(t.id, {
        nameAr: formText(data.get('nameAr')).trim(),
        nameEn: formText(data.get('nameEn')).trim(),
        annualFeeHalalas: toHalalas(data.get('feeSar')),
        durationMonths: toMonths(data.get('durationMonths')),
        benefitsAr: formText(data.get('benefitsAr')).trim() || null,
        status: data.get('status') as TierStatus,
        visibility: data.get('visibility') as TierVisibility,
        audience: data.get('audience') as AccountType,
        ...(this.editCardBgDirty ? { cardBgImage: this.editCardBg() ?? '' } : {}),
      });
      this.tiers.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      const msg = `تم حفظ فئة «${updated.nameAr}».`;
      this.notice.set(msg);
      this.toast.success('تم الحفظ', msg);
      if (session === this.editSession) this.editDialog().nativeElement.close();
    } catch (e) {
      // Keep the editor open with the typed values; only report into the session that sent the save.
      const msg = errorMessage(e);
      if (session === this.editSession) this.editError.set(msg);
      else this.error.set(msg);
      this.toast.error('تعذر حفظ الفئة', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    const session = this.createSession;
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    this.saving.set(true);
    this.createError.set(null);
    this.error.set(null);
    try {
      const created = await this.api.createTier({
        code: formText(data.get('code')).trim().toUpperCase(),
        nameAr: formText(data.get('nameAr')).trim(),
        nameEn: formText(data.get('nameEn')).trim(),
        annualFeeHalalas: toHalalas(data.get('feeSar')),
        durationMonths: toMonths(data.get('durationMonths')),
        audience: (data.get('audience') as AccountType) || 'INDIVIDUAL',
        ...(this.createCardBg() ? { cardBgImage: this.createCardBg() } : {}),
      });
      const msg = `تم إنشاء المسودة «${created.nameAr}». راجعها ثم انشرها.`;
      this.notice.set(msg);
      this.toast.success('تم إنشاء الفئة', msg);
      if (session === this.createSession) {
        form.reset();
        this.createDialog().nativeElement.close();
      }
      await this.load();
    } catch (e) {
      const msg = errorMessage(e);
      if (session === this.createSession) this.createError.set(msg);
      else this.error.set(msg);
      this.toast.error('تعذر إنشاء الفئة', msg);
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.api.tiers();
      if (seq === this.loadSeq) this.tiers.set(list); // an older request must not replace a newer list
    } catch (e) {
      if (seq === this.loadSeq) this.error.set(errorMessage(e));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }

}
