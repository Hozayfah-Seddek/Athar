import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'athar-ces-pulse',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section
      aria-label="تقييم سهولة التجربة"
      class="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-start"
    >
      @if (done()) {
        <p role="status" class="text-sm font-bold text-emerald-800">
          {{
            mode() === 'member'
              ? 'شكراً لتقييمك! أُضيفت +5 نقاط إلى رصيدك.'
              : 'شكراً لمشاركتك رأيك! يساعدنا تقييمك في تحسين تجربة العضوية.'
          }}
        </p>
      } @else {
        <form (submit)="onSubmit($event)" class="space-y-3">
          <fieldset [disabled]="submitting()" class="space-y-2.5 disabled:opacity-60">
            <legend class="text-sm font-bold text-slate-900">{{ prompt() }}</legend>
            <div class="grid grid-cols-7 gap-1.5">
              @for (n of scale; track n) {
                <label
                  class="flex cursor-pointer flex-col items-center rounded-xl border bg-white py-2 text-xs font-bold transition"
                  [class.border-emerald-700]="score() === n"
                  [class.bg-emerald-50]="score() === n"
                  [class.text-emerald-900]="score() === n"
                  [class.border-slate-200]="score() !== n"
                  [class.text-slate-700]="score() !== n"
                >
                  <input
                    type="radio"
                    [name]="radioName"
                    [value]="n"
                    [checked]="score() === n"
                    (change)="onScoreSelect(n)"
                    [attr.aria-label]="ariaLabel(n)"
                    class="mb-1 accent-emerald-700"
                  />
                  <span aria-hidden="true">{{ n }}</span>
                </label>
              }
            </div>
            <div class="flex justify-between text-[11px] font-semibold text-slate-500" aria-hidden="true">
              <span>1 = صعب جداً</span>
              <span>7 = سهل جداً</span>
            </div>

            @if (score() !== null) {
              <div>
                <label [for]="commentId" class="block text-xs font-semibold text-slate-700">
                  ملاحظات إضافية (اختياري)
                </label>
                <textarea
                  [id]="commentId"
                  name="cesComment"
                  rows="2"
                  maxlength="1000"
                  [(ngModel)]="comment"
                  class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                ></textarea>
                <p class="mt-1 text-[11px] text-slate-500">لا تكتب أرقام هواتف أو بيانات شخصية في الملاحظات.</p>
              </div>
            }
          </fieldset>

          @if (error()) {
            <p role="alert" class="rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-800">{{ error() }}</p>
          }

          <div class="flex items-center justify-between gap-3">
            <span class="text-[11px] text-slate-500">
              {{ mode() === 'member' ? 'يُضاف +5 نقاط عند إرسال التقييم' : 'تقييم سريع يساعدنا على التطوير' }}
            </span>
            <button
              type="submit"
              [disabled]="submitting()"
              class="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {{ submitting() ? 'جاري الإرسال...' : 'إرسال التقييم' }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class CesPulseComponent {
  private static nextId = 0;
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly instanceId = ++CesPulseComponent.nextId;

  readonly touchpoint = input.required<string>();
  readonly prompt = input('ما مدى سهولة هذه الخطوة؟');
  readonly mode = input<'public' | 'member'>('public');
  readonly submitted = output<void>();

  protected readonly scale = [1, 2, 3, 4, 5, 6, 7];
  protected readonly radioName = `ces-pulse-score-${this.instanceId}`;
  protected readonly commentId = `ces-pulse-comment-${this.instanceId}`;

  protected readonly score = signal<number | null>(null);
  protected readonly submitting = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);
  protected comment = '';

  protected ariaLabel(n: number): string {
    if (n === 1) return '1 (صعب جداً)';
    if (n === 7) return '7 (سهل جداً)';
    return String(n);
  }

  protected onScoreSelect(value: number): void {
    this.score.set(value);
    this.error.set(null);
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting() || this.done()) return;
    const chosen = this.score();
    if (chosen === null) {
      this.error.set('اختر تقييماً من 1 إلى 7 أولاً.');
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const trimmed = this.comment.trim();
    try {
      await this.auth.ensureCsrf();
      const payload = {
        touchpoint: this.touchpoint(),
        score: chosen,
        ...(trimmed ? { comment: trimmed } : {}),
      };
      await firstValueFrom(
        this.mode() === 'member' ? this.api.submitMemberCes(payload) : this.api.submitPublicCes(payload),
      );
      this.done.set(true);
      this.toast.success('شكراً لتقييمك', 'تم تسجيل رأيك بنجاح.');
      this.submitted.emit();
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 429) {
        this.error.set('محاولات كثيرة، انتظر قليلاً ثم حاول مرة أخرى.');
        this.toast.warning('محاولات كثيرة', 'انتظر قليلاً ثم حاول مرة أخرى.');
      } else {
        this.error.set('تعذر إرسال التقييم، حاول مرة أخرى.');
        this.toast.error('تعذر إرسال التقييم', 'حاول مرة أخرى.');
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
