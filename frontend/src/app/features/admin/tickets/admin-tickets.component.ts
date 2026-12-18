import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ToastService } from '../../../core/services/toast.service';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime, DEPARTMENT, departmentLabel, intentLabel, num, priorityBadge, TICKET_PRIORITY, TICKET_STATUS } from '../admin-format';
import { Department, StaffMember, TicketMessage, TicketPriority, TicketRow, TicketStatus } from '../admin.models';

const PRIORITY_ORDER: Record<string, number> = { HIGH: 0, NORMAL: 1, LOW: 2 };
const rank = (t: TicketRow) => PRIORITY_ORDER[t.priority ?? 'NORMAL'] ?? 1;
const closedRank = (t: TicketRow) => (t.status === 'CLOSED' ? 1 : 0);

/** /admin/tickets — triage queue and two-way conversation workspace for support tickets. */
@Component({
  selector: 'athar-admin-tickets',
  standalone: true,
  template: `
    <header class="border-b border-[#f0f2f7] pb-5">
      <p class="text-xs font-bold text-[#3D3D96]">صندوق الدعم والمتابعة</p>
      <h1 class="mt-1 text-2xl font-extrabold text-[#23224E] sm:text-3xl">تذاكر الدعم والمحادثات</h1>
      <p class="mt-1 text-sm text-[#666666]">
        تواصل مع صاحب التذكرة مباشرة، وعند إرسال ردك تنتقل التذكرة تلقائياً إلى «بانتظار رد العضو». النصوص منقّحة تلقائياً من البيانات الشخصية.
      </p>
    </header>

    <div class="mt-5 grid gap-3 rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/80 p-4 sm:grid-cols-3">
      <div>
        <label for="t-status" class="text-xs font-bold text-[#666666]">الحالة</label>
        <div class="select-wrapper mt-1.5">
          <select id="t-status" class="min-h-11 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm font-semibold text-[#23224E]" (change)="setStatus(statusOptions[$any($event.target).selectedIndex].value)">
            @for (opt of statusOptions; track opt.label) {
              <option [selected]="status() === opt.value">{{ opt.label }}</option>
            }
          </select>
          <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </div>
      </div>
      <div>
        <label for="t-dept" class="text-xs font-bold text-[#666666]">القسم</label>
        <div class="select-wrapper mt-1.5">
          <select id="t-dept" class="min-h-11 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm font-semibold text-[#23224E]" (change)="setDepartment(departmentOptions[$any($event.target).selectedIndex].value)">
            @for (opt of departmentOptions; track opt.label) {
              <option [selected]="department() === opt.value">{{ opt.label }}</option>
            }
          </select>
          <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </div>
      </div>
      <div>
        <label for="t-priority" class="text-xs font-bold text-[#666666]">الأولوية</label>
        <div class="select-wrapper mt-1.5">
          <select id="t-priority" class="min-h-11 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 text-sm font-semibold text-[#23224E]" (change)="setPriority(priorityOptions[$any($event.target).selectedIndex].value)">
            @for (opt of priorityOptions; track opt.label) {
              <option [selected]="priority() === opt.value">{{ opt.label }}</option>
            }
          </select>
          <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </div>
      </div>
    </div>

    @if (notice()) {
      <p role="status" class="mt-4 rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert" class="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
    }

    <p class="mt-5 text-sm font-semibold text-[#666666]" aria-live="polite">{{ num(sorted().length) }} تذكرة</p>
    <ul class="mt-2.5 space-y-3" [attr.aria-busy]="loading()">
      @for (t of sorted(); track t.id) {
        <li>
          <article
            class="ui-card ui-reveal rounded-2xl border border-[#e5e7eb] bg-white p-5"
            [style.border-inline-start]="t.priority === 'HIGH' && t.status !== 'CLOSED' ? '4px solid var(--cxa-error)' : null"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="rounded-md px-2.5 py-0.5 font-bold" [class]="priorityBadge(t.priority).tone">أولوية {{ priorityBadge(t.priority).label }}</span>
              <span class="rounded-md bg-[#f4f6fb] px-2.5 py-0.5 font-semibold text-[#23224E]">{{ departmentLabel(t.department) }}</span>
              <span class="rounded-md px-2.5 py-0.5 font-semibold" [class]="TICKET_STATUS[t.status].tone">{{ TICKET_STATUS[t.status].label }}</span>
              @if (t.memberId) {
                <span class="rounded-md bg-[#1E7A4D]/8 px-2 py-0.5 font-semibold text-[#1E7A4D]">عضو مسجّل</span>
              } @else {
                <span class="rounded-md bg-[#f4f6fb] px-2 py-0.5 font-semibold text-[#666666]">زائر</span>
              }
              <span class="ms-auto font-mono text-[#666666]" dir="ltr" [title]="'' + t.id">#{{ ('' + t.id).slice(0, 8) }}</span>
            </div>
            <h2 class="mt-3 text-base font-extrabold text-[#23224E]">{{ t.summaryAr ?? t.questionRedacted }}</h2>
            <p class="mt-1 line-clamp-2 text-sm text-[#666666]">{{ t.questionRedacted }}</p>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f2f7] pt-3.5">
              <p class="text-xs text-[#666666]">
                {{ dateTime(t.createdAt) }} · {{ intentLabel(t.intent) }}
                @if (t.membershipNumber) { · عضوية <span class="font-mono font-semibold text-[#23224E]" dir="ltr">{{ t.membershipNumber }}</span> }
                @if (t.requesterName) { · مقدم الطلب: <span class="font-semibold text-[#23224E]">{{ t.requesterName }}</span> }
                @if (t.requesterEmail) { · <span dir="ltr">{{ t.requesterEmail }}</span> }
                @if (assigneeName(t.assignedTo); as owner) { · المسؤول: <span class="font-semibold text-[#23224E]">{{ owner }}</span> }
                @if (t.staffNote) { · <span class="font-semibold text-[#3D3D96]">ملاحظة داخلية</span> }
              </p>
              <div class="flex flex-wrap gap-2">
                @if (t.status === 'OPEN') {
                  <button type="button" (click)="quick(t, 'IN_PROGRESS')" [disabled]="isBusy(t.id)" class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50">بدء المعالجة</button>
                }
                @if (t.status !== 'CLOSED' && !t.memberId) {
                  <button type="button" (click)="quick(t, 'CLOSED')" [disabled]="isBusy(t.id)" class="rounded-xl border border-[#1E7A4D]/20 bg-[#1E7A4D]/5 px-3 py-1.5 text-xs font-bold text-[#1E7A4D] transition hover:bg-[#1E7A4D] hover:text-white disabled:opacity-50">إغلاق</button>
                }
                <button type="button" (click)="open(t)" [disabled]="isBusy(t.id)" class="rounded-xl bg-[#23224E] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-50">التفاصيل والمحادثة</button>
              </div>
            </div>
          </article>
        </li>
      } @empty {
        <li class="ui-card ui-reveal rounded-2xl border border-dashed border-[#d1d5db] bg-[#f8f9fa]/60 p-10 text-center text-sm text-[#666666]">
          {{ loading() ? 'جارٍ التحميل…' : 'لا توجد تذاكر بهذه التصفية.' }}
        </li>
      }
    </ul>

    <dialog #detailDialog closedby="any" aria-labelledby="ticket-detail-title" (close)="onDialogClosed()" class="m-auto w-full max-w-3xl rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none">
      @if (active(); as t) {
        <div class="flex max-h-[88dvh] flex-col">
          <!-- Modal Header -->
          <div class="flex items-start justify-between gap-4 border-b border-[#e5e7eb] bg-[#f8f9fa] px-6 py-4">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="rounded-md px-2 py-0.5 font-bold" [class]="TICKET_STATUS[t.status].tone">{{ TICKET_STATUS[t.status].label }}</span>
                <span class="rounded-md bg-white px-2 py-0.5 font-semibold text-[#23224E] ring-1 ring-[#e5e7eb]">{{ departmentLabel(t.department) }}</span>
                <span class="font-mono text-[#666666]" dir="ltr" [title]="'' + t.id">#{{ ('' + t.id).slice(0, 8) }}</span>
              </div>
              <h1 id="ticket-detail-title" class="mt-2 text-lg font-extrabold text-[#23224E]">{{ t.summaryAr ?? 'تذكرة دعم' }}</h1>
            </div>
            <button type="button" (click)="detailDialog.close()" class="inline-grid h-10 w-10 place-items-center rounded-xl text-[#666666] transition hover:bg-white hover:text-[#23224E]" aria-label="إغلاق"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
          </div>

          <div role="tablist" aria-label="أقسام التذكرة" class="flex gap-1 border-b border-[#e5e7eb] bg-[#f8f9fa] px-4" (keydown.arrowleft)="toggleAdminTab()" (keydown.arrowright)="toggleAdminTab()">
            <button type="button" role="tab" id="admin-tab-details" aria-controls="admin-panel-details" [attr.aria-selected]="adminTab() === 'details'" [attr.tabindex]="adminTab() === 'details' ? 0 : -1" (click)="adminTab.set('details')"
              class="-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-bold transition"
              [class]="adminTab() === 'details' ? 'border-[#3D3D96] text-[#3D3D96]' : 'border-transparent text-[#666666] hover:text-[#23224E]'">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
              التفاصيل والإدارة
            </button>
            <button type="button" role="tab" id="admin-tab-chat" aria-controls="admin-panel-chat" [attr.aria-selected]="adminTab() === 'chat'" [attr.tabindex]="adminTab() === 'chat' ? 0 : -1" (click)="adminTab.set('chat')"
              class="-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-bold transition"
              [class]="adminTab() === 'chat' ? 'border-[#3D3D96] text-[#3D3D96]' : 'border-transparent text-[#666666] hover:text-[#23224E]'">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
              المحادثة
              <span class="rounded-full bg-[#3D3D96]/10 px-2 text-xs tabular-nums text-[#3D3D96]">{{ num(messages().length) }}</span>
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-6">
            <div id="admin-panel-details" role="tabpanel" aria-labelledby="admin-tab-details" class="space-y-5" [hidden]="adminTab() !== 'details'">
            <!-- Metadata -->
            <dl class="grid grid-cols-2 gap-3 rounded-xl border border-[#e5e7eb] bg-[#f8f9fa]/60 p-4 text-sm sm:grid-cols-4">
              <div><dt class="text-xs text-[#666666]">الأولوية</dt><dd class="mt-0.5 font-bold text-[#23224E]">{{ priorityBadge(t.priority).label }}</dd></div>
              <div><dt class="text-xs text-[#666666]">النوع</dt><dd class="mt-0.5 font-bold text-[#23224E]">{{ intentLabel(t.intent) }}</dd></div>
              <div><dt class="text-xs text-[#666666]">رقم العضوية</dt><dd class="mt-0.5 font-mono font-bold text-[#23224E]" dir="ltr">{{ t.membershipNumber ?? 'زائر' }}</dd></div>
              <div><dt class="text-xs text-[#666666]">أُنشئت</dt><dd class="mt-0.5 text-xs font-semibold text-[#23224E]">{{ dateTime(t.createdAt) }}</dd></div>
              @if (t.requesterName) {
                <div class="col-span-2"><dt class="text-xs text-[#666666]">الاسم المدخل للدعم</dt><dd class="mt-0.5 font-bold text-[#23224E]">{{ t.requesterName }}</dd></div>
              }
              @if (t.requesterEmail) {
                <div class="col-span-2"><dt class="text-xs text-[#666666]">البريد الإلكتروني للتواصل</dt><dd class="mt-0.5 font-mono text-xs font-semibold text-[#23224E]" dir="ltr">{{ t.requesterEmail }}</dd></div>
              }
            </dl>
            <section aria-labelledby="ticket-question-title" class="rounded-xl border border-[#e5e7eb] bg-white p-4">
              <div class="flex items-center justify-between gap-2 text-xs text-[#666666]">
                <h2 id="ticket-question-title" class="font-bold text-[#3D3D96]">سؤال صاحب الطلب</h2>
                <span>{{ dateTime(t.createdAt) }}</span>
              </div>
              <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#23224E]">{{ t.questionRedacted }}</p>
            </section>
            <!-- Triage form (status, assignee, internal note) -->
            <form (submit)="save($event, t)" class="space-y-4 rounded-2xl border border-[#e5e7eb] bg-white p-4">
              <h2 class="text-sm font-extrabold text-[#23224E]">إدارة التذكرة والملاحظات الداخلية</h2>

              <fieldset>
                <legend class="text-xs font-bold text-[#666666]">حالة التذكرة</legend>
                <div class="mt-2 flex flex-wrap gap-4">
                  @for (s of statuses; track s) {
                    <label class="flex items-center gap-2 text-sm font-medium text-[#23224E]">
                      <input type="radio" name="status" [value]="s" [checked]="t.status === s" class="h-4 w-4 accent-[#3D3D96]" />
                      {{ TICKET_STATUS[s].label }}
                    </label>
                  }
                </div>
                @if (t.memberId) {
                  <p class="mt-1.5 text-xs text-[#666666]">يُفضّل أن يغلق العضو التذكرة من صفحة «تذاكري» عند اكتمال الحل، ويمكنك تعديل الحالة عند الحاجة.</p>
                }
              </fieldset>

              <fieldset>
                <legend class="text-xs font-bold text-[#666666]">أولوية التذكرة</legend>
                <div class="mt-2 flex flex-wrap gap-4">
                  @for (p of priorities; track p) {
                    <label class="flex items-center gap-2 text-sm font-medium text-[#23224E]">
                      <input type="radio" name="priority" [value]="p" [checked]="(t.priority ?? 'NORMAL') === p" class="h-4 w-4 accent-[#3D3D96]" />
                      {{ TICKET_PRIORITY[p].label }}
                    </label>
                  }
                </div>
              </fieldset>

              <div>
                <label for="ticket-assignee" class="block text-xs font-bold text-[#666666]">المسؤول عن التذكرة</label>
                <div class="select-wrapper mt-1.5">
                  <select
                    id="ticket-assignee"
                    name="assignedTo"
                    [value]="selectedAssignee()"
                    (change)="onAssigneeChange($any($event.target).value)"
                    class="w-full rounded-xl border border-[#dfe3ee] bg-white px-3 py-2 text-sm"
                  >
                    <option value="" [selected]="selectedAssignee() === ''">غير مسند</option>
                    @for (s of assigneeOptions(); track s.id) {
                      <option [value]="s.id" [selected]="selectedAssignee() === s.id">{{ s.fullNameAr }}</option>
                    }
                  </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>

              <div>
                <label for="ticket-note" class="block text-xs font-bold text-[#666666]">ملاحظة داخلية للفريق (لا يراها العضو)</label>
                <textarea id="ticket-note" name="staffNote" rows="2" maxlength="2000" [value]="t.staffNote ?? ''" class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] px-3 py-2 text-sm"></textarea>
              </div>

              @if (dialogError()) {
                <p role="alert" class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{{ dialogError() }}</p>
              }
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" (click)="detailDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#23224E] hover:bg-[#f4f6fb]">إلغاء</button>
                <button type="submit" [disabled]="saving() || isBusy(t.id)" class="rounded-xl bg-[#23224E] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#3D3D96] disabled:opacity-60">{{ saving() ? 'جارٍ الحفظ…' : 'حفظ التغييرات' }}</button>
              </div>
            </form>
            </div>
            <div id="admin-panel-chat" role="tabpanel" aria-labelledby="admin-tab-chat" [hidden]="adminTab() !== 'chat'">
            <!-- Conversation thread -->
            <section aria-label="محادثة التذكرة" class="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fa]/70">
              <div class="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3">
                <h2 class="text-sm font-extrabold text-[#23224E]">المحادثة مع صاحب الطلب</h2>
                <span class="text-xs text-[#666666]">{{ num(messages().length) }} رد</span>
              </div>

              <div class="max-h-[50dvh] min-h-40 space-y-3 overflow-y-auto p-4" [attr.aria-busy]="loadingMessages()">
                <p class="rounded-xl border-s-4 border-[#3D3D96]/40 bg-white px-3.5 py-2.5 text-xs text-[#666666]">
                  <span class="font-bold text-[#23224E]">سؤال صاحب الطلب:</span>
                  <span class="line-clamp-2 whitespace-pre-line">{{ t.questionRedacted }}</span>
                </p>

                @if (messagesError()) {
                  <div role="alert" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                    <span>{{ messagesError() }}</span>
                    <button type="button" (click)="retryLoadMessages(t.id)" class="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-red-800 ring-1 ring-red-200 hover:bg-red-100">
                      إعادة المحاولة
                    </button>
                  </div>
                }

                @for (m of messages(); track m.id) {
                  <article
                    class="max-w-[90%] rounded-xl p-3.5 text-sm"
                    [class]="m.senderType === 'STAFF'
                      ? 'me-auto border border-[#3D3D96]/20 bg-[#3D3D96] text-white'
                      : 'ms-auto border border-[#e5e7eb] bg-white text-[#23224E]'"
                  >
                    <div class="flex items-center justify-between gap-3 text-xs"
                         [class]="m.senderType === 'STAFF' ? 'text-white/75' : 'text-[#666666]'">
                      <span class="font-bold" [class]="m.senderType === 'STAFF' ? 'text-white' : 'text-[#1E7A4D]'">
                        {{ m.senderType === 'STAFF' ? m.senderNameAr + ' (الدعم)' : m.senderNameAr + ' (العضو)' }}
                      </span>
                      <span>{{ dateTime(m.createdAt) }}</span>
                    </div>
                    <p class="mt-1 whitespace-pre-line leading-relaxed">{{ m.body }}</p>
                  </article>
                }
              </div>

              @if (t.status !== 'CLOSED') {
                <div class="border-t border-[#e5e7eb] bg-white p-4 rounded-b-2xl">
                  <label for="staff-reply" class="block text-xs font-bold text-[#23224E]">إرسال رد لصاحب التذكرة</label>
                  <textarea
                    id="staff-reply"
                    rows="2"
                    maxlength="2000"
                    placeholder="اكتب ردك هنا… عند الإرسال ستتحول الحالة تلقائياً إلى «بانتظار رد العضو»."
                    [value]="replyDraft()"
                    (input)="replyDraft.set($any($event.target).value)"
                    class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] px-3 py-2 text-sm"
                  ></textarea>
                  @if (replyError()) {
                    <p role="alert" class="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{{ replyError() }}</p>
                  }
                  <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[11px] text-[#666666]">
                      {{ t.memberId ? 'تُنقّح البيانات الشخصية تلقائياً وتتحول الحالة إلى «بانتظار رد العضو».' : 'تذكرة زائر — يُسجّل الرد داخلياً ولا تتحول إلى «بانتظار رد العضو».' }}
                    </span>
                    <button
                      type="button"
                      (click)="sendReply(t)"
                      [disabled]="sendingReply() || isBusy(t.id) || !replyDraft().trim()"
                      class="rounded-xl bg-[#3D3D96] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#32327D] disabled:opacity-50"
                    >
                      {{ sendingReply() ? 'جارٍ الإرسال…' : t.memberId ? 'إرسال الرد وانتظار العضو' : 'إرسال الرد' }}
                    </button>
                  </div>
                </div>
              } @else {
                <p class="border-t border-[#e5e7eb] px-4 py-3 text-xs font-semibold text-[#666666]">التذكرة مغلقة ولا تقبل ردوداً جديدة.</p>
              }
            </section>
            </div>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class AdminTicketsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');

  protected readonly statusOptions: { value: TicketStatus | null; label: string }[] = [
    { value: null, label: 'الكل' },
    { value: 'OPEN', label: 'مفتوحة' },
    { value: 'IN_PROGRESS', label: 'قيد المعالجة' },
    { value: 'WAITING_FOR_MEMBER', label: 'بانتظار رد العضو' },
    { value: 'CLOSED', label: 'مغلقة' },
  ];
  protected readonly departmentOptions: { value: Department | null; label: string }[] = [
    { value: null, label: 'كل الأقسام' },
    ...(Object.keys(DEPARTMENT) as Department[]).map((d) => ({ value: d, label: DEPARTMENT[d] })),
  ];
  protected readonly priorityOptions: { value: TicketPriority | null; label: string }[] = [
    { value: null, label: 'كل الأولويات' },
    { value: 'HIGH', label: TICKET_PRIORITY.HIGH.label },
    { value: 'NORMAL', label: TICKET_PRIORITY.NORMAL.label },
    { value: 'LOW', label: TICKET_PRIORITY.LOW.label },
  ];
  protected readonly statuses: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_MEMBER', 'CLOSED'];
  protected readonly priorities: TicketPriority[] = ['HIGH', 'NORMAL', 'LOW'];

  protected readonly tickets = signal<TicketRow[]>([]);
  protected readonly staff = signal<StaffMember[]>([]);
  protected readonly status = signal<TicketStatus | null>(null);
  protected readonly department = signal<Department | null>(null);
  protected readonly priority = signal<TicketPriority | null>(null);
  protected readonly active = signal<TicketRow | null>(null);
  /** The ticket dialog shows details & triage or the conversation, one at a time. */
  protected readonly adminTab = signal<'details' | 'chat'>('details');
  protected readonly messages = signal<TicketMessage[]>([]);
  protected readonly loadingMessages = signal(false);
  protected readonly messagesError = signal<string | null>(null);
  protected readonly replyDraft = signal('');
  protected readonly sendingReply = signal(false);
  protected readonly replyError = signal<string | null>(null);
  protected readonly selectedAssignee = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  private readonly busyIds = signal<ReadonlySet<string>>(new Set());

  protected readonly assigneeOptions = computed<StaffMember[]>(() => {
    const list = this.staff();
    const currentId = this.active()?.assignedTo;
    if (!currentId || list.some((s) => s.id === currentId)) return list;
    return [{ id: currentId, fullNameAr: 'المسؤول الحالي' }, ...list];
  });

  protected readonly sorted = computed(() =>
    [...this.tickets()].sort(
      (a, b) =>
        closedRank(a) - closedRank(b) ||
        rank(a) - rank(b) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    ),
  );

  protected readonly TICKET_STATUS = TICKET_STATUS;
  protected readonly TICKET_PRIORITY = TICKET_PRIORITY;
  protected readonly priorityBadge = priorityBadge;
  protected readonly departmentLabel = departmentLabel;
  protected readonly intentLabel = intentLabel;
  protected readonly dateTime = dateTime;
  protected readonly num = num;

  private loadSeq = 0;
  private msgSeq = 0;
  private dialogSession = 0;
  private assigneeDirty = false;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const dept = params.get('department') as Department | null;
    if (dept && dept in DEPARTMENT) this.department.set(dept);
    const priority = params.get('priority') as TicketPriority | null;
    if (priority && priority in TICKET_PRIORITY) this.priority.set(priority);
    const status = params.get('status') as TicketStatus | null;
    if (status && this.statuses.includes(status)) this.status.set(status);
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

  protected setPriority(value: TicketPriority | null): void {
    this.priority.set(value);
    void this.load();
  }

  protected toggleAdminTab(): void {
    const next = this.adminTab() === 'details' ? 'chat' : 'details';
    this.adminTab.set(next);
    queueMicrotask(() => document.getElementById(next === 'chat' ? 'admin-tab-chat' : 'admin-tab-details')?.focus());
  }

  protected open(t: TicketRow): void {
    if (this.isBusy(t.id)) return;
    this.dialogSession++;
    this.dialogError.set(null);
    this.messagesError.set(null);
    this.replyError.set(null);
    this.replyDraft.set('');
    this.messages.set([]);
    this.assigneeDirty = false;
    this.selectedAssignee.set(t.assignedTo ?? '');
    this.active.set(t);
    this.adminTab.set('details');
    this.dialog().nativeElement.showModal();
    void this.loadMessages(t.id);
  }

  protected retryLoadMessages(ticketId: string): void {
    void this.loadMessages(ticketId);
  }

  private async loadMessages(ticketId: string): Promise<void> {
    const seq = ++this.msgSeq;
    const session = this.dialogSession;
    this.loadingMessages.set(true);
    this.messagesError.set(null);
    try {
      const list = await this.api.ticketMessages(ticketId);
      if (seq === this.msgSeq && session === this.dialogSession && this.active()?.id === ticketId) {
        this.messages.update((existing) => this.mergeMessages(list, existing));
      }
    } catch (e) {
      if (seq === this.msgSeq && session === this.dialogSession && this.active()?.id === ticketId) {
        this.messagesError.set(errorMessage(e));
      }
    } finally {
      if (seq === this.msgSeq && session === this.dialogSession) {
        this.loadingMessages.set(false);
      }
    }
  }

  private mergeMessages(fetched: TicketMessage[], existing: TicketMessage[]): TicketMessage[] {
    const byId = new Map<string, TicketMessage>();
    for (const m of fetched) byId.set(m.id, m);
    for (const m of existing) {
      if (!byId.has(m.id)) byId.set(m.id, m);
    }
    return [...byId.values()].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }

  protected async sendReply(t: TicketRow): Promise<void> {
    const submitted = this.replyDraft();
    const body = submitted.trim();
    if (!body || this.sendingReply() || this.isBusy(t.id)) return;
    const session = this.dialogSession;
    const ticketId = t.id;
    this.sendingReply.set(true);
    this.busyIds.update((ids) => new Set(ids).add(ticketId));
    this.replyError.set(null);
    try {
      const created = await this.api.replyToTicket(ticketId, body);
      const latest = this.tickets().find((x) => x.id === ticketId)
        ?? (this.active()?.id === ticketId ? this.active()! : t);
      const nextStatus: TicketStatus = latest.status === 'CLOSED'
        ? 'CLOSED'
        : latest.memberId
          ? 'WAITING_FOR_MEMBER'
          : latest.status === 'OPEN'
            ? 'IN_PROGRESS'
            : latest.status;
      const updated: TicketRow = {
        ...latest,
        status: nextStatus,
        updatedAt: created.createdAt ?? new Date().toISOString(),
      };
      this.reconcileTicket(updated);
      if (this.loading()) void this.load();
      if (session === this.dialogSession && this.active()?.id === ticketId) {
        this.messages.update((list) => this.mergeMessages(list, [created]));
        if (this.replyDraft() === submitted) this.replyDraft.set('');
        this.active.set(updated);
      }
      const msg = updated.memberId
        ? `تم إرسال الرد على التذكرة #${ticketId} — بانتظار رد العضو.`
        : `تم تسجيل الرد على التذكرة #${ticketId}.`;
      this.notice.set(msg);
      this.toast.success('تم إرسال الرد', msg);
    } catch (e) {
      const msg = errorMessage(e);
      if (session === this.dialogSession && this.active()?.id === ticketId) {
        this.replyError.set(msg);
      } else {
        this.error.set(msg);
      }
      this.toast.error('تعذر إرسال الرد', msg);
    } finally {
      this.sendingReply.set(false);
      this.busyIds.update((ids) => {
        const next = new Set(ids);
        next.delete(ticketId);
        return next;
      });
    }
  }

  protected onAssigneeChange(value: string): void {
    this.selectedAssignee.set(value);
    this.assigneeDirty = true;
  }

  protected onDialogClosed(): void {
    this.dialogSession++;
    this.active.set(null);
    this.messages.set([]);
    this.messagesError.set(null);
    this.replyDraft.set('');
    this.replyError.set(null);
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
    const chosenPriority = data.get('priority') as TicketPriority;
    const currentPriority = t.priority ?? 'NORMAL';
    const note = String(data.get('staffNote') ?? '');
    const assignee = this.selectedAssignee();
    const currentAssignee = t.assignedTo ?? '';
    const assigneeChanged = this.assigneeDirty && assignee !== currentAssignee;
    if (chosen === t.status && chosenPriority === currentPriority && note === (t.staffNote ?? '') && !assigneeChanged) {
      this.dialog().nativeElement.close();
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    const failure = await this.apply(
      t,
      {
        status: chosen !== t.status ? chosen : undefined,
        priority: chosenPriority !== currentPriority ? chosenPriority : undefined,
        staffNote: note !== (t.staffNote ?? '') ? note : undefined,
        assignedTo: assigneeChanged ? assignee : undefined,
      },
      `تم تحديث التذكرة #${t.id}`,
    );
    this.saving.set(false);
    if (session !== this.dialogSession) {
      if (failure) this.error.set(failure);
      return;
    }
    if (failure) this.dialogError.set(failure);
    else this.dialog().nativeElement.close();
  }

  private reconcileTicket(updated: TicketRow): void {
    const keep =
      (this.status() === null || this.status() === updated.status) &&
      (this.department() === null || this.department() === updated.department) &&
      (this.priority() === null || this.priority() === updated.priority);
    this.tickets.update((list) => {
      const others = list.filter((x) => x.id !== updated.id);
      return keep ? [...others, updated] : others;
    });
  }

  private async apply(t: TicketRow, change: { status?: TicketStatus; priority?: TicketPriority; staffNote?: string; assignedTo?: string }, message: string): Promise<string | null> {
    if (this.isBusy(t.id)) return 'يوجد تحديث جارٍ لهذه التذكرة، انتظر لحظة ثم أعد المحاولة.';
    this.busyIds.update((ids) => new Set(ids).add(t.id));
    this.error.set(null);
    try {
      const updated = await this.api.updateTicket(t.id, change);
      this.reconcileTicket(updated);
      this.notice.set(message);
      this.toast.success('تم تحديث التذكرة', message);
      if (this.loading()) void this.load();
      return null;
    } catch (e) {
      const msg = errorMessage(e);
      this.toast.error('تعذر تحديث التذكرة', msg);
      return msg;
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
      const list = await this.api.tickets({ status: this.status(), department: this.department(), priority: this.priority() });
      if (seq === this.loadSeq) this.tickets.set(list);
    } catch (e) {
      if (seq === this.loadSeq) this.error.set(errorMessage(e));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }
}
