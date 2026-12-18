import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { ACTIVITY_TYPE, dateTime, fromRiyadhInput, num, toRiyadhInput } from '../admin-format';
import { ActivityType, AdminActivity, Attendee, CheckInResult } from '../admin.models';
import { CheckInQrComponent } from './checkin-qr.component';

/** How often the attendee list refreshes while an activity is selected. */
const LIVE_REFRESH_MS = 5_000;

type ScanOutcome =
  | { kind: 'ok'; result: CheckInResult }
  | { kind: 'repeat'; result: CheckInResult }
  | { kind: 'error'; message: string; code: string };

/** /admin/activities — activity & volunteer CRUD plus door check-in by QR badge or typed number. */
@Component({
  selector: 'athar-admin-activities',
  standalone: true,
  imports: [CheckInQrComponent],
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-[#f0f2f7] pb-5">
      <div>
        <p class="text-xs font-bold text-[#3D3D96]">الفعاليات ونقاط الحضور</p>
        <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">الفعاليات والأعمال التطوعية</h1>
        <p class="mt-1 text-sm text-[#666666]">أنشئ الأنشطة وسجّل الحضور بمسح بطاقة العضو. تُمنح النقاط مرة واحدة لكل عضو.</p>
      </div>
      <button type="button" (click)="openForm(null)" class="rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96]">+ نشاط جديد</button>
    </header>

    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <div class="mt-6 grid gap-6 xl:grid-cols-5">
      <!-- Activities list -->
      <section class="xl:col-span-2" aria-labelledby="act-list-title">
        <h2 id="act-list-title" class="visually-hidden">قائمة الأنشطة</h2>
        <ul class="space-y-3">
          @for (a of activities(); track a.id) {
            <li>
              <article class="ui-card ui-reveal rounded-2xl border bg-white p-4" [class]="selectedId() === a.id ? 'border-[#3D3D96] ring-2 ring-[#3D3D96]/15 shadow-sm' : 'border-[#e5e7eb]'">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="rounded-full px-2.5 py-0.5 text-xs font-bold" [class]="ACTIVITY_TYPE[a.type].tone">{{ ACTIVITY_TYPE[a.type].label }}</span>
                      @if ((a.minLevel ?? 1) > 1) {
                        <span class="rounded-full bg-[var(--cxa-warning-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--cxa-warning-text)]">المستوى {{ a.minLevel }}+</span>
                      }
                    </div>
                    <h3 class="mt-2 font-extrabold text-[#23224E]">{{ a.titleAr }}</h3>
                    <p class="mt-1 text-xs text-[#666666]">{{ dateTime(a.startsAt) }}</p>
                  </div>
                  <span class="shrink-0 rounded-full bg-[var(--cxa-indigo-soft)] px-3 py-1 text-sm font-extrabold tabular-nums text-[var(--cxa-indigo)]">+{{ num(a.points) }} نقطة</span>
                </div>
                <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f2f7] pt-3">
                  <p class="text-sm text-[#666666]"><span class="font-extrabold tabular-nums text-[#23224E]">{{ num(a.attendeeCount) }}</span> حاضر</p>
                  <div class="flex gap-2">
                    <button type="button" (click)="openForm(a)" class="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#666666] transition hover:bg-[#f4f6fb] hover:text-[#23224E]">تعديل</button>
                    @if (a.attendeeCount === 0) {
                      <button type="button" (click)="remove(a)" [attr.aria-label]="'حذف ' + a.titleAr" title="حذف" class="inline-grid h-9 w-9 place-items-center rounded-xl text-[var(--cxa-error)] hover:bg-[var(--cxa-error-soft)]"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6" /></svg></button>
                    }
                    <button type="button" (click)="select(a)" [attr.aria-pressed]="selectedId() === a.id" class="rounded-xl bg-[#23224E] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#3D3D96]">تسجيل الحضور</button>
                  </div>
                </div>
              </article>
            </li>
          } @empty {
            <li class="ui-card ui-reveal rounded-2xl border border-dashed border-[#d1d5db] bg-[#f8f9fa]/60 p-8 text-center text-sm text-[#666666]">
              {{ loading() ? 'جارٍ التحميل…' : 'لا توجد أنشطة بعد. ابدأ بإنشاء أول فعالية.' }}
            </li>
          }
        </ul>
      </section>

      <!-- Check-in desk -->
      <section class="xl:col-span-3" aria-labelledby="checkin-title">
        <div class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/60 p-5 xl:sticky xl:top-24">
          @if (selected(); as act) {
            <h2 id="checkin-title" class="text-lg font-bold text-slate-900">تسجيل الحضور: {{ act.titleAr }}</h2>
            <p class="text-sm text-slate-500">
              {{ num(act.attendeeCount) }} حاضر حتى الآن · +{{ num(act.points) }} نقطة لكل عضو
              @if ((act.minLevel ?? 1) > 1) {
                · يشترط المستوى {{ act.minLevel }}+ ({{ levelLabel(act.minLevel) }})
              }
            </p>

            <div class="mt-4 grid gap-4 lg:grid-cols-2">
              <athar-checkin-qr [activityId]="act.id" />

              <form (submit)="onManual($event)" class="space-y-2">
                <label for="checkin-number" class="block text-sm font-semibold text-slate-800">عضو بدون جوال؟ سجّله برقم عضويته</label>
                <p class="text-xs text-slate-500">الأعضاء يمسحون الرمز بجوالهم ويظهرون في السجل تلقائياً. استخدم هذا الحقل فقط عند الحاجة.</p>
                <input
                  #manualInput
                  id="checkin-number"
                  name="membershipNumber"
                  required
                  dir="ltr"
                  inputmode="text"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="ATH-00001001"
                  class="w-full rounded-xl border border-slate-300 px-3 font-mono text-lg tracking-wider"
                />
                <button type="submit" class="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800">
                  {{ checking() ? 'جارٍ التسجيل… (يمكنك متابعة المسح)' : 'تأكيد الحضور' }}
                </button>
                @if (queued() > 0) {
                  <p class="text-xs text-slate-500" aria-live="polite">{{ num(queued()) }} في الانتظار، ستُسجَّل بالترتيب.</p>
                }
              </form>
            </div>

            <div aria-live="polite" class="mt-4">
              @if (outcome(); as o) {
                @if (o.kind === 'ok') {
                  <div class="flex items-center gap-4 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
                    <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white" aria-hidden="true">✓</span>
                    <div class="min-w-0">
                      <p class="font-bold text-emerald-900">أهلاً {{ o.result.fullNameAr }}، تم تسجيل الحضور</p>
                      <p class="text-sm text-emerald-800">
                        <span class="font-mono" dir="ltr">{{ o.result.membershipNumber }}</span> · {{ o.result.tierNameAr }} ·
                        +{{ num(o.result.pointsAwarded) }} نقطة (المجموع {{ num(o.result.totalPoints) }})
                      </p>
                    </div>
                  </div>
                } @else if (o.kind === 'repeat') {
                  <div class="flex items-center gap-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
                    <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500 text-2xl text-white" aria-hidden="true">!</span>
                    <div>
                      <p class="font-bold text-amber-900">{{ o.result.fullNameAr }} مسجّل مسبقاً</p>
                      <p class="text-sm text-amber-800">لم تُضف نقاط جديدة (المسح المكرر لا يمنح نقاطاً).</p>
                    </div>
                  </div>
                } @else {
                  <div role="alert" class="flex items-center gap-4 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200">
                    <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-600 text-2xl text-white" aria-hidden="true">✕</span>
                    <div>
                      <p class="font-bold text-red-900">تعذر تسجيل <span class="font-mono" dir="ltr">{{ o.code }}</span></p>
                      <p class="text-sm text-red-800">{{ o.message }}</p>
                    </div>
                  </div>
                }
              }
            </div>

            <h3 class="mt-6 text-sm font-bold text-slate-900">سجل الحضور</h3>
            @if (attendeesError()) {
              <p class="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">{{ attendeesError() }}</p>
            }
            <ul class="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
              @for (p of attendees(); track p.membershipNumber) {
                <li class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span class="min-w-0">
                    <span class="font-semibold text-slate-900">{{ p.fullNameAr }}</span>
                    <span class="ms-2 font-mono text-xs text-slate-500" dir="ltr">{{ p.membershipNumber }}</span>
                  </span>
                  <span class="shrink-0 text-xs text-slate-500">{{ dateTime(p.attendedAt) }}</span>
                </li>
              } @empty {
                <li class="px-3 py-4 text-center text-sm text-slate-500">لم يُسجَّل أي حضور بعد.</li>
              }
            </ul>
          } @else {
            <h2 id="checkin-title" class="text-lg font-bold text-slate-900">مكتب تسجيل الحضور</h2>
            <p class="mt-2 text-sm text-slate-600">اختر نشاطاً من القائمة ثم اضغط «تسجيل الحضور» لبدء مسح بطاقات الأعضاء.</p>
          }
        </div>
      </section>
    </div>

    <!-- Create / edit dialog -->
    <dialog #formDialog closedby="any" (close)="onFormClosed()" class="m-auto w-full max-w-lg rounded-2xl p-0 shadow-xl">
      @if (formOpen()) {
        <form (submit)="saveForm($event)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <h2 class="text-xl font-bold text-slate-900">{{ editing() ? 'تعديل النشاط' : 'نشاط جديد' }}</h2>
            <button type="button" (click)="formDialog.close()" class="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="إغلاق">✕</button>
          </div>
          <div class="mt-5 space-y-4">
            <div>
              <label for="a-title" class="block text-sm font-semibold text-slate-800">عنوان النشاط</label>
              <input id="a-title" name="titleAr" required maxlength="200" [value]="editing()?.titleAr ?? ''" class="mt-1 w-full rounded-xl border border-slate-300 px-3" />
              <span class="error-msg">العنوان مطلوب.</span>
            </div>
            <fieldset>
              <legend class="text-sm font-semibold text-slate-800">النوع</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                @for (t of types; track t) {
                  <label class="cursor-pointer">
                    <input type="radio" name="type" required [value]="t" [checked]="(editing()?.type ?? 'EVENT') === t" class="peer sr-only" />
                    <span class="inline-flex min-h-11 items-center rounded-xl border border-[var(--cxa-line-strong)] bg-white px-4 text-sm font-semibold text-[var(--cxa-ink)] transition hover:border-[var(--cxa-indigo)] peer-checked:border-[var(--cxa-indigo)] peer-checked:bg-[var(--cxa-indigo-soft)] peer-checked:text-[var(--cxa-indigo)] peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--cxa-indigo)]">
                      {{ ACTIVITY_TYPE[t].label }}
                    </span>
                  </label>
                }
              </div>
              <p class="mt-1 text-xs text-slate-500">حضور «العمل التطوعي» يمنح العضو شارة متطوع.</p>
            </fieldset>
            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label for="a-starts" class="block text-sm font-semibold text-slate-800">الموعد (بتوقيت الرياض)</label>
                <input id="a-starts" name="startsAt" type="datetime-local" required [min]="effectiveMinStartsAt()" [value]="editing() ? toRiyadhInput(editing()!.startsAt) : ''" class="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3" dir="rtl" lang="ar" />
                <span class="error-msg">حدد موعداً حالياً أو مستقبلياً.</span>
              </div>
              <div>
                <label for="a-points" class="block text-sm font-semibold text-slate-800">النقاط لكل حاضر</label>
                <input id="a-points" name="points" type="number" inputmode="numeric" min="0" max="1000" step="1" required [value]="editing()?.points ?? 10" class="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 tabular-nums" dir="ltr" />
                <span class="error-msg">أدخل رقماً من 0 إلى 1000.</span>
              </div>
            </div>
            <div>
              <label for="a-min-level" class="block text-sm font-semibold text-slate-800">الحد الأدنى لمستوى الحضور</label>
              <p class="text-xs text-slate-500">يُقيّد الحضور بناءً على نقاط الأثر لدى العضو.</p>
              <select id="a-min-level" name="minLevel" [value]="editing()?.minLevel ?? 1" class="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900">
                @for (lvl of impactLevels; track lvl.level) {
                  <option [value]="lvl.level" [selected]="(editing()?.minLevel ?? 1) === lvl.level">{{ lvl.option }}</option>
                }
              </select>
            </div>
          </div>
          @if (formError()) {
            <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ formError() }}</p>
          }
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" (click)="formDialog.close()" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">إلغاء</button>
            <button type="submit" [disabled]="saving()" class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
              {{ saving() ? 'جارٍ الحفظ…' : editing() ? 'حفظ التعديلات' : 'إنشاء النشاط' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class AdminActivitiesComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly injector = inject(Injector);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly manualInput = viewChild<ElementRef<HTMLInputElement>>('manualInput');

  protected readonly activities = signal<AdminActivity[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed(() => this.activities().find((a) => a.id === this.selectedId()) ?? null);
  protected readonly attendees = signal<Attendee[]>([]);
  protected readonly attendeesError = signal<string | null>(null);
  protected readonly outcome = signal<ScanOutcome | null>(null);
  protected readonly editing = signal<AdminActivity | null>(null);
  protected readonly minStartsAt = signal(toRiyadhInput(new Date().toISOString()));
  protected readonly effectiveMinStartsAt = computed(() => {
    const current = this.editing();
    if (current && new Date(current.startsAt).getTime() < Date.now() - 60_000) return null;
    return this.minStartsAt();
  });
  protected readonly formOpen = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly checking = signal(false);
  protected readonly queued = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly impactLevels = IMPACT_LEVELS;
  protected levelLabel(level: number): string {
    return IMPACT_LEVELS.find((l) => l.level === level)?.title ?? 'مبادر';
  }

  protected readonly types: ActivityType[] = ['EVENT', 'WORKSHOP', 'VOLUNTEER'];
  protected readonly ACTIVITY_TYPE = ACTIVITY_TYPE;
  protected readonly num = num;
  protected readonly dateTime = dateTime;
  protected readonly toRiyadhInput = toRiyadhInput;

  /** Codes scanned or typed while a check-in is running, each with its activity; processed in order. */
  private readonly queue: { activityId: string; code: string }[] = [];
  /** Bumped on every activity-list request, so only the newest answer is shown. */
  private loadSeq = 0;
  /** Bumped on every attendee-list request, so only the newest answer is shown. */
  private attendeesSeq = 0;
  /** Bumped on every open/close of the form, so a late save only closes the form that sent it. */
  private formSession = 0;

  /** Members check themselves in from their phones, so the attendee list refreshes on its own. */
  private readonly livePoll = setInterval(() => {
    const id = this.selectedId();
    // Skip the tick while a list request is still running: on a slow network every tick would
    // otherwise replace the one before it, and no answer would ever be shown.
    if (id !== null && !document.hidden && this.attendeesInFlight === 0) void this.loadAttendees(id);
  }, LIVE_REFRESH_MS);
  /** Attendee-list requests still running (selection changes and check-ins still refresh at once). */
  private attendeesInFlight = 0;

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    clearInterval(this.livePoll);
  }

  protected select(a: AdminActivity): void {
    this.selectedId.set(a.id);
    this.outcome.set(null);
    this.attendees.set([]);
    // The manual field only exists after the check-in desk renders for the new selection.
    afterNextRender(() => this.manualInput()?.nativeElement.focus(), { injector: this.injector });
    void this.loadAttendees(a.id);
  }

  protected onManual(event: Event): void {
    event.preventDefault();
    const input = this.manualInput()?.nativeElement;
    if (!input) return;
    const value = input.value;
    input.value = ''; // safe: the code is queued, never discarded, even if a check-in is running
    this.checkIn(value);
    input.focus();
  }

  /** Queue a scanned or typed code; codes are checked in one at a time, in arrival order. */
  protected checkIn(raw: string): void {
    const code = raw.trim().toUpperCase();
    const activityId = this.selectedId();
    if (!code || activityId === null) return;
    if (this.checking()) {
      if (!this.queue.some((q) => q.activityId === activityId && q.code === code)) this.queue.push({ activityId, code });
      this.queued.set(this.queue.length);
      return;
    }
    void this.process(activityId, code);
  }

  /** Checks a code into the activity it was scanned for, even if staff selected another one since. */
  private async process(activityId: string, code: string): Promise<void> {
    const activity = this.activities().find((a) => a.id === activityId);
    if (!activity) return; // deleted meanwhile; processNext() skips such codes before calling here
    this.checking.set(true);
    try {
      const result = await this.api.checkIn(activity.id, code);
      // The check-in is saved whatever the screen shows now; keep the count right for that activity.
      this.activities.update((list) =>
        list.map((a) => (a.id === activity.id ? { ...a, attendeeCount: result.attendeeCount } : a)),
      );
      // A list request that started before this check-in would bring back the old count: reload.
      if (this.loading()) void this.load();
      if (this.selectedId() !== activity.id) return; // staff moved to another activity meanwhile
      this.outcome.set({ kind: result.alreadyCheckedIn ? 'repeat' : 'ok', result });
      if (result.alreadyCheckedIn) {
        this.toast.info('حضور مسجّل مسبقاً', `${result.fullNameAr} (${result.membershipNumber})`);
      } else {
        this.toast.success('تم تسجيل الحضور', `${result.fullNameAr} · +${result.pointsAwarded} نقطة`);
      }
      if (!result.alreadyCheckedIn) void this.loadAttendees(activity.id); // a failure here is not a failed check-in
    } catch (e) {
      if (this.selectedId() !== activity.id) return;
      const msg = checkInErrorMessage(e);
      this.outcome.set({ kind: 'error', code, message: msg });
      this.toast.error('تعذر تسجيل الحضور', msg);
    } finally {
      this.checking.set(false);
      this.processNext();
    }
  }

  /**
   * Starts the next queued code, in arrival order. Each carries the activity it was scanned for, so a
   * selection change is safe; codes for an activity deleted meanwhile are dropped here, in a loop.
   */
  private processNext(): void {
    let next = this.queue.shift();
    while (next && !this.activities().some((a) => a.id === next?.activityId)) next = this.queue.shift();
    this.queued.set(this.queue.length);
    if (next) void this.process(next.activityId, next.code);
  }

  private async loadAttendees(activityId: string): Promise<void> {
    const seq = ++this.attendeesSeq;
    this.attendeesError.set(null);
    this.attendeesInFlight++;
    try {
      const list = await this.api.attendees(activityId);
      if (seq === this.attendeesSeq && this.selectedId() === activityId) {
        this.attendees.set(list);
        // Self check-ins happen on members' phones: keep the activity's count in step with the list.
        this.activities.update((all) => all.map((a) => (a.id === activityId ? { ...a, attendeeCount: list.length } : a)));
      }
    } catch {
      if (seq === this.attendeesSeq && this.selectedId() === activityId) {
        this.attendeesError.set('تعذر تحديث سجل الحضور. التسجيلات محفوظة، وسيظهر السجل عند التحديث التالي.');
      }
    } finally {
      this.attendeesInFlight--;
    }
  }

  protected openForm(a: AdminActivity | null): void {
    this.formSession++;
    this.formError.set(null);
    this.minStartsAt.set(toRiyadhInput(new Date().toISOString()));
    this.editing.set(a);
    this.formOpen.set(true);
    this.formDialog().nativeElement.showModal();
  }

  protected onFormClosed(): void {
    this.formSession++;
    this.editing.set(null);
    this.formError.set(null);
    this.formOpen.set(false); // destroy the form so the next open starts from fresh values
  }

  protected async saveForm(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    const session = this.formSession;
    const data = new FormData(event.target as HTMLFormElement);
    const startsAtRaw = field(data, 'startsAt');
    const startsAtIso = fromRiyadhInput(startsAtRaw);
    const current = this.editing();
    const unchangedPast = current && toRiyadhInput(current.startsAt) === startsAtRaw;
    if (!unchangedPast && new Date(startsAtIso).getTime() < Date.now() - 60_000) {
      const msg = 'لا يمكن اختيار موعد في الماضي.';
      this.formError.set(msg);
      this.toast.warning('موعد غير صالح', msg);
      return;
    }
    const body = {
      titleAr: field(data, 'titleAr').trim(),
      type: field(data, 'type') as ActivityType,
      startsAt: startsAtIso,
      points: Number(field(data, 'points') || 0),
      minLevel: Number(field(data, 'minLevel') || 1),
    };
    this.saving.set(true);
    this.formError.set(null);
    this.error.set(null); // a retry replaces any error left by an earlier, closed form
    try {
      if (current) {
        await this.api.updateActivity(current.id, body);
        this.toast.success('تم التحديث', `تم تحديث الفعالية «${body.titleAr}».`);
      } else {
        await this.api.createActivity(body);
        this.toast.success('تمت الإضافة', `تم إنشاء الفعالية «${body.titleAr}».`);
      }
      if (session === this.formSession) this.formDialog().nativeElement.close();
      await this.load();
    } catch (e) {
      // Keep the form open with the typed values and show why, inside the dialog that sent it.
      const detail = e instanceof HttpErrorResponse ? String((e.error as { detail?: string } | null)?.detail ?? '') : '';
      const msg = detail.includes('cannot be in the past') ? 'لا يمكن اختيار موعد في الماضي.' : errorMessage(e);
      if (session === this.formSession) this.formError.set(msg);
      else this.error.set(msg);
      this.toast.error('تعذر حفظ الفعالية', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected remove(a: AdminActivity): void {
    this.warning.confirm(
      `حذف الفعالية «${a.titleAr}»؟ لا يمكن التراجع عن هذا الإجراء.`,
      () => void this.executeRemove(a),
      undefined,
      'حذف الفعالية',
      'danger',
      'حذف الفعالية',
      'إلغاء',
    );
  }

  private async executeRemove(a: AdminActivity): Promise<void> {
    try {
      await this.api.deleteActivity(a.id);
      if (this.selectedId() === a.id) this.selectedId.set(null);
      this.toast.success('تم الحذف', `تم حذف الفعالية «${a.titleAr}».`);
      await this.load();
    } catch (e) {
      const msg = errorMessage(e);
      this.error.set(msg);
      this.toast.error('تعذر الحذف', msg);
    }
  }

  private async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.api.activities();
      if (seq === this.loadSeq) this.activities.set(list); // ignore answers from an older refresh
    } catch (e) {
      if (seq === this.loadSeq) this.error.set(errorMessage(e));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }
}

/** Text value of a form field ('' when missing; file inputs are not used on this page). */
function field(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}

/** Arabic explanation for a failed staff check-in, based on the server's ProblemDetail text. */
function checkInErrorMessage(e: unknown): string {
  const detail = e instanceof HttpErrorResponse ? String((e.error as { detail?: string } | null)?.detail ?? '') : '';
  if (detail.startsWith('Unknown membership number')) return 'رقم العضوية غير مسجّل. تحقق من الرقم.';
  if (detail.startsWith('No active member')) {
    return 'العضوية غير نشطة (منتهية أو موقوفة أو بانتظار السداد). وجّه العضو لمكتب العضويات.';
  }
  if (detail.startsWith('Minimum level required:')) {
    const req = Number(detail.replace('Minimum level required:', '').trim()) || 2;
    const lvl = IMPACT_LEVELS.find((l) => l.level === req);
    return lvl
      ? `يتطلب هذا النشاط المستوى ${lvl.level} (${lvl.title} — ${lvl.minPoints} نقطة أثر) على الأقل.`
      : `يتطلب هذا النشاط المستوى ${req} على الأقل.`;
  }
  if (detail.startsWith('Expected a membership number')) return 'هذا ليس رقم عضوية بصيغة ATH-00000000.';
  return errorMessage(e);
}

const IMPACT_LEVELS = [
  { level: 1, title: 'مبادر', minPoints: 0, option: 'المستوى 1 — مبادر (الجميع · 0+ نقطة)' },
  { level: 2, title: 'مساهم', minPoints: 50, option: 'المستوى 2 — مساهم (50+ نقطة)' },
  { level: 3, title: 'مؤثّر', minPoints: 150, option: 'المستوى 3 — مؤثّر (150+ نقطة)' },
  { level: 4, title: 'قائد أثر', minPoints: 300, option: 'المستوى 4 — قائد أثر (300+ نقطة)' },
] as const;
