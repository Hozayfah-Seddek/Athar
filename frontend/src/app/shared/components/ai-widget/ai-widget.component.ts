import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { DemoHelperService } from '../../../core/services/demo-helper.service';
import { ChatResponse } from '../../../core/models/athar.models';

interface ChatMessage {
  id: number;
  sender: 'user' | 'assistant';
  text: string;
  agentRole?: string | null;
  citations?: string[];
  handoffTicketId?: string | null;
  requiresRequesterDetails?: boolean;
  ticketQuestion?: string;
  requesterNameDraft?: string;
  requesterEmailDraft?: string;
  requesterEmailError?: string;
  redirectPath?: string | null;
  redirectLabel?: string | null;
  redirectState?: 'pending' | 'accepted' | 'dismissed';
  escalationOffered?: boolean;
  escalationState?: 'pending' | 'accepted' | 'dismissed';
}

const AFFIRMATIVE_REPLY = /^(?:نعم|اي|إي|ايه|إيه|ايوه|أيوه|أيوة|ايوا|أكيد|اكيد|تمام|موافق|حسناً|حسنا|انتقل|ودني|خذني|انقلني|yes|y|yeah|yep|sure|ok|okay|go|take me there)[\s!.؟?]*$/i;
const NEGATIVE_REPLY = /^(?:لا|لأ|لا شكراً|لا شكرا|مو الحين|بعدين|إلغاء|الغاء|no|n|nope|nah|cancel|not now)[\s!.؟?]*$/i;
/** HTTP statuses guaranteed to be rejected before ticket persistence (validation, auth, rate limit). */
const PRE_WRITE_REJECTION_STATUSES = new Set([400, 401, 403, 422, 429]);

const AGENT_BADGES: Record<string, string> = {
  MEMBERSHIP_AGENT: 'وكيل العضوية',
  SUPPORT_AGENT: 'وكيل دعم الأعضاء',
  INSIGHTS_AGENT: 'وكيل الإدارة والرؤى',
};

const QUICK_CHIPS: { label: string; prompt: string }[] = [
  { label: 'العضوية والخدمات', prompt: 'ما الفرق بين عضوية المنتسب والسفير وعضويات الشركات؟' },
  { label: 'الفعاليات والتطوع', prompt: 'ما الفعاليات التي تقيمها الجمعية وكيف أشارك فيها؟' },
  { label: 'استخدام المنصة', prompt: 'ساعدني في استخدام المنصة واشرح لي خطوات التسجيل.' },
];

const MEMBER_CHIPS: { label: string; prompt: string }[] = [
  { label: 'حالة عضويتي والترحيب', prompt: 'ما حالة عضويتي وموعد ترحيب السفير؟' },
  { label: 'الترقية من منتسب إلى سفير', prompt: 'كم فرق الترقية إلى السفير وكيف أرقي عضويتي؟' },
  { label: 'الفعاليات والعروض', prompt: 'كيف أستفيد من عروض الشركاء والفعاليات؟' },
];

const STAFF_CHIPS: { label: string; prompt: string }[] = [
  { label: 'ملخص المؤشرات التنفيذية', prompt: 'أعطني ملخص المؤشرات التنفيذية والتحويلات البنكية المعلقة' },
  { label: 'مسودة فئة عضوية', prompt: 'أنشئ مسودة فئة عضوية جديدة' },
  { label: 'لوائح الجمعية', prompt: 'ما شروط عضويات المنشآت؟' },
];

