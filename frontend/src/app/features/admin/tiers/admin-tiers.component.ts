import { AfterViewInit, Component, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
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

/** SAR typed by staff -> integer halalas sent to the API (never float money on the wire). */
function toHalalas(value: FormDataEntryValue | null): number {
  return Math.round(Number(String(value ?? '0').replace(',', '.')) * 100);
}

function toMonths(value: FormDataEntryValue | null): number {
  const n = Math.round(Number(String(value ?? '12')));
  return Number.isFinite(n) && n >= 1 ? Math.min(120, n) : 12;
}

/** /admin/tiers (and /admin/tiers/:id to deep-link straight into the editor) — tier pricing, benefits, publish/archive and visibility. */
@Component({
  selector: 'athar-admin-tiers',
  standalone: true,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#323A89]">باقات ورسوم العضوية</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#0b0e1d] sm:text-3xl">فئات العضوية</h1>
        <p class="mt-1 text-sm text-[#666666]">تظهر الفئة في صفحة الأسعار العامة فقط إذا كانت «منشورة» و«عامة».</p>
      </div>
      <button type="button" (click)="openCreate()" class="rounded-xl bg-[#0b0e1d] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#323A89]">+ فئة جديدة</button>
    </header>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#323A89]/20 bg-[#323A89]/8 px-4 py-3 text-sm font-semibold text-[#323A89]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <ul class="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      @for (t of tiers(); track t.id) {
        <li>
          <article class="flex h-full flex-col rounded-2xl border bg-white p-5 transition hover:shadow-sm" [class]="isLive(t) ? 'border-[#323A89]/35 ring-1 ring-[#323A89]/10' : 'border-[#e5e7eb]'">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h2 class="text-lg font-extrabold text-[#0b0e1d]">{{ t.nameAr }}</h2>
                <p class="mt-0.5 text-xs text-[#666666]"><span dir="ltr">{{ t.nameEn }}</span> · <span class="font-mono" dir="ltr">{{ t.code }}</span> · {{ TIER_AUDIENCE[t.audience] }}</p>
              </div>
              <span class="rounded-md px-2.5 py-0.5 text-xs font-bold" [class]="TIER_STATUS[t.status].tone">{{ TIER_STATUS[t.status].label }}</span>
            </div>
            <p class="mt-4 flex items-center gap-1.5 text-2xl font-extrabold text-[#0b0e1d] tabular-nums">
              @if (t.annualFeeHalalas === 0) {
                <span>مجانية</span>
              } @else {
                <span dir="ltr">{{ sar(t.annualFeeHalalas) }}</span>
                <img src="/cxa/Currency-Symbol.svg" alt="ريال سعودي" class="h-5 w-auto" />
                <span class="text-sm font-medium text-[#666666]">لكل {{ t.durationMonths ?? 12 }} شهراً</span>
              }
            </p>
            <p class="mt-3 flex-1 text-sm leading-relaxed text-[#666666]">{{ t.benefitsAr || 'لم تُضف مزايا بعد.' }}</p>
            <div class="mt-4 flex items-center justify-between gap-3 border-t border-[#f0f2f7] pt-4">
              <span class="text-xs font-bold" [class]="isLive(t) ? 'text-[#012f18]' : 'text-[#666666]'">
                {{ isLive(t) ? '● ظاهرة للعموم' : '○ ' + TIER_VISIBILITY[t.visibility] + ' — غير ظاهرة' }}
              </span>
              <button type="button" (click)="openEdit(t)" [disabled]="saving()" class="rounded-xl border border-[#e5e7eb] px-3.5 py-1.5 text-xs font-bold text-[#0b0e1d] transition hover:border-[#323A89]/40 hover:bg-[#f4f6fb] disabled:opacity-50">تحرير</button>
            </div>
          </article>
        </li>
      } @empty {
        <li class="text-sm text-[#666666]">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد فئات.' }}</li>
      }
    </ul>

    <!-- Edit dialog -->
    <dialog #editDialog closedby="any" aria-labelledby="tier-edit-title" (close)="onEditClosed()" class="m-auto w-full max-w-2xl rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (editing(); as t) {
        <form (submit)="save($event, t)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <h1 id="tier-edit-title" class="text-xl font-extrabold text-[#0b0e1d]">تحرير الفئة <span class="font-mono text-base text-[#666666]" dir="ltr">{{ t.code }}</span></h1>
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
            <p class="mt-3 rounded-xl border border-[#323A89]/20 bg-[#323A89]/8 px-3.5 py-2 text-xs font-semibold text-[#323A89]">
              تم تعبئة الحقول من مساعد أثر — راجعها وأكمل أي حقول ناقصة ثم اضغط «إنشاء المسودة».
            </p>
          }
          <div class="mt-5 space-y-4">
            <div>
              <label for="n-code" class="block text-sm font-semibold text-slate-800">رمز الفئة</label>
              <p class="text-xs text-slate-500">أحرف إنجليزية كبيرة وأرقام و _ فقط، مثل CORPORATE</p>
              <input id="n-code" name="code" required pattern="[A-Z][A-Z0-9_]{1,39}" dir="ltr" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" [value]="prefill.code" class="mt-1 w-full rounded-xl border border-slate-300 px-3 font-mono" />
              <span class="error-msg">الرمز يبدأ بحرف كبير ويتكون من 2–40 حرفاً.</span>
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
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');
  private readonly createDialog = viewChild.required<ElementRef<HTMLDialogElement>>('createDialog');

  protected readonly tiers = signal<AdminTier[]>([]);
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

  async ngOnInit(): Promise<void> {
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

  protected openEdit(t: AdminTier): void {
    if (this.saving()) return; // wait for the running save, so the editor never shows stale values
    this.editSession++;
    this.editError.set(null);
    this.editing.set(t);
    this.editDialog().nativeElement.showModal();
  }

  protected onEditClosed(): void {
    this.editSession++;
    this.editing.set(null);
    this.editError.set(null);
  }

  protected openCreate(prefill?: CreateTierPrefill): void {
    this.createSession++;
    this.createError.set(null);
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
    this.createPrefill.set(null);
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
        nameAr: String(data.get('nameAr') ?? '').trim(),
        nameEn: String(data.get('nameEn') ?? '').trim(),
        annualFeeHalalas: toHalalas(data.get('feeSar')),
        durationMonths: toMonths(data.get('durationMonths')),
        benefitsAr: String(data.get('benefitsAr') ?? '').trim() || null,
        status: data.get('status') as TierStatus,
        visibility: data.get('visibility') as TierVisibility,
        audience: data.get('audience') as AccountType,
      });
      this.tiers.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      this.notice.set(`تم حفظ فئة «${updated.nameAr}».`);
      if (session === this.editSession) this.editDialog().nativeElement.close();
    } catch (e) {
      // Keep the editor open with the typed values; only report into the session that sent the save.
      if (session === this.editSession) this.editError.set(errorMessage(e));
      else this.error.set(errorMessage(e));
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
        code: String(data.get('code') ?? '').trim().toUpperCase(),
        nameAr: String(data.get('nameAr') ?? '').trim(),
        nameEn: String(data.get('nameEn') ?? '').trim(),
        annualFeeHalalas: toHalalas(data.get('feeSar')),
        durationMonths: toMonths(data.get('durationMonths')),
        audience: (data.get('audience') as AccountType) || 'INDIVIDUAL',
      });
      this.notice.set(`تم إنشاء المسودة «${created.nameAr}». راجعها ثم انشرها.`);
      if (session === this.createSession) {
        form.reset();
        this.createDialog().nativeElement.close();
      }
      await this.load();
    } catch (e) {
      if (session === this.createSession) this.createError.set(errorMessage(e));
      else this.error.set(errorMessage(e));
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
