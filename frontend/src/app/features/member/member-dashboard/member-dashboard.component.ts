import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MemberDashboard } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'athar-member-dashboard',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-bold text-slate-900">لوحة العضو</h1>
          <p class="mt-1 text-sm text-slate-600">بطاقة العضوية، النقاط التطوعية، وتجديد الاشتراك.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            (click)="openCesDialog()"
            class="rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
          >
            تقييم تجربة الخدمة (CES 1–7)
          </button>
          <a
            routerLink="/studio"
            class="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
          >
            بطاقة لينكدإن
          </a>
        </div>
      </div>

      @if (notice()) {
        <div role="status" class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          {{ notice() }}
        </div>
      }

      @if (dashboard(); as d) {
        <div class="mt-8 grid gap-6 md:grid-cols-3">
          <article class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:col-span-2">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 class="text-xl font-bold text-slate-900">{{ d.fullNameAr }}</h2>
                @if (d.fullNameEn) {
                  <p class="text-sm text-slate-500" dir="ltr">{{ d.fullNameEn }}</p>
                }
              </div>
              <span class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                {{ d.tierNameAr }} — {{ d.status }}
              </span>
            </div>

            <dl class="mt-6 grid gap-4 sm:grid-cols-3">
              <div class="rounded-xl bg-slate-50 p-4">
                <dt class="text-xs text-slate-500">رقم العضوية</dt>
                <dd class="mt-1 font-mono text-base font-bold text-slate-900" dir="ltr">{{ d.membershipNumber }}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-4">
                <dt class="text-xs text-slate-500">رصيد النقاط</dt>
                <dd class="mt-1 text-2xl font-extrabold text-emerald-700">{{ d.points }}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-4">
                <dt class="text-xs text-slate-500">تاريخ الانتهاء</dt>
                <dd class="mt-1 text-sm font-semibold text-slate-800" dir="ltr">
                  {{ d.expiresAt ? d.expiresAt.slice(0, 10) : '—' }}
                </dd>
              </div>
            </dl>

            <div class="mt-6">
              <h3 class="text-sm font-bold text-slate-800">الشارات المكتسبة</h3>
              @if (d.badges.length === 0) {
                <p class="mt-2 text-xs text-slate-500">لم تُكتسب شارات بعد. شارك في الفعاليات لجمع النقاط والشارات.</p>
              } @else {
                <ul class="mt-2 flex flex-wrap gap-2">
                  @for (badge of d.badges; track badge) {
                    <li class="rounded-lg bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
                      {{ badge }}
                    </li>
                  }
                </ul>
              }
            </div>

            <div class="mt-6">
              <button
                type="button"
                (click)="renew()"
                [disabled]="renewing()"
                class="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {{ renewing() ? 'جاري التجديد...' : 'تجديد العضوية لسنة إضافية' }}
              </button>
            </div>
          </article>

          <aside class="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h2 class="text-sm font-bold text-slate-800">رمز التحقق السريع (QR)</h2>
            <svg
              viewBox="0 0 120 120"
              role="img"
              [attr.aria-label]="'رمز التحقق للعضوية ' + d.membershipNumber"
              class="my-4 h-36 w-36 rounded-xl border border-slate-200 bg-white p-2"
            >
              <rect x="8" y="8" width="32" height="32" fill="#0f172a" />
              <rect x="14" y="14" width="20" height="20" fill="#ffffff" />
              <rect x="19" y="19" width="10" height="10" fill="#047857" />
              <rect x="80" y="8" width="32" height="32" fill="#0f172a" />
              <rect x="86" y="14" width="20" height="20" fill="#ffffff" />
              <rect x="91" y="19" width="10" height="10" fill="#047857" />
              <rect x="8" y="80" width="32" height="32" fill="#0f172a" />
              <rect x="14" y="86" width="20" height="20" fill="#ffffff" />
              <rect x="19" y="91" width="10" height="10" fill="#047857" />
              <rect x="52" y="16" width="16" height="16" fill="#0f172a" />
              <rect x="52" y="52" width="20" height="20" fill="#047857" />
              <rect x="84" y="56" width="24" height="12" fill="#0f172a" />
              <rect x="56" y="84" width="16" height="24" fill="#0f172a" />
              <rect x="84" y="84" width="24" height="24" fill="#047857" />
            </svg>
            <p class="font-mono text-sm font-bold text-slate-900" dir="ltr">{{ d.membershipNumber }}</p>
            <p class="mt-1 text-xs text-slate-500">أبرز هذا الرمز عند بوابة الفعالية لتسجيل حضورك.</p>
          </aside>
        </div>
      } @else if (!loading()) {
        <p class="mt-8 text-sm text-slate-600">تعذر تحميل بيانات العضو.</p>
      }

      <dialog
        #cesDialog
        closedby="any"
        aria-labelledby="ces-dialog-title"
        class="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div class="flex items-center justify-between gap-4">
          <h2 id="ces-dialog-title" class="text-xl font-bold text-slate-900">تقييم سهولة التجربة (CES 1–7)</h2>
          <button
            type="button"
            (click)="cesDialog.close()"
            aria-label="إغلاق نافذة التقييم"
            class="rounded-lg border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            إغلاق
          </button>
        </div>

        <form (submit)="submitCes($event)" class="mt-5 space-y-5">
          <fieldset class="space-y-2">
            <legend class="mb-2 text-sm font-semibold text-slate-800">
              ما مدى سهولة استخدام بوابة العضوية اليوم؟ (1 = صعب جداً، 7 = سهل جداً)
            </legend>
            <div class="grid grid-cols-7 gap-2">
              @for (n of [1, 2, 3, 4, 5, 6, 7]; track n) {
                <label
                  class="flex cursor-pointer flex-col items-center rounded-xl border py-2.5 text-sm font-bold transition"
                  [class.border-emerald-700]="cesScore() === n"
                  [class.bg-emerald-50]="cesScore() === n"
                >
                  <input
                    type="radio"
                    name="cesScore"
                    [value]="n"
                    [checked]="cesScore() === n"
                    (change)="cesScore.set(n)"
                    class="mb-1 accent-emerald-700"
                  />
                  <span>{{ n }}</span>
                </label>
              }
            </div>
          </fieldset>

          <div>
            <label for="ces-comment" class="block text-sm font-semibold text-slate-800">ملاحظات إضافية (اختياري)</label>
            <textarea
              id="ces-comment"
              name="comment"
              rows="3"
              [(ngModel)]="cesComment"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2">
            <button
              type="button"
              (click)="cesDialog.close()"
              class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إلغاء
            </button>
            <button
              type="submit"
              class="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800"
            >
              إرسال التقييم
            </button>
          </div>
        </form>
      </dialog>
    </section>
  `,
})
export class MemberDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cesDialog = viewChild<ElementRef<HTMLDialogElement>>('cesDialog');

  protected readonly loading = signal(true);
  protected readonly renewing = signal(false);
  protected readonly dashboard = signal<MemberDashboard | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly cesScore = signal(7);
  protected cesComment = '';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.dashboard.set(await firstValueFrom(this.api.getMemberDashboard()));
    } finally {
      this.loading.set(false);
    }
  }

  protected openCesDialog(): void {
    this.cesDialog()?.nativeElement.showModal();
  }

  protected async renew(): Promise<void> {
    this.renewing.set(true);
    try {
      const res = await firstValueFrom(this.api.renewMembership());
      if (res?.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      await this.load();
      this.notice.set('تم تجديد العضوية بنجاح لسنة إضافية.');
    } finally {
      this.renewing.set(false);
    }
  }

  protected async submitCes(event: Event): Promise<void> {
    event.preventDefault();
    await firstValueFrom(
      this.api.submitMemberCes({
        touchpoint: 'MEMBER_PORTAL',
        score: this.cesScore(),
        comment: this.cesComment.trim() || undefined,
      }),
    );
    this.cesComment = '';
    this.cesDialog()?.nativeElement.close();
    await this.load();
    this.notice.set('شكراً لتقييمك! تم تسجيل 5 نقاط إضافية في رصيدك.');
  }
}
