import { Component, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MemberDashboard } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { LinkedinCardStudioComponent } from '../../../shared/components/linkedin-card-studio/linkedin-card-studio.component';

/** /studio — loads the signed-in member's real details and syncs whenever the active account changes. */
@Component({
  selector: 'athar-member-studio-page',
  standalone: true,
  imports: [LinkedinCardStudioComponent],
  template: `
    @if (dashboard(); as d) {
      <athar-linkedin-card-studio
        [membershipNumber]="d.membershipNumber"
        [tierCode]="d.tierCode"
        [tierNameAr]="d.tierNameAr"
        [fullNameAr]="d.fullNameAr"
        [fullNameEn]="d.fullNameEn"
        headlineAr=""
        [allowSaveForWelcome]="true"
        [savingCard]="savingCard()"
        [savedForWelcome]="savedCard()"
        (saveCard)="onSaveCard($event)"
      />
    } @else if (loading()) {
      <div class="cxa-page-shell px-4 py-16 text-center text-sm text-slate-600" role="status">
        جارٍ تحميل بيانات بطاقة العضوية…
      </div>
    } @else {
      <div class="cxa-page-shell px-4 py-16 text-center">
        <p class="text-sm text-slate-600">تعذر تحميل بيانات العضو لبطاقة الترحيب.</p>
        <button
          type="button"
          (click)="load()"
          class="mt-4 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          إعادة المحاولة
        </button>
      </div>
    }
  `,
})
export class MemberStudioPageComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly dashboard = signal<MemberDashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly savingCard = signal(false);
  protected readonly savedCard = signal(false);
  private loadSeq = 0;

  constructor() {
    effect(() => {
      this.auth.sessionVersion();
      untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.dashboard.set(null);
    this.savedCard.set(false);
    this.loading.set(true);
    try {
      const data = await firstValueFrom(this.api.getMemberDashboard());
      if (seq === this.loadSeq) {
        this.dashboard.set(data);
      }
    } catch {
      if (seq === this.loadSeq) {
        this.dashboard.set(null);
      }
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
      }
    }
  }

  protected async onSaveCard(file: File): Promise<void> {
    if (this.savingCard()) return;
    const seq = this.loadSeq;
    this.savingCard.set(true);
    try {
      await firstValueFrom(this.api.saveWelcomeCard(file));
      if (seq !== this.loadSeq) return;
      this.savedCard.set(true);
      this.toast.success('تم حفظ البطاقة', 'تم حفظ بطاقة الترحيب على الخادم لتجهيزها للنشر التلقائي.');
    } catch {
      if (seq !== this.loadSeq) return;
      this.toast.error('تعذر الحفظ', 'حدث خطأ أثناء حفظ البطاقة على الخادم.');
    } finally {
      this.savingCard.set(false);
    }
  }
}
