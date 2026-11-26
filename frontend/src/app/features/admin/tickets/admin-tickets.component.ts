import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime, DEPARTMENT, departmentLabel, intentLabel, num, priorityBadge, TICKET_STATUS } from '../admin-format';
import { Department, StaffMember, TicketRow, TicketStatus } from '../admin.models';

const PRIORITY_ORDER: Record<string, number> = { HIGH: 0, NORMAL: 1, LOW: 2 };
const rank = (t: TicketRow) => PRIORITY_ORDER[t.priority ?? 'NORMAL'] ?? 1;

/** /admin/tickets — triage queue for tickets the AI assistant opened when it could not answer. */
@Component({
  selector: 'athar-admin-tickets',
  standalone: true,
  template: `
    <header>
      <h1 class="text-2xl font-bold text-slate-900 sm:text-3xl">تذاكر الدعم من المساعد الذكي</h1>
      <p class="mt-1 text-sm text-slate-600">
        أسئلة لم يجد لها المساعد إجابة موثقة في اللوائح فحوّلها للقسم المختص. النصوص منقّحة تلقائياً من البيانات الشخصية.
      </p>
    </header>

    <div class="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500">الحالة</legend>
        <div class="mt-2 flex flex-wrap gap-2">
          @for (opt of statusOptions; track opt.label) {
            <label class="cursor-pointer">
              <input type="radio" name="t-status" class="peer visually-hidden" [checked]="status() === opt.value" (change)="setStatus(opt.value)" />
              <span class="inline-block rounded-full border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 peer-checked:border-emerald-700 peer-checked:bg-emerald-700 peer-checked:text-white">{{ opt.label }}</span>
            </label>
          }
        </div>
      </fieldset>
      <fieldset>
        <legend class="text-xs font-semibold text-slate-500">القسم</legend>
        <div class="mt-2 flex flex-wrap gap-2">
          @for (opt of departmentOptions; track opt.label) {
            <label class="cursor-pointer">
              <input type="radio" name="t-dept" class="peer visually-hidden" [checked]="department() === opt.value" (change)="setDepartment(opt.value)" />
              <span class="inline-block rounded-full border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white">{{ opt.label }}</span>
            </label>
          }
        </div>
      </fieldset>
    </div>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ error() }}</p>
    }

    <p class="mt-4 text-sm text-slate-600" aria-live="polite">{{ num(sorted().length) }} تذكرة</p>
    <ul class="mt-2 space-y-3" [attr.aria-busy]="loading()">
      @for (t of sorted(); track t.id) {
        <li>
          <article class="rounded-2xl border bg-white p-4 shadow-sm" [class]="t.priority === 'HIGH' && t.status !== 'CLOSED' ? 'border-red-200 border-s-4 border-s-red-500' : 'border-slate-200'">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="rounded-md px-2 py-0.5 font-bold" [class]="priorityBadge(t.priority).tone">أولوية {{ priorityBadge(t.priority).label }}</span>
              <span class="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{{ departmentLabel(t.department) }}</span>
              <span class="rounded-md px-2 py-0.5 font-semibold" [class]="TICKET_STATUS[t.status].tone">{{ TICKET_STATUS[t.status].label }}</span>
              <span class="ms-auto font-mono text-slate-400" dir="ltr">#{{ t.id }}</span>
            </div>
            <h2 class="mt-3 font-bold text-slate-900">{{ t.summaryAr ?? t.questionRedacted }}</h2>
            <p class="mt-1 line-clamp-2 text-sm text-slate-600">{{ t.questionRedacted }}</p>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <p class="text-xs text-slate-500">
                {{ dateTime(t.createdAt) }} · {{ intentLabel(t.intent) }}
                @if (t.membershipNumber) { · عضوية <span class="font-mono" dir="ltr">{{ t.membershipNumber }}</span> }
                @if (t.requesterName) { · مقدم الطلب: <span class="font-semibold text-slate-700">{{ t.requesterName }}</span> }
                @if (t.requesterEmail) { · <span dir="ltr">{{ t.requesterEmail }}</span> }
                @if (assigneeName(t.assignedTo); as owner) { · المسؤول: <span class="font-semibold text-slate-700">{{ owner }}</span> }
                @if (t.staffNote) { · <span class="text-slate-700">📝 يوجد ملاحظة</span> }
              </p>
              <div class="flex flex-wrap gap-2">
                @if (t.status === 'OPEN') {
                  <button type="button" (click)="quick(t, 'IN_PROGRESS')" [disabled]="isBusy(t.id)" class="rounded-lg disabled:opacity-50 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-50">بدء المعالجة</button>
                }
                @if (t.status !== 'CLOSED') {
                  <button type="button" (click)="quick(t, 'CLOSED')" [disabled]="isBusy(t.id)" class="rounded-lg disabled:opacity-50 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50">إغلاق</button>
                }
                <button type="button" (click)="open(t)" [disabled]="isBusy(t.id)" class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50">التفاصيل</button>
              </div>
            </div>
          </article>
        </li>
      } @empty {
        <li class="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          {{ loading() ? 'جارٍ التحميل…' : 'لا توجد تذاكر بهذه التصفية.' }}
        </li>
      }
    </ul>

    <dialog #detailDialog closedby="any" (close)="onDialogClosed()" class="m-auto w-full max-w-2xl rounded-2xl p-0 shadow-xl">
      @if (active(); as t) {
        <form (submit)="save($event, t)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="font-mono text-xs text-slate-400" dir="ltr">#{{ t.id }}</p>
              <h2 class="text-lg font-bold text-slate-900">{{ t.summaryAr ?? 'تذكرة دعم' }}</h2>
            </div>
            <button type="button" (click)="detailDialog.close()" class="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="إغلاق">✕</button>
          </div>

          <dl class="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt class="text-xs text-slate-500">القسم</dt><dd class="font-semibold">{{ departmentLabel(t.department) }}</dd></div>
            <div><dt class="text-xs text-slate-500">الأولوية</dt><dd class="font-semibold">{{ priorityBadge(t.priority).label }}</dd></div>
            <div><dt class="text-xs text-slate-500">النوع</dt><dd class="font-semibold">{{ intentLabel(t.intent) }}</dd></div>
            <div><dt class="text-xs text-slate-500">رقم العضوية</dt><dd class="font-mono font-semibold" dir="ltr">{{ t.membershipNumber ?? '—' }}</dd></div>
            @if (t.requesterName) {
              <div class="col-span-2"><dt class="text-xs text-slate-500">الاسم المدخل للدعم</dt><dd class="font-semibold">{{ t.requesterName }}</dd></div>
            }
            @if (t.requesterEmail) {
              <div class="col-span-2"><dt class="text-xs text-slate-500">البريد الإلكتروني للتواصل</dt><dd class="font-mono" dir="ltr">{{ t.requesterEmail }}</dd></div>
            }
            <div class="col-span-2"><dt class="text-xs text-slate-500">أُنشئت</dt><dd>{{ dateTime(t.createdAt) }}</dd></div>
            <div class="col-span-2"><dt class="text-xs text-slate-500">آخر تحديث</dt><dd>{{ dateTime(t.updatedAt) }}</dd></div>
          </dl>

          <section class="mt-4 rounded-xl bg-slate-50 p-4">
            <h3 class="text-xs font-semibold text-slate-500">سؤال صاحب الطلب (منقّح)</h3>
            <p class="mt-1 whitespace-pre-line text-slate-900">{{ t.questionRedacted }}</p>
            <p class="mt-2 text-xs text-slate-500">
              الرموز مثل [PHONE] و[EMAIL] و[NATIONAL_ID] و[IBAN] تعني أن المساعد حجب بيانات شخصية قبل الحفظ.
            </p>
          </section>

          <fieldset class="mt-5">
            <legend class="text-sm font-semibold text-slate-800">حالة التذكرة</legend>
            <div class="mt-2 flex flex-wrap gap-4">
              @for (s of statuses; track s) {
                <label class="flex items-center gap-2 text-sm">
                  <input type="radio" name="status" [value]="s" [checked]="t.status === s" class="h-4 w-4 accent-emerald-700" />
                  {{ TICKET_STATUS[s].label }}
                </label>
              }
            </div>
          </fieldset>

          <div class="mt-4">
            <label for="ticket-assignee" class="block text-sm font-semibold text-slate-800">المسؤول عن التذكرة</label>
            <div class="select-wrapper mt-1">
              <select
              id="ticket-assignee"
              name="assignedTo"
              [value]="selectedAssignee()"
              (change)="onAssigneeChange($any($event.target).value)"
              class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="" [selected]="selectedAssignee() === ''">غير مسند</option>
              @for (s of assigneeOptions(); track s.id) {
                <option [value]="s.id" [selected]="selectedAssignee() === s.id">{{ s.fullNameAr }}</option>
              }
            </select>
              <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </div>
          </div>

          <div class="mt-4">
            <label for="ticket-note" class="block text-sm font-semibold text-slate-800">ملاحظة داخلية للفريق</label>
            <p class="text-xs text-slate-500">لا تكتب بيانات شخصية هنا (رقم جوال، هوية، إيميل).</p>
            <textarea id="ticket-note" name="staffNote" rows="3" maxlength="2000" [value]="t.staffNote ?? ''" class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"></textarea>
          </div>

          @if (dialogError()) {
            <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{{ dialogError() }}</p>
          }
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" (click)="detailDialog.close()" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">إلغاء</button>
            <button type="submit" [disabled]="saving() || isBusy(t.id)" class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{{ saving() ? 'جارٍ الحفظ…' : 'حفظ' }}</button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class AdminTicketsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');

  protected readonly statusOptions: { value: TicketStatus | null; label: string }[] = [
    { value: 'OPEN', label: 'مفتوحة' },
    { value: 'IN_PROGRESS', label: 'قيد المعالجة' },
    { value: 'CLOSED', label: 'مغلقة' },
    { value: null, label: 'الكل' },
  ];
  protected readonly departmentOptions: { value: Department | null; label: string }[] = [
    { value: null, label: 'كل الأقسام' },
    ...(Object.keys(DEPARTMENT) as Department[]).map((d) => ({ value: d, label: DEPARTMENT[d] })),
  ];
  protected readonly statuses: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'CLOSED'];

  protected readonly tickets = signal<TicketRow[]>([]);
  protected readonly staff = signal<StaffMember[]>([]);
  protected readonly status = signal<TicketStatus | null>('OPEN');
  protected readonly department = signal<Department | null>(null);
  protected readonly active = signal<TicketRow | null>(null);
  protected readonly selectedAssignee = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Save errors for the open ticket are shown inside the dialog, which stays open. */
  protected readonly dialogError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** Tickets with an update in flight: one update per ticket at a time, so a later click cannot be overtaken. */
  private readonly busyIds = signal<ReadonlySet<string>>(new Set());

  /** Preserves an active ticket's assignee option even if staff() fails or has not loaded yet. */
  protected readonly assigneeOptions = computed<StaffMember[]>(() => {
    const list = this.staff();
    const currentId = this.active()?.assignedTo;
    if (!currentId || list.some((s) => s.id === currentId)) return list;
    return [{ id: currentId, fullNameAr: 'المسؤول الحالي' }, ...list];
  });

  /** High priority first, then oldest first inside the same priority (first in, first served). */
  protected readonly sorted = computed(() =>
    [...this.tickets()].sort(
      (a, b) => rank(a) - rank(b) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    ),
  );

  protected readonly TICKET_STATUS = TICKET_STATUS;
  protected readonly priorityBadge = priorityBadge;
  protected readonly departmentLabel = departmentLabel;
  protected readonly intentLabel = intentLabel;
  protected readonly dateTime = dateTime;
  protected readonly num = num;

  private loadSeq = 0;
  /** Bumped on every open/close of the dialog so a late save only closes the session that sent it. */
  private dialogSession = 0;
  private assigneeDirty = false;

  ngOnInit(): void {
    const dept = this.route.snapshot.queryParamMap.get('department') as Department | null;
    if (dept && dept in DEPARTMENT) this.department.set(dept);
    void this.loadStaff();
    void this.load();
  }

  protected assigneeName(id: string | null): string | null {
    if (!id) return null;
    return this.staff().find((s) => s.id === id)?.fullNameAr ?? null;
  }

  private async loadStaff(): Promise<void> {
    try {
      this.staff.set(await this.api.staff());
    } catch {
      // Non-fatal: triage works even if staff directory fails to load.
    }
  }

  protected isBusy(id: string): boolean {
    return this.busyIds().has(id);
  }

  protected setStatus(value: TicketStatus | null): void {
    this.status.set(value);
    void this.load();
  }

  protected setDepartment(value: Department | null): void {
    this.department.set(value);
    void this.load();
  }

  protected open(t: TicketRow): void {
    // While a save for this ticket is running its row is about to change: opening now would show
    // the old note, and a later save would send it back and undo the new one.
    if (this.isBusy(t.id)) return;
    this.dialogSession++;
    this.dialogError.set(null);
    this.assigneeDirty = false;
    this.selectedAssignee.set(t.assignedTo ?? '');
    this.active.set(t);
    this.dialog().nativeElement.showModal();
  }

  protected onAssigneeChange(value: string): void {
    this.selectedAssignee.set(value);
    this.assigneeDirty = true;
  }

  protected onDialogClosed(): void {
    this.dialogSession++;
    this.active.set(null);
    this.assigneeDirty = false;
    this.selectedAssignee.set('');
    this.dialogError.set(null);
  }

  protected async quick(t: TicketRow, status: TicketStatus): Promise<void> {
    const failure = await this.apply(t, { status }, status === 'CLOSED' ? `أُغلقت التذكرة #${t.id}` : `بدأت معالجة التذكرة #${t.id}`);
    if (failure) this.error.set(failure);
  }

  protected async save(event: Event, t: TicketRow): Promise<void> {
    event.preventDefault();
    const session = this.dialogSession;
    const data = new FormData(event.target as HTMLFormElement);
    const chosen = data.get('status') as TicketStatus;
    const note = String(data.get('staffNote') ?? '');
    const assignee = this.selectedAssignee();
    const currentAssignee = t.assignedTo ?? '';
    const assigneeChanged = this.assigneeDirty && assignee !== currentAssignee;
    if (chosen === t.status && note === (t.staffNote ?? '') && !assigneeChanged) {
      this.dialog().nativeElement.close(); // nothing changed: no request needed
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    // Send the status only if staff changed it in this dialog: otherwise a note-only save could undo
    // a quick action (e.g. "close") that finished while the dialog was open.
    const failure = await this.apply(
      t,
      {
        status: chosen !== t.status ? chosen : undefined,
        // Likewise send the note only if it was edited here, so it never overwrites a newer one.
        staffNote: note !== (t.staffNote ?? '') ? note : undefined,
        assignedTo: assigneeChanged ? assignee : undefined,
      },
      `تم تحديث التذكرة #${t.id}`,
    );
    this.saving.set(false);
    if (session !== this.dialogSession) {
      if (failure) this.error.set(failure); // that dialog is gone; report on the page instead
      return;
    }
    if (failure) this.dialogError.set(failure); // keep the dialog open with what staff typed
    else this.dialog().nativeElement.close();
  }

  /** Returns null on success, or the error message. */
  private async apply(t: TicketRow, change: { status?: TicketStatus; staffNote?: string; assignedTo?: string }, message: string): Promise<string | null> {
    if (this.isBusy(t.id)) return 'يوجد تحديث جارٍ لهذه التذكرة، انتظر لحظة ثم أعد المحاولة.';
    this.busyIds.update((ids) => new Set(ids).add(t.id));
    this.error.set(null);
    try {
      const updated = await this.api.updateTicket(t.id, change);
      // Reconcile with the filters as they are now (staff may have switched filter while this
      // request ran): add the ticket if it now matches, drop it if it no longer does.
      const keep =
        (this.status() === null || this.status() === updated.status) &&
        (this.department() === null || this.department() === updated.department);
      this.tickets.update((list) => {
        const others = list.filter((x) => x.id !== updated.id);
        return keep ? [...others, updated] : others;
      });
      this.notice.set(message);
      // A list request that started before this change would bring the old status back: reload.
      if (this.loading()) void this.load();
      return null;
    } catch (e) {
      return errorMessage(e);
    } finally {
      this.busyIds.update((ids) => {
        const next = new Set(ids);
        next.delete(t.id);
        return next;
      });
    }
  }

  private async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.api.tickets({ status: this.status(), department: this.department() });
      if (seq === this.loadSeq) this.tickets.set(list); // ignore answers for an older filter
    } catch (e) {
      if (seq === this.loadSeq) this.error.set(errorMessage(e));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }
}
