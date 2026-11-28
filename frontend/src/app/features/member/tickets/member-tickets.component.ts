import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { AfterViewInit, Component, computed, DestroyRef, effect, ElementRef, inject, OnInit, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { dateTime, departmentLabel, intentLabel, num, TICKET_STATUS } from '../../admin/admin-format';
import { Department, TicketMessage, TicketPriority, TicketStatus } from '../../admin/admin.models';

type TicketCategory = 'INQUIRY' | 'SERVICE_REQUEST' | 'COMPLAINT' | 'SUGGESTION';

interface MemberTicket {
  id: string;
  department: Department | null;
  intent: string;
  priority: TicketPriority | null;
  summaryAr: string | null;
  questionRedacted: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string | null;
}

type TicketFilter = 'LIVE' | 'CLOSED' | 'ALL';

/** /member/tickets — member's live support tickets, conversation thread, close control, and closed audit log. */
@Component({
  selector: 'athar-member-tickets',
  standalone: true,
  template: `
    <div class="cxa-page-shell">
      <section class="cxa-page-hero !py-8">
        <div class="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4">
          <div>
            <span class="cxa-eyebrow">الدعم والتواصل · سجل المراجعة</span>
            <h1 class="mt-3 text-2xl font-extrabold text-white sm:text-3xl">تذاكر الدعم الخاصة بي</h1>
            <p class="mt-2 max-w-2xl text-sm text-white/75">
              تابع تذاكرك النشطة مع فريق الجمعية، وأرسل ردودك، وأغلق التذكرة عند اكتمال الحل. تبقى التذاكر المغلقة محفوظة هنا للرجوع إليها في أي وقت.
            </p>
          </div>
          <div class="flex items-center gap-3">
            <div class="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-center backdrop-blur-sm">
              <p class="text-xs text-white/70">النشطة</p>
              <p class="text-xl font-extrabold text-white tabular-nums">{{ num(liveCount()) }}</p>
            </div>
            <div class="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-center backdrop-blur-sm">
              <p class="text-xs text-white/70">المغلقة</p>
              <p class="text-xl font-extrabold text-white tabular-nums">{{ num(closedCount()) }}</p>
            </div>
          </div>
        </div>
      </section>

      <div class="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:pt-8">
        @if (notice()) {
          <p role="status" class="mb-4 rounded-xl border border-[#323A89]/20 bg-[#323A89]/8 px-4 py-3 text-sm font-semibold text-[#323A89]">
            {{ notice() }}
          </p>
        }
        @if (error()) {
          <p role="alert" class="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            {{ error() }}
          </p>
        }

        <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="تصفية التذاكر" class="inline-flex rounded-xl border border-[#e5e7eb] bg-white p-1 shadow-xs">
            @for (tab of filterTabs; track tab.value) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="filter() === tab.value"
                (click)="setFilter(tab.value)"
                class="rounded-lg px-4 py-2 text-sm font-bold transition"
                [class]="filter() === tab.value ? 'bg-[#0b0e1d] text-white shadow-xs' : 'text-[#666666] hover:text-[#0b0e1d]'"
              >
                {{ tab.label }}
              </button>
            }
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="openCreate()"
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#323A89] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#252c6d]"
            >
              + فتح تذكرة جديدة
            </button>
            <button
              type="button"
              (click)="loadTickets()"
              [disabled]="loading()"
              class="inline-flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-4 py-2 text-sm font-semibold text-[#0b0e1d] transition hover:bg-[#f4f6fb] disabled:opacity-50"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" [class.animate-spin]="loading()" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
              </svg>
              تحديث
            </button>
          </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-12">
          <!-- Ticket list -->
          <section aria-label="قائمة تذاكري" class="lg:col-span-5">
            <ul class="space-y-3" [attr.aria-busy]="loading()">
              @for (t of filteredTickets(); track t.id) {
                <li>
                  <button
                    type="button"
                    (click)="selectTicket(t)"
                    class="w-full rounded-2xl border bg-white p-4 text-start transition"
                    [class]="selectedId() === t.id
                      ? 'border-[#323A89] ring-2 ring-[#323A89]/15 shadow-sm'
                      : 'border-[#e5e7eb] hover:border-[#323A89]/40 shadow-xs'"
                  >
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <span class="rounded-md px-2.5 py-0.5 font-bold" [class]="TICKET_STATUS[t.status].tone">
                        {{ TICKET_STATUS[t.status].label }}
                      </span>
                      <span class="rounded-md bg-[#f4f6fb] px-2 py-0.5 font-semibold text-[#0b0e1d]">
                        {{ departmentLabel(t.department) }}
                      </span>
                      <span class="ms-auto font-mono text-[11px] text-[#666666]" dir="ltr">#{{ t.id.slice(0, 8) }}</span>
                    </div>
                    <h2 class="mt-2.5 text-sm font-bold text-[#0b0e1d]">{{ t.summaryAr ?? t.questionRedacted }}</h2>
                    <p class="mt-1 line-clamp-2 text-xs text-[#666666]">{{ t.questionRedacted }}</p>
                    <p class="mt-3 border-t border-[#f0f2f7] pt-2.5 text-[11px] text-[#666666]">
                      أُنشئت {{ dateTime(t.createdAt) }}
                      @if (t.updatedAt) { · آخر تحديث {{ dateTime(t.updatedAt) }} }
                    </p>
                  </button>
                </li>
              } @empty {
                <li class="rounded-2xl border border-dashed border-[#d1d5db] bg-white p-10 text-center text-sm text-[#666666]">
                  @if (loading()) {
                    جارٍ تحميل تذاكرك…
                  } @else if (filter() === 'LIVE') {
                    لا توجد لديك تذاكر نشطة حالياً. يمكنك فتح تذكرة مباشرة عبر زر «+ فتح تذكرة جديدة» أو عبر المساعد الذكي.
                  } @else if (filter() === 'CLOSED') {
                    لا توجد تذاكر مغلقة في سجل المراجعة بعد.
                  } @else {
                    لم تفتح أي تذكرة دعم حتى الآن.
                  }
                </li>
              }
            </ul>
          </section>

          <!-- Selected ticket conversation -->
          <section aria-label="تفاصيل التذكرة والمحادثة" class="lg:col-span-7">
            @if (selected(); as t) {
              <div class="flex flex-col rounded-2xl border border-[#e5e7eb] bg-white shadow-xs">
                <header class="border-b border-[#e5e7eb] p-5">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2 text-xs">
                        <span class="rounded-md px-2.5 py-0.5 font-bold" [class]="TICKET_STATUS[t.status].tone">
                          {{ TICKET_STATUS[t.status].label }}
                        </span>
                        <span class="rounded-md bg-[#f4f6fb] px-2.5 py-0.5 font-semibold text-[#0b0e1d]">
                          {{ departmentLabel(t.department) }}
                        </span>
                        <span class="text-[#666666]">{{ intentLabel(t.intent) }}</span>
                      </div>
                      <h2 class="mt-2.5 text-lg font-extrabold text-[#0b0e1d]">{{ t.summaryAr ?? 'تذكرة دعم' }}</h2>
                      <p class="mt-1 font-mono text-xs text-[#666666]" dir="ltr">#{{ t.id }}</p>
                    </div>
                    @if (t.status !== 'CLOSED') {
                      <button
                        type="button"
                        (click)="askClose()"
                        [disabled]="closing() || sending()"
                        class="rounded-xl border border-[#012f18]/20 bg-[#012f18]/5 px-4 py-2 text-xs font-bold text-[#012f18] transition hover:bg-[#012f18] hover:text-white disabled:opacity-50"
                      >
                        إغلاق التذكرة
                      </button>
                    }
                  </div>

                  @if (t.status === 'WAITING_FOR_MEMBER') {
                    <p class="mt-4 rounded-xl border border-[#2e3bff]/25 bg-[#2e3bff]/8 px-3.5 py-2.5 text-xs font-semibold text-[#252c6d]">
                      ردّ فريق الدعم بانتظارك — يمكنك إرسال ردك بالأسفل أو إغلاق التذكرة إذا اكتمل الحل.
                    </p>
                  } @else if (t.status === 'CLOSED') {
                    <p class="mt-4 rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2.5 text-xs font-semibold text-[#666666]">
                      هذه التذكرة مغلقة ومحفوظة في سجل المراجعة للقراءة فقط.
                    </p>
                  }
                </header>

                <!-- Thread body -->
                <div class="max-h-[460px] space-y-3 overflow-y-auto bg-[#f8f9fa]/70 p-5" [attr.aria-busy]="loadingMessages()">
                  <!-- Initial question -->
                  <article class="rounded-2xl border border-[#323A89]/20 bg-white p-4 shadow-2xs">
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="font-bold text-[#323A89]">طلبك الأساسي</span>
                      <span class="text-[#666666]">{{ dateTime(t.createdAt) }}</span>
                    </div>
                    <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#0b0e1d]">{{ t.questionRedacted }}</p>
                  </article>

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
                      class="max-w-[90%] rounded-2xl p-4 text-sm shadow-2xs"
                      [class]="m.senderType === 'MEMBER'
                        ? 'me-auto border border-[#323A89]/20 bg-[#323A89] text-white'
                        : 'ms-auto border border-[#e5e7eb] bg-white text-[#0b0e1d]'"
                    >
                      <div class="flex items-center justify-between gap-3 text-xs"
                           [class]="m.senderType === 'MEMBER' ? 'text-white/75' : 'text-[#666666]'">
                        <span class="font-bold" [class]="m.senderType === 'MEMBER' ? 'text-white' : 'text-[#012f18]'">
                          {{ m.senderType === 'STAFF' ? 'فريق الجمعية · ' + m.senderNameAr : 'أنت' }}
                        </span>
                        <span>{{ dateTime(m.createdAt) }}</span>
                      </div>
                      <p class="mt-1.5 whitespace-pre-line leading-relaxed">{{ m.body }}</p>
                    </article>
                  } @empty {
                    @if (!loadingMessages() && messagesLoaded() && !messagesError()) {
                      <p class="py-4 text-center text-xs text-[#666666]">
                        لا توجد ردود بعد. سيقوم الفريق المختص بمراجعة تذكرتك والرد عليك هنا.
                      </p>
                    }
                  }
                </div>

                <!-- Reply composer -->
                @if (t.status !== 'CLOSED') {
                  <form (submit)="sendReply($event, t)" class="border-t border-[#e5e7eb] p-4">
                    <label for="member-reply" class="block text-xs font-bold text-[#0b0e1d]">إضافة رد</label>
                    <textarea
                      id="member-reply"
                      name="body"
                      rows="3"
                      required
                      maxlength="2000"
                      placeholder="اكتب ردك أو أي تفاصيل إضافية لفريق الدعم…"
                      [value]="replyDraft()"
                      (input)="replyDraft.set($any($event.target).value)"
                      class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] px-3.5 py-2.5 text-sm"
                    ></textarea>
                    @if (replyError()) {
                      <p role="alert" class="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{{ replyError() }}</p>
                    }
                    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span class="text-[11px] text-[#666666]">تُحجب البيانات الشخصية الحساسة تلقائياً حمايةً لخصوصيتك.</span>
                      <button
                        type="submit"
                        [disabled]="sending() || closing() || !replyDraft().trim()"
                        class="rounded-xl bg-[#323A89] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#252c6d] disabled:opacity-50"
                      >
                        {{ sending() ? 'جارٍ الإرسال…' : 'إرسال الرد' }}
                      </button>
                    </div>
                  </form>
                }
              </div>
            } @else {
              <div class="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-[#d1d5db] bg-white p-10 text-center">
                <p class="text-base font-bold text-[#0b0e1d]">اختر تذكرة لعرض المحادثة</p>
                <p class="mt-1 max-w-sm text-sm text-[#666666]">
                  اضغط على أي تذكرة من القائمة لمتابعة ردود فريق الجمعية أو مراجعة سجل التذاكر المغلقة.
                </p>
              </div>
            }
          </section>
        </div>
      </div>
    </div>

    <dialog #closeDialog closedby="any" aria-labelledby="close-ticket-title" class="m-auto w-full max-w-md rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (selected(); as t) {
        <div class="p-6">
          <h1 id="close-ticket-title" class="text-lg font-extrabold text-[#0b0e1d]">تأكيد إغلاق التذكرة</h1>
          <p class="mt-2 text-sm text-[#666666]">
            هل اكتمل حل طلبك «<span class="font-semibold text-[#0b0e1d]">{{ t.summaryAr ?? 'تذكرة دعم' }}</span>»؟
            بعد الإغلاق لن يمكنك إرسال ردود جديدة، وستبقى المحادثة محفوظة في سجل المراجعة.
          </p>
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" autofocus (click)="closeDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#0b0e1d] hover:bg-[#f4f6fb]">
              إلغاء
            </button>
            <button type="button" (click)="confirmClose(t)" [disabled]="closing()" class="rounded-xl bg-[#012f18] px-5 py-2 text-sm font-bold text-white hover:bg-[#01200d] disabled:opacity-50">
              {{ closing() ? 'جارٍ الإغلاق…' : 'نعم، أغلق التذكرة' }}
            </button>
          </div>
        </div>
      }
    </dialog>

    <dialog #createDialog closedby="any" aria-labelledby="new-ticket-title" (close)="onCreateClosed()" class="m-auto w-full max-w-lg rounded-2xl border border-[#e5e7eb] p-0 shadow-2xl">
      @if (createOpen()) {
        <form (submit)="createTicket($event)" class="p-6">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h1 id="new-ticket-title" class="text-lg font-extrabold text-[#0b0e1d]">فتح تذكرة دعم جديدة</h1>
              <p class="mt-1 text-xs text-[#666666]">أرسل استفسارك أو طلبك مباشرة إلى الفريق المختص.</p>
            </div>
            <button type="button" (click)="createDialog.close()" class="rounded-xl px-2.5 py-1 text-[#666666] hover:bg-[#f4f6fb]" aria-label="إغلاق">✕</button>
          </div>
          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label for="nt-dept" class="block text-xs font-bold text-[#0b0e1d]">القسم المختص</label>
              <select id="nt-dept" name="department" class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 py-2 text-sm">
                @for (d of departments; track d.value) {
                  <option [value]="d.value" [selected]="d.value === 'MEMBERSHIP'">{{ d.label }}</option>
                }
              </select>
            </div>
            <div>
              <label for="nt-cat" class="block text-xs font-bold text-[#0b0e1d]">نوع الطلب</label>
              <select id="nt-cat" name="category" class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] bg-white px-3 py-2 text-sm">
                @for (c of categories; track c.value) {
                  <option [value]="c.value" [selected]="c.value === 'INQUIRY'">{{ c.label }}</option>
                }
              </select>
            </div>
            <div class="sm:col-span-2">
              <label for="nt-subject" class="block text-xs font-bold text-[#0b0e1d]">عنوان مختصر (اختياري)</label>
              <input
                id="nt-subject"
                name="subject"
                type="text"
                maxlength="120"
                placeholder="مثال: استفسار عن رسوم التجديد"
                class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] px-3.5 py-2 text-sm"
              />
            </div>
            <div class="sm:col-span-2">
              <label for="nt-message" class="block text-xs font-bold text-[#0b0e1d]">تفاصيل الطلب</label>
              <textarea
                id="nt-message"
                name="message"
                rows="4"
                required
                maxlength="2000"
                placeholder="اكتب استفسارك أو المشكلة بالتفصيل…"
                class="mt-1.5 w-full rounded-xl border border-[#dfe3ee] px-3.5 py-2.5 text-sm"
              ></textarea>
              <p class="mt-1 text-[11px] text-[#666666]">تُحجب البيانات الشخصية الحساسة تلقائياً حمايةً لخصوصيتك.</p>
            </div>
          </div>
          @if (createError()) {
            <p role="alert" class="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{{ createError() }}</p>
          }
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" (click)="createDialog.close()" class="rounded-xl border border-[#e5e7eb] px-4 py-2 text-sm font-semibold text-[#0b0e1d] hover:bg-[#f4f6fb]">إلغاء</button>
            <button type="submit" [disabled]="creating()" class="rounded-xl bg-[#323A89] px-5 py-2 text-sm font-bold text-white hover:bg-[#252c6d] disabled:opacity-50">
              {{ creating() ? 'جارٍ الفتح…' : 'فتح التذكرة' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class MemberTicketsComponent implements OnInit, AfterViewInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeDialog = viewChild.required<ElementRef<HTMLDialogElement>>('closeDialog');
  private readonly createDialog = viewChild.required<ElementRef<HTMLDialogElement>>('createDialog');
  private didInitSessionSync = false;

  constructor() {
    effect(() => {
      this.auth.sessionVersion();
      if (!this.didInitSessionSync) {
        this.didInitSessionSync = true;
        return;
      }
      untracked(() => {
        this.selectionSeq++;
        this.msgSeq++;
        this.createSession++;
        this.tickets.set([]);
        this.selectedId.set(null);
        this.messages.set([]);
        this.messagesLoaded.set(false);
        this.messagesError.set(null);
        this.replyDraft.set('');
        this.replyError.set(null);
        this.createError.set(null);
        this.creating.set(false);
        this.sending.set(false);
        this.closing.set(false);
        this.notice.set(null);
        this.error.set(null);
        if (this.createDialog().nativeElement.open) this.createDialog().nativeElement.close();
        if (this.closeDialog().nativeElement.open) this.closeDialog().nativeElement.close();
        void this.loadTickets();
      });
    });
  }

  protected readonly departments: { value: Department; label: string }[] = [
    { value: 'MEMBERSHIP', label: 'العضويات' },
    { value: 'FINANCE', label: 'المالية' },
    { value: 'EVENTS', label: 'الفعاليات' },
    { value: 'LEGAL', label: 'الشؤون القانونية' },
  ];
  protected readonly categories: { value: TicketCategory; label: string }[] = [
    { value: 'INQUIRY', label: 'استفسار' },
    { value: 'SERVICE_REQUEST', label: 'طلب خدمة' },
    { value: 'COMPLAINT', label: 'شكوى' },
    { value: 'SUGGESTION', label: 'اقتراح' },
  ];

  protected readonly filterTabs: { value: TicketFilter; label: string }[] = [
    { value: 'LIVE', label: 'التذاكر النشطة' },
    { value: 'CLOSED', label: 'المغلقة (سجل المراجعة)' },
    { value: 'ALL', label: 'الكل' },
  ];

  protected readonly tickets = signal<MemberTicket[]>([]);
  protected readonly filter = signal<TicketFilter>('LIVE');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly messages = signal<TicketMessage[]>([]);
  protected readonly replyDraft = signal('');
  protected readonly loading = signal(false);
  protected readonly loadingMessages = signal(false);
  protected readonly messagesLoaded = signal(false);
  protected readonly messagesError = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly closing = signal(false);
  protected readonly creating = signal(false);
  protected readonly createOpen = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly replyError = signal<string | null>(null);
  protected readonly createError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly liveCount = computed(() => this.tickets().filter((t) => t.status !== 'CLOSED').length);
  protected readonly closedCount = computed(() => this.tickets().filter((t) => t.status === 'CLOSED').length);
  protected readonly filteredTickets = computed(() => {
    const f = this.filter();
    return this.tickets().filter((t) => (f === 'ALL' ? true : f === 'CLOSED' ? t.status === 'CLOSED' : t.status !== 'CLOSED'));
  });
  protected readonly selected = computed(() => this.tickets().find((t) => t.id === this.selectedId()) ?? null);

  protected readonly TICKET_STATUS = TICKET_STATUS;
  protected readonly departmentLabel = departmentLabel;
  protected readonly intentLabel = intentLabel;
  protected readonly dateTime = dateTime;
  protected readonly num = num;

  private msgSeq = 0;
  private selectionSeq = 0;
  private loadSeq = 0;
  private createSession = 0;
  private initialTicketParamApplied = false;

  ngOnInit(): void {
    void this.loadTickets();
  }

  ngAfterViewInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params.get('new') === '1') {
        this.openCreate();
        if (this.createDialog().nativeElement.open) {
          void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
        }
        return;
      }
      const requestedId = params.get('ticket');
      if (requestedId) {
        const match = this.tickets().find((t) => t.id === requestedId);
        if (match) {
          if (match.status === 'CLOSED' && this.filter() === 'LIVE') {
            this.filter.set('ALL');
          }
          this.selectTicket(match);
        }
      }
    });
  }

  protected openCreate(): void {
    this.createSession++;
    this.creating.set(false);
    this.createError.set(null);
    this.createOpen.set(true);
    const dialog = this.createDialog().nativeElement;
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  protected onCreateClosed(): void {
    this.createSession++;
    this.creating.set(false);
    this.createOpen.set(false);
    this.createError.set(null);
  }

  protected async createTicket(event: Event): Promise<void> {
    event.preventDefault();
    if (this.creating()) return;
    const session = this.createSession;
    const authGen = this.auth.sessionVersion();
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const message = String(data.get('message') ?? '').trim();
    if (!message) {
      this.createError.set('يرجى كتابة تفاصيل الطلب.');
      return;
    }
    const subjectRaw = String(data.get('subject') ?? '').trim();
    const payload = {
      department: (data.get('department') as Department) || 'MEMBERSHIP',
      category: (data.get('category') as TicketCategory) || 'INQUIRY',
      subject: subjectRaw || null,
      message,
    };
    this.creating.set(true);
    this.createError.set(null);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(this.http.post<MemberTicket>('/api/member/tickets', payload));
      if (this.auth.sessionVersion() !== authGen) return;
      const created: MemberTicket = {
        ...res,
        createdAt: res.createdAt ?? new Date().toISOString(),
      };
      this.loadSeq++;
      this.loading.set(false);
      this.tickets.update((list) => [created, ...list.filter((x) => x.id !== created.id)]);
      this.notice.set('تم فتح تذكرة الدعم بنجاح.');
      if (session === this.createSession) {
        if (this.filter() === 'CLOSED') {
          this.filter.set('LIVE');
        }
        this.selectTicket(created);
        this.createDialog().nativeElement.close();
      }
      void this.loadTickets();
    } catch (e) {
      if (this.auth.sessionVersion() !== authGen) return;
      if (session === this.createSession) {
        this.createError.set(this.messageOf(e));
      } else {
        this.error.set(this.messageOf(e));
      }
    } finally {
      if (this.auth.sessionVersion() === authGen && session === this.createSession) {
        this.creating.set(false);
      }
    }
  }

  protected setFilter(value: TicketFilter): void {
    this.filter.set(value);
    const visible = this.filteredTickets();
    if (visible.length > 0 && !visible.some((t) => t.id === this.selectedId())) {
      this.selectTicket(visible[0]);
    } else if (visible.length === 0) {
      this.selectionSeq++;
      this.selectedId.set(null);
      this.messages.set([]);
    }
  }

  protected async loadTickets(): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await firstValueFrom(this.http.get<MemberTicket[]>('/api/member/tickets'));
      if (seq !== this.loadSeq) return;
      this.tickets.set(list);
      const requestedId = this.initialTicketParamApplied
        ? null
        : this.route.snapshot.queryParamMap.get('ticket');
      this.initialTicketParamApplied = true;
      const requested = requestedId ? list.find((t) => t.id === requestedId) : undefined;
      const visible = this.filteredTickets();
      const current = this.selectedId();
      if (requested) {
        if (requested.status === 'CLOSED' && this.filter() === 'LIVE') {
          this.filter.set('ALL');
        }
        this.selectTicket(requested);
      } else if (current && list.some((t) => t.id === current)) {
        void this.loadMessages(current, this.selectionSeq);
      } else if (visible.length > 0) {
        this.selectTicket(visible[0]);
      } else {
        this.selectionSeq++;
        this.selectedId.set(null);
        this.messages.set([]);
      }
    } catch (e) {
      if (seq === this.loadSeq) {
        this.error.set(this.messageOf(e));
      }
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
      }
    }
  }

  protected selectTicket(t: MemberTicket): void {
    const selSeq = ++this.selectionSeq;
    this.selectedId.set(t.id);
    this.messages.set([]);
    this.messagesLoaded.set(false);
    this.messagesError.set(null);
    this.replyDraft.set('');
    this.replyError.set(null);
    void this.loadMessages(t.id, selSeq);
  }

  protected retryLoadMessages(ticketId: string): void {
    void this.loadMessages(ticketId, this.selectionSeq);
  }

  private async loadMessages(ticketId: string, selSeq: number): Promise<void> {
    const seq = ++this.msgSeq;
    this.loadingMessages.set(true);
    this.messagesError.set(null);
    try {
      const list = await firstValueFrom(this.http.get<TicketMessage[]>(`/api/member/tickets/${ticketId}/messages`));
      if (seq === this.msgSeq && selSeq === this.selectionSeq && this.selectedId() === ticketId) {
        this.messages.update((existing) => this.mergeMessages(list, existing));
        this.messagesLoaded.set(true);
      }
    } catch (e) {
      if (seq === this.msgSeq && selSeq === this.selectionSeq && this.selectedId() === ticketId) {
        this.messagesError.set(this.messageOf(e));
      }
    } finally {
      if (seq === this.msgSeq && selSeq === this.selectionSeq) {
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

  protected async sendReply(event: Event, t: MemberTicket): Promise<void> {
    event.preventDefault();
    const submitted = this.replyDraft();
    const body = submitted.trim();
    if (!body || this.sending() || this.closing()) return;
    const authGen = this.auth.sessionVersion();
    const selSeq = this.selectionSeq;
    const ticketId = t.id;
    this.sending.set(true);
    this.replyError.set(null);
    this.notice.set(null);
    try {
      const created = await firstValueFrom(
        this.http.post<TicketMessage>(`/api/member/tickets/${ticketId}/messages`, { body }),
      );
      if (this.auth.sessionVersion() !== authGen) return;
      this.tickets.update((list) =>
        list.map((x) =>
          x.id === ticketId && x.status !== 'CLOSED'
            ? { ...x, status: 'IN_PROGRESS', updatedAt: created.createdAt ?? new Date().toISOString() }
            : x,
        ),
      );
      if (this.selectedId() === ticketId) {
        this.messages.update((list) => this.mergeMessages(list, [created]));
      }
      if (selSeq === this.selectionSeq && this.selectedId() === ticketId && this.replyDraft() === submitted) {
        this.replyDraft.set('');
      }
      this.notice.set('تم إرسال ردك لفريق الدعم.');
    } catch (e) {
      if (this.auth.sessionVersion() !== authGen) return;
      if (selSeq === this.selectionSeq && this.selectedId() === ticketId) {
        this.replyError.set(this.messageOf(e));
      } else {
        this.error.set(this.messageOf(e));
      }
    } finally {
      if (this.auth.sessionVersion() === authGen) {
        this.sending.set(false);
      }
    }
  }

  protected askClose(): void {
    this.closeDialog().nativeElement.showModal();
  }

  protected async confirmClose(t: MemberTicket): Promise<void> {
    const authGen = this.auth.sessionVersion();
    this.closing.set(true);
    this.error.set(null);
    try {
      const updated = await firstValueFrom(this.http.post<MemberTicket>(`/api/member/tickets/${t.id}/close`, {}));
      if (this.auth.sessionVersion() !== authGen) return;
      this.tickets.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      this.closeDialog().nativeElement.close();
      this.notice.set('تم إغلاق التذكرة وحفظها في سجل المراجعة.');
    } catch (e) {
      if (this.auth.sessionVersion() !== authGen) return;
      this.error.set(this.messageOf(e));
    } finally {
      if (this.auth.sessionVersion() === authGen) {
        this.closing.set(false);
      }
    }
  }

  private messageOf(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 401) return 'انتهت الجلسة. سجّل الدخول مرة أخرى.';
      if (err.status === 409) return 'لا يمكن الرد على تذكرة مغلقة.';
      if (err.status === 404) return 'التذكرة غير موجودة.';
    }
    return 'تعذر تنفيذ الطلب. حاول مرة أخرى.';
  }
}