@Component({
  selector: 'athar-ai-widget',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="fixed bottom-5 end-5 z-50 flex flex-col items-end">
      @if (open() && expanded()) {
        <!-- Full-Viewport Glassmorphic Modal Backdrop (Qistas expanded mode) -->
        <button
          type="button"
          aria-label="إغلاق نافذة المساعد"
          (click)="close()"
          class="ai-backdrop fixed inset-0 z-40 bg-[#0b0e1d]/55 backdrop-blur-xs"
          [class.ai-closing]="closing()"
        ></button>
      }

      @if (open()) {
        <section
          id="athar-ai-panel"
          aria-label="مساعد أثر الذكي"
          [class.ai-closing]="closing()"
          [class]="
            expanded()
              ? 'ai-panel-expanded fixed inset-4 z-50 mx-auto my-auto flex h-[min(86dvh,48rem)] w-[min(92dvw,54rem)] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0f172a]/95 text-white shadow-[0_40px_100px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl'
              : 'ai-panel mb-3 flex h-[31rem] max-h-[calc(100dvh-6rem)] w-[25rem] max-w-[calc(100dvw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f172a] text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]'
          "
        >
          <!-- Qistas-style Dark Header with Robot Badge + Expand/Close Controls -->
          <header class="flex items-center justify-between gap-3 border-b border-white/10 bg-[#161e30] px-4 py-3.5">
            <div class="flex items-center gap-3">
              <span
                class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#2e3bff] text-white shadow-md"
                aria-hidden="true"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <circle cx="12" cy="5" r="2" />
                  <path d="M12 7v4M8 16h.01M16 16h.01" />
                </svg>
              </span>
              <div>
                <div class="flex items-center gap-2">
                  <h2 class="text-sm font-bold text-white">مساعد أثر الذكي</h2>
                  <span class="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true"></span>
                </div>
                <p class="text-[11px] text-slate-300">اسأل عن الجمعية وخدماتها · شرح خطوات المنصة · دعم عند الحاجة</p>
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="expanded.set(!expanded())"
                [attr.aria-label]="expanded() ? 'تصغير النافذة' : 'تكبير النافذة'"
                [title]="expanded() ? 'تصغير' : 'تكبير'"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              >
                @if (expanded()) {
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                } @else {
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                }
              </button>
              <button
                type="button"
                (click)="close()"
                aria-label="إغلاق نافذة المساعد"
                class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              >
                ✕
              </button>
            </div>
          </header>

          <!-- Chat Feed with Avatars & Asymmetric Bubbles -->
          <div #scrollArea class="flex-1 space-y-4 overflow-y-auto p-4 text-sm" aria-live="polite">
            @for (msg of messages(); track msg.id) {
              <div
                class="flex items-end gap-2.5"
                [class.flex-row-reverse]="msg.sender === 'user'"
              >
                <span
                  class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-xs font-bold shadow"
                  [class]="msg.sender === 'assistant' ? 'bg-[#2e3bff] text-white' : 'bg-white/15 text-white'"
                  aria-hidden="true"
                >
                  @if (msg.sender === 'assistant') {
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="3" y="11" width="18" height="10" rx="2" />
                      <circle cx="12" cy="5" r="2" />
                      <path d="M12 7v4" />
                    </svg>
                  } @else {
                    <span>أنت</span>
                  }
                </span>

                <div
                  class="max-w-[82%] px-3.5 py-2.5 leading-relaxed shadow-sm"
                  [class]="
                    msg.sender === 'user'
                      ? 'rounded-2xl rounded-ee-xs border border-[#2e3bff]/50 bg-[#2e3bff]/30 text-white'
                      : 'rounded-2xl rounded-es-xs border border-white/10 bg-white/[0.07] text-slate-100'
                  "
                >
                  <p class="whitespace-pre-line">{{ msg.text }}</p>
                  @if (msg.sender === 'assistant' && agentLabel(msg.agentRole); as roleLabel) {
                    <p class="mt-2 inline-block rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
                      {{ roleLabel }}
                    </p>
                  }

                  @if (msg.citations && msg.citations.length > 0) {
                    <ul class="mt-2.5 flex flex-wrap gap-1.5">
                      @for (cite of msg.citations; track cite) {
                        <li class="rounded-md border border-sky-400/30 bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                          {{ cite }}
                        </li>
                      }
                    </ul>
                  }

                  @if (msg.redirectPath && msg.redirectState === 'pending') {
                    <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                      <button
                        type="button"
                        (click)="confirmRedirect(msg)"
                        class="inline-flex items-center gap-1.5 rounded-lg bg-[#2e3bff] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
                      >
                        <span>نعم، انتقل الآن</span>
                        <span aria-hidden="true">←</span>
                      </button>
                      <button
                        type="button"
                        (click)="dismissRedirect(msg)"
                        class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
                      >
                        لا، شكراً
                      </button>
                    </div>
                  }

                  @if (msg.escalationOffered && msg.escalationState === 'pending') {
                    <div class="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
                      <p class="text-xs text-slate-200">هل ترغب في تصعيد الاستفسار وفتح تذكرة دعم فني؟</p>
                      <div class="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          (click)="confirmEscalation(msg)"
                          [disabled]="loading()"
                          class="inline-flex items-center gap-1.5 rounded-lg bg-[#2e3bff] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
                        >
                          نعم، افتح تذكرة دعم
                        </button>
                        <button
                          type="button"
                          (click)="dismissEscalation(msg)"
                          [disabled]="loading()"
                          class="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 disabled:opacity-50"
                        >
                          لا، شكراً
                        </button>
                      </div>
                    </div>
                  }

                  @if (msg.handoffTicketId) {
                    <div class="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-3 py-1.5 text-xs text-emerald-100">
                      <span>رقم التذكرة:</span>
                      <span class="font-mono font-bold" dir="ltr">#{{ msg.handoffTicketId }}</span>
                    </div>
                  }

                  @if (msg.requiresRequesterDetails && msg.ticketQuestion) {
                    <form (ngSubmit)="submitRequesterDetails(msg)" ngNativeValidate class="mt-3 space-y-2">
                      <div>
                        <label [for]="'ai-requester-name-' + msg.id" class="block text-xs font-semibold text-slate-200">
                          الاسم
                        </label>
                        <input
                          [id]="'ai-requester-name-' + msg.id"
                          type="text"
                          name="requesterName"
                          maxlength="120"
                          required
                          [ngModel]="msg.requesterNameDraft ?? ''"
                          (ngModelChange)="updateRequesterName(msg.id, $event)"
                          autocomplete="name"
                          placeholder="أدخل اسمك"
                          class="w-full rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-[#60a5fa] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label [for]="'ai-requester-email-' + msg.id" class="block text-xs font-semibold text-slate-200">
                          البريد الإلكتروني
                        </label>
                        <input
                          [id]="'ai-requester-email-' + msg.id"
                          type="email"
                          name="requesterEmail"
                          maxlength="254"
                          required
                          email
                          #requesterEmail="ngModel"
                          [ngModel]="msg.requesterEmailDraft ?? ''"
                          (ngModelChange)="updateRequesterEmail(msg.id, $event)"
                          autocomplete="email"
                          placeholder="name@example.com"
                          dir="ltr"
                          class="w-full rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-white placeholder-slate-400 focus:border-[#60a5fa] focus:outline-none"
                        />
                        @if (msg.requesterEmailError || (requesterEmail.invalid && requesterEmail.touched)) {
                          <p role="alert" class="mt-1 text-xs text-red-300">
                            {{ msg.requesterEmailError ?? 'يرجى إدخال بريد إلكتروني صالح.' }}
                          </p>
                        }
                      </div>
                      <p class="text-[11px] text-slate-400">سيظهر الاسم والبريد الإلكتروني لفريق الدعم مع التذكرة ليتمكن من التواصل معك.</p>
                      <button
                        type="submit"
                        [disabled]="loading()"
                        class="rounded-lg bg-[#2e3bff] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        إرسال للدعم
                      </button>
                    </form>
                  }
                </div>
              </div>
            }

            @if (loading()) {
              <div class="flex items-end gap-2.5">
                <span class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#2e3bff] text-white" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="11" width="18" height="10" rx="2" />
                    <circle cx="12" cy="5" r="2" />
                    <path d="M12 7v4" />
                  </svg>
                </span>
                <div class="flex items-center gap-1.5 rounded-2xl rounded-es-xs border border-white/10 bg-white/[0.07] px-4 py-3">
                  <span class="qistas-typing-dot"></span>
                  <span class="qistas-typing-dot"></span>
                  <span class="qistas-typing-dot"></span>
                </div>
              </div>
            }

            @if (messages().length === 1 && !loading()) {
              <div class="flex flex-wrap gap-1.5 pt-1">
                @for (chip of quickChips(); track chip.label) {
                  <button
                    type="button"
                    (click)="useChip(chip.prompt)"
                    class="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#2e3bff] hover:bg-[#2e3bff]/25 hover:text-white"
                  >
                    {{ chip.label }}
                  </button>
                }
              </div>
            }
          </div>

          <!-- Qistas Pill Input Row + Circular Send Button -->
          <form #chatForm="ngForm" (ngSubmit)="send()" class="border-t border-white/10 bg-[#161e30] px-3.5 py-2.5">
            <label for="ai-chat-input" class="visually-hidden">سؤالك لمساعد أثر</label>
            <div class="flex items-center gap-2.5">
              <div class="flex flex-1 items-center rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 focus-within:border-[#60a5fa] focus-within:bg-white/[0.1] focus-within:ring-2 focus-within:ring-[#60a5fa]">
                <textarea
                  id="ai-chat-input"
                  name="message"
                  rows="1"
                  [(ngModel)]="draft"
                  (keydown)="onKeydown($event, chatFormElement)"
                  placeholder="اكتب سؤالك أو أخبرني بما تحتاج إلى شرحه..."
                  class="max-h-24 min-h-7 w-full resize-none border-0 !bg-transparent p-0 text-sm !text-white placeholder-slate-400 focus:outline-none"
                ></textarea>
              </div>
              <button
                type="submit"
                [disabled]="loading() || !draft.trim()"
                aria-label="إرسال الرسالة"
                class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2e3bff] text-white shadow-md transition hover:scale-105 hover:brightness-110 disabled:scale-95 disabled:opacity-40"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
            <input type="hidden" #chatFormElement />
          </form>
        </section>
      }

      <!-- Qistas-style Prominent Squircle FAB + Label Badge -->
      @if (!open()) {
        <button
          type="button"
          (click)="open.set(true)"
          [attr.aria-expanded]="open()"
          aria-controls="athar-ai-panel"
          class="qistas-chat-fab ai-fab inline-flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold text-white"
        >
          <span class="relative inline-flex h-7 w-7 items-center justify-center rounded-xl bg-white/15" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="10" rx="2" />
              <circle cx="12" cy="5" r="2" />
              <path d="M12 7v4M8 16h.01M16 16h.01" />
            </svg>
            <span class="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border border-[#2e3bff] bg-emerald-400"></span>
          </span>
          <span>مساعد أثر الذكي</span>
        </button>
      }
    </div>
  `,
})
export class AiWidgetComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly demoHelper = inject(DemoHelperService);
  private readonly scrollArea = viewChild<ElementRef<HTMLElement>>('scrollArea');
  private nextId = 2;
  private lastPromptNonce = 0;

  protected readonly quickChips = computed(() => {
    if (this.auth.isStaff()) return STAFF_CHIPS;
    if (this.auth.isLoggedIn()) return MEMBER_CHIPS;
    return QUICK_CHIPS;
  });
  protected readonly open = signal(false);
  protected readonly expanded = signal(false);
  protected readonly closing = signal(false);
  protected readonly loading = signal(false);
  protected readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      sender: 'assistant',
      text: 'مرحباً! أنا مساعد أثر. اسألني عمّا يخص الجمعية وخدماتها أو طريقة استخدام المنصة، واطلب مني شرح أي خطوة.',
    },
  ]);

  protected draft = '';

  constructor() {
    effect(() => {
      const req = this.demoHelper.aiPromptRequest();
      if (!req || req.nonce === this.lastPromptNonce) return;
      this.lastPromptNonce = req.nonce;
      untracked(() => {
        this.open.set(true);
        this.draft = req.prompt;
        if (req.autoSend) {
          void this.send();
        }
      });
    });
  }

  protected close(): void {
    if (this.closing() || !this.open()) return;
    this.closing.set(true);
    setTimeout(() => {
      this.open.set(false);
      this.expanded.set(false);
      this.closing.set(false);
    }, 450);
  }

  protected useChip(prompt: string): void {
    this.draft = prompt;
    void this.send();
  }

  protected onKeydown(event: KeyboardEvent, marker: HTMLInputElement): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      marker.form?.requestSubmit();
    }
  }

  protected async send(): Promise<void> {
    const text = this.draft.trim();
    if (!text || this.loading()) {
      return;
    }

    const pendingRedirect = this.findLatestPendingRedirect();
    if (pendingRedirect && AFFIRMATIVE_REPLY.test(text)) {
      this.draft = '';
      this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
      this.confirmRedirect(pendingRedirect);
      return;
    }
    if (pendingRedirect && NEGATIVE_REPLY.test(text)) {
      this.draft = '';
      this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
      this.dismissRedirect(pendingRedirect);
      return;
    }

    const pendingEscalation = this.findLatestPendingEscalation();
    if (pendingEscalation && AFFIRMATIVE_REPLY.test(text)) {
      this.draft = '';
      this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
      await this.confirmEscalation(pendingEscalation);
      return;
    }
    if (pendingEscalation && NEGATIVE_REPLY.test(text)) {
      this.draft = '';
      this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
      this.dismissEscalation(pendingEscalation);
      return;
    }

    this.draft = '';
    this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
    this.loading.set(true);
    this.scrollToBottom();

    try {
      const res = await firstValueFrom(this.api.chat(text));
      this.appendAssistantResponse(res, text);
    } catch {
      this.messages.update((list) => [
        ...list,
        {
          id: this.nextId++,
          sender: 'assistant',
          text: 'تعذر الاتصال بخدمة المساعد حالياً. تأكد من تشغيل الخادم الخلفي.',
        },
      ]);
    } finally {
      this.loading.set(false);
      this.scrollToBottom();
    }
  }

  protected updateRequesterName(messageId: number, name: string): void {
    this.messages.update((list) =>
      list.map((msg) => (msg.id === messageId ? { ...msg, requesterNameDraft: name } : msg)),
    );
  }

  protected updateRequesterEmail(messageId: number, email: string): void {
    this.messages.update((list) =>
      list.map((msg) => (msg.id === messageId ? { ...msg, requesterEmailDraft: email, requesterEmailError: undefined } : msg)),
    );
  }

  protected async submitRequesterDetails(msg: ChatMessage): Promise<void> {
    const name = msg.requesterNameDraft?.trim();
    const email = msg.requesterEmailDraft?.trim();
    if (!name || !email || !msg.ticketQuestion || this.loading()) return;
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!validEmail) {
      this.messages.update((list) =>
        list.map((message) =>
          message.id === msg.id ? { ...message, requesterEmailError: 'يرجى إدخال بريد إلكتروني صالح.' } : message,
        ),
      );
      return;
    }

    this.loading.set(true);
    this.scrollToBottom();
    try {
      const res = await firstValueFrom(this.api.chat(msg.ticketQuestion, name, email, true));
      this.messages.update((list) =>
        list.map((message) =>
          message.id === msg.id
            ? {
                ...message,
                requiresRequesterDetails: false,
                requesterNameDraft: undefined,
                requesterEmailDraft: undefined,
              }
            : message,
        ),
      );
      this.appendAssistantResponse(res, msg.ticketQuestion);
    } catch {
      this.messages.update((list) => [
        ...list,
        {
          id: this.nextId++,
          sender: 'assistant',
          text: 'تعذر إرسال بيانات التواصل إلى فريق الدعم. حاول مرة أخرى.',
        },
      ]);
    } finally {
      this.loading.set(false);
      this.scrollToBottom();
    }
  }

  protected confirmRedirect(msg: ChatMessage): void {
    const path = msg.redirectPath;
    if (!path || !path.startsWith('/')) return;
    const label = msg.redirectLabel || path;
    this.messages.update((list) => [
      ...list.map((m) => (m.id === msg.id ? { ...m, redirectState: 'accepted' as const } : m)),
      {
        id: this.nextId++,
        sender: 'assistant',
        text: `جارٍ نقلك إلى «${label}»…`,
      },
    ]);
    this.scrollToBottom();
    if (this.expanded()) {
      this.expanded.set(false);
    }
    void this.router.navigateByUrl(path);
  }

  protected dismissRedirect(msg: ChatMessage): void {
    this.messages.update((list) => [
      ...list.map((m) => (m.id === msg.id ? { ...m, redirectState: 'dismissed' as const } : m)),
      {
        id: this.nextId++,
        sender: 'assistant',
        text: 'حسناً، أخبرني إذا احتجت أي مساعدة أخرى.',
      },
    ]);
    this.scrollToBottom();
  }

  protected async confirmEscalation(msg: ChatMessage): Promise<void> {
    if (!msg.ticketQuestion || this.loading()) return;
    this.loading.set(true);
    this.scrollToBottom();
    try {
      const res = await firstValueFrom(this.api.chat(msg.ticketQuestion, undefined, undefined, true));
      this.messages.update((list) =>
        list.map((m) => (m.id === msg.id ? { ...m, escalationState: 'accepted' as const } : m)),
      );
      this.appendAssistantResponse(res, msg.ticketQuestion);
    } catch (err) {
      const confirmedRejection = err instanceof HttpErrorResponse && PRE_WRITE_REJECTION_STATUSES.has(err.status);
      if (confirmedRejection) {
        const text =
          err.status === 429
            ? 'تم تجاوز حد الطلبات مؤقتاً. لم تُفتح التذكرة بعد، ويمكنك إعادة المحاولة بعد لحظات.'
            : 'تعذر فتح تذكرة الدعم حالياً. لم تُفتح التذكرة، ويمكنك إعادة المحاولة.';
        this.messages.update((list) => [
          ...list.map((m) => (m.id === msg.id ? { ...m, escalationState: 'dismissed' as const } : m)),
          {
            id: this.nextId++,
            sender: 'assistant',
            text,
            escalationOffered: true,
            escalationState: 'pending',
            ticketQuestion: msg.ticketQuestion,
          },
        ]);
      } else {
        this.messages.update((list) => [
          ...list.map((m) => (m.id === msg.id ? { ...m, escalationState: 'dismissed' as const } : m)),
          {
            id: this.nextId++,
            sender: 'assistant',
            text: 'حدث انقطاع أثناء معالجة طلب التذكرة. يرجى التحقق من صفحة التذاكر قبل إعادة المحاولة لتجنب تكرار التذكرة.',
          },
        ]);
      }
    } finally {
      this.loading.set(false);
      this.scrollToBottom();
    }
  }

  protected dismissEscalation(msg: ChatMessage): void {
    this.messages.update((list) => [
      ...list.map((m) => (m.id === msg.id ? { ...m, escalationState: 'dismissed' as const } : m)),
      {
        id: this.nextId++,
        sender: 'assistant',
        text: 'حسناً، أخبرني إذا احتجت أي مساعدة أخرى.',
      },
    ]);
    this.scrollToBottom();
  }

  private findLatestPendingEscalation(): ChatMessage | undefined {
    const list = this.messages();
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].sender === 'assistant') {
        return list[i].escalationOffered && list[i].escalationState === 'pending' ? list[i] : undefined;
      }
    }
    return undefined;
  }

  private findLatestPendingRedirect(): ChatMessage | undefined {
    const list = this.messages();
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].sender === 'assistant') {
        return list[i].redirectPath && list[i].redirectState === 'pending' ? list[i] : undefined;
      }
    }
    return undefined;
  }

  protected agentLabel(role: string | null | undefined): string | null {
    return role ? (AGENT_BADGES[role] ?? null) : null;
  }

  private appendAssistantResponse(res: ChatResponse, question: string): void {
    const redirectPath = res.redirectPath && res.redirectPath.startsWith('/') ? res.redirectPath : null;
    const autoRedirect = Boolean(redirectPath && res.autoRedirect);
    const escalationOffered = Boolean(res.escalationOffered);
    this.messages.update((list) => [
      ...list,
      {
        id: this.nextId++,
        sender: 'assistant',
        text: res.answer,
        agentRole: res.agentRole,
        citations: res.citations,
        handoffTicketId: res.handoffTicketId,
        requiresRequesterDetails: res.requesterDetailsRequired,
        ticketQuestion: res.requesterDetailsRequired || escalationOffered ? question : undefined,
        redirectPath,
        redirectLabel: redirectPath ? (res.redirectLabel ?? redirectPath) : null,
        redirectState: redirectPath ? (autoRedirect ? 'accepted' : 'pending') : undefined,
        escalationOffered,
        escalationState: escalationOffered ? 'pending' : undefined,
      },
    ]);
    if (autoRedirect && redirectPath) {
      if (this.expanded()) {
        this.expanded.set(false);
      }
      void this.router.navigateByUrl(redirectPath);
    }
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.scrollArea()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }, 30);
  }
}
