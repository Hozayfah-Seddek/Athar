import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { sar, TIER_AUDIENCE, TIER_STATUS, TIER_VISIBILITY } from '../admin-format';
import { AccountType, AdminTier, TierStatus, TierVisibility } from '../admin.models';

/** SAR typed by staff -> integer halalas sent to the API (never float money on the wire). */
function toHalalas(value: FormDataEntryValue | null): number {
  return Math.round(Number(String(value ?? '0').replace(',', '.')) * 100);
}

/** /admin/tiers (and /admin/tiers/:id to deep-link straight into the editor) — tier pricing, benefits, publish/archive and visibility. */
@Component({
  selector: 'athar-admin-tiers',
  standalone: true,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">فئات العضوية</h1>
        <p class="mt-1 text-sm text-slate-600">تظهر الفئة في صفحة الأسعار العامة فقط إذا كانت «منشورة» و«عامة».</p>
      </div>
      <button type="button" (click)="openCreate()" class="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">+ فئة جديدة</button>
    </header>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ error() }}</p>
    }

    <ul class="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      @for (t of tiers(); track t.id) {
        <li>
          <article class="flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm" [class]="isLive(t) ? 'border-emerald-300' : 'border-slate-200'">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h2 class="text-lg font-bold text-slate-900">{{ t.nameAr }}</h2>
                <p class="text-xs text-slate-500"><span dir="ltr">{{ t.nameEn }}</span> · <span class="font-mono" dir="ltr">{{ t.code }}</span> · {{ TIER_AUDIENCE[t.audience] }}</p>
              </div>
              <span class="rounded-md px-2 py-0.5 text-xs font-semibold" [class]="TIER_STATUS[t.status].tone">{{ TIER_STATUS[t.status].label }}</span>
            </div>
            <p class="mt-4 text-2xl font-extrabold text-slate-900 tabular-nums">
              {{ t.annualFeeHalalas === 0 ? 'مجانية' : sar(t.annualFeeHalalas) }}
              @if (t.annualFeeHalalas > 0) { <span class="text-sm font-medium text-slate-500">/ سنوياً</span> }
            </p>
            <p class="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{{ t.benefitsAr || 'لم تُضف مزايا بعد.' }}</p>
            <div class="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span class="text-xs font-semibold" [class]="isLive(t) ? 'text-emerald-700' : 'text-slate-500'">
                {{ isLive(t) ? '● ظاهرة للعموم' : '○ ' + TIER_VISIBILITY[t.visibility] + ' — غير ظاهرة' }}
              </span>
              <button type="button" (click)="openEdit(t)" [disabled]="saving()" class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">تحرير</button>
            </div>
          </article>
        </li>
      } @empty {
        <li class="text-sm text-slate-500">{{ loading() ? 'جارٍ التحميل…' : 'لا توجد فئات.' }}</li>
      }
    </ul>

    <!-- Edit dialog -->
    <dialog #editDialog closedby="any" (close)="onEditClosed()" class="m-auto w-full max-w-2xl rounded-2xl p-0 shadow-xl">
      @if (editing(); as t) {
        <form (submit)="save($event, t)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <h2 class="text-xl font-bold text-slate-900">تحرير الفئة <span class="font-mono text-base text-slate-500" dir="ltr">{{ t.code }}</span></h2>
            <button type="button" (click)="editDialog.close()" class="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="إغلاق">✕</button>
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
            <div class="sm:col-span-2">
              <label for="t-fee" class="block text-sm font-semibold text-slate-800">الرسوم السنوية (ريال سعودي)</label>
              <p id="t-fee-hint" class="text-xs text-slate-500">اكتب 0 للفئة المجانية. تُحفظ داخلياً بالهللة.</p>
              <input id="t-fee" name="feeSar" type="number" inputmode="decimal" min="0" step="0.01" required [value]="t.annualFeeHalalas / 100" aria-describedby="t-fee-hint" class="mt-1 w-full rounded-xl border border-slate-300 px-3 sm:w-60" dir="ltr" />
              <span class="error-msg">أدخل مبلغاً صحيحاً (0 أو أكثر).</span>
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
      <form (submit)="create($event)" class="p-6">
        <div class="flex items-start justify-between gap-4">
          <h2 class="text-xl font-bold text-slate-900">فئة جديدة</h2>
          <button type="button" (click)="createDialog.close()" class="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="إغلاق">✕</button>
        </div>
        <p class="mt-1 text-sm text-slate-600">تُنشأ كمسودة خاصة، ثم تنشرها من «تحرير» بعد المراجعة.</p>
        <div class="mt-5 space-y-4">
          <div>
            <label for="n-code" class="block text-sm font-semibold text-slate-800">رمز الفئة</label>
            <p class="text-xs text-slate-500">أحرف إنجليزية كبيرة وأرقام و _ فقط، مثل CORPORATE</p>
            <input id="n-code" name="code" required pattern="[A-Z][A-Z0-9_]{1,39}" dir="ltr" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" class="mt-1 w-full rounded-xl border border-slate-300 px-3 font-mono" />
            <span class="error-msg">الرمز يبدأ بحرف كبير ويتكون من 2–40 حرفاً.</span>
          </div>
          <div>
            <label for="n-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
            <input id="n-name-ar" name="nameAr" required maxlength="120" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
            <span class="error-msg">الاسم بالعربية مطلوب.</span>
          </div>
          <div>
            <label for="n-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
            <input id="n-name-en" name="nameEn" required maxlength="120" dir="ltr" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
            <span class="error-msg">الاسم بالإنجليزية مطلوب.</span>
          </div>
          <div>
            <label for="n-fee" class="block text-sm font-semibold text-slate-800">الرسوم السنوية (ريال سعودي)</label>
            <input id="n-fee" name="feeSar" type="number" inputmode="decimal" min="0" step="0.01" required value="0" dir="ltr" class="mt-1 w-full rounded-xl border border-slate-300 px-3 sm:w-60" />
            <span class="error-msg">أدخل مبلغاً صحيحاً (0 أو أكثر).</span>
          </div>
          <fieldset>
            <legend class="text-sm font-semibold text-slate-800">الجمهور المستهدف</legend>
            <div class="mt-2 flex flex-wrap gap-4">
              @for (a of audiences; track a) {
                <label class="flex items-center gap-2 text-sm"><input type="radio" name="audience" [value]="a" [checked]="a === 'INDIVIDUAL'" class="h-4 w-4 accent-emerald-700" /> {{ TIER_AUDIENCE[a] }}</label>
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
    </dialog>
  `,
})
export class AdminTiersComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');
  private readonly createDialog = viewChild.required<ElementRef<HTMLDialogElement>>('createDialog');

  protected readonly tiers = signal<AdminTier[]>([]);
  protected readonly editing = signal<AdminTier | null>(null);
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

  async ngOnInit(): Promise<void> {
    await this.load();
    const id = this.route.snapshot.paramMap.get('id');
    const target = id ? this.tiers().find((t) => t.id === id) : undefined;
    if (target) this.openEdit(target);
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

  protected openCreate(): void {
    this.createSession++;
    this.createError.set(null);
    this.createDialog().nativeElement.showModal();
  }

  protected onCreateClosed(): void {
    this.createSession++;
    this.createError.set(null);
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
