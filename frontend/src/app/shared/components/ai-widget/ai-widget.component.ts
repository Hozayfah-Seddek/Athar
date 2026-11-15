import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';

interface ChatMessage {
  id: number;
  sender: 'user' | 'assistant';
  text: string;
  citations?: string[];
  handoffTicketId?: number | null;
  department?: string;
}

@Component({
  selector: 'athar-ai-widget',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="fixed bottom-5 end-5 z-40 flex flex-col items-end gap-3">
      @if (open()) {
        <section
          id="athar-ai-panel"
          aria-label="مساعد أثر الذكي"
          class="flex h-[28rem] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <header class="flex items-center justify-between bg-emerald-800 px-4 py-3 text-white">
            <div>
              <h2 class="text-sm font-bold">مساعد أثر</h2>
              <p class="text-xs text-emerald-100">استفسار اللوائح والتحقق من العضوية</p>
            </div>
            <button
              type="button"
              (click)="open.set(false)"
              aria-label="إغلاق نافذة المساعد"
              class="rounded-lg px-2 py-1 text-sm text-emerald-100 transition hover:bg-emerald-700 hover:text-white"
            >
              ✕
            </button>
          </header>

          <div class="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
            @for (msg of messages(); track msg.id) {
              <div
                class="rounded-xl p-3"
                [class.bg-emerald-50]="msg.sender === 'user'"
                [class.text-slate-900]="msg.sender === 'user'"
                [class.bg-slate-100]="msg.sender === 'assistant'"
                [class.text-slate-800]="msg.sender === 'assistant'"
              >
                <p class="whitespace-pre-line leading-relaxed">{{ msg.text }}</p>

                @if (msg.citations && msg.citations.length > 0) {
                  <ul class="mt-2 flex flex-wrap gap-1">
                    @for (cite of msg.citations; track cite) {
                      <li class="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
                        {{ cite }}
                      </li>
                    }
                  </ul>
                }

                @if (msg.handoffTicketId) {
                  <p class="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-200">
                    تم فتح تذكرة رقم #{{ msg.handoffTicketId }} وتوجيهها إلى قسم {{ msg.department }}.
                  </p>
                }
              </div>
            }

            @if (loading()) {
              <p class="text-xs text-slate-500">جاري معالجة سؤالك...</p>
            }
          </div>

          <form #chatForm="ngForm" (ngSubmit)="send()" class="border-t border-slate-200 bg-slate-50 p-3">
            <label for="ai-chat-input" class="visually-hidden">سؤالك لمساعد أثر</label>
            <div class="flex items-end gap-2">
              <textarea
                id="ai-chat-input"
                name="message"
                rows="2"
                required
                [(ngModel)]="draft"
                (keydown)="onKeydown($event, chatFormElement)"
                placeholder="اكتب سؤالك أو رقم العضوية ATH-..."
                class="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              ></textarea>
              <button
                type="submit"
                [disabled]="loading()"
                class="shrink-0 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
              >
                إرسال
              </button>
            </div>
            <input type="hidden" #chatFormElement />
          </form>
        </section>
      }

      <button
        type="button"
        (click)="open.set(!open())"
        [attr.aria-expanded]="open()"
        aria-controls="athar-ai-panel"
        class="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800"
      >
        <span>مساعد أثر</span>
      </button>
    </div>
  `,
})
export class AiWidgetComponent {
  private readonly api = inject(ApiService);
  private nextId = 2;

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      sender: 'assistant',
      text: 'مرحباً بك في مساعد أثر. يمكنك سؤالي عن لوائح العضوية والفعاليات، أو التحقق من رقم عضوية مثل ATH-00001001.',
    },
  ]);

  protected draft = '';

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

    this.draft = '';
    this.messages.update((list) => [...list, { id: this.nextId++, sender: 'user', text }]);
    this.loading.set(true);

    try {
      const res = await firstValueFrom(this.api.chat(text));
      this.messages.update((list) => [
        ...list,
        {
          id: this.nextId++,
          sender: 'assistant',
          text: res.answer,
          citations: res.citations,
          handoffTicketId: res.handoffTicketId,
          department: res.department,
        },
      ]);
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
    }
  }
}
