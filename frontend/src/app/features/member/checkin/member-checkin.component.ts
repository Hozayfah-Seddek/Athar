import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../../core/services/toast.service';
import { CesPulseComponent } from '../../../shared/components/ces-pulse/ces-pulse.component';

interface CheckInResult {
  membershipNumber: string;
  fullNameAr: string;
  tierNameAr: string;
  alreadyCheckedIn: boolean;
  pointsAwarded: number;
  totalPoints: number;
  attendeeCount: number;
}

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; result: CheckInResult }
  | { kind: 'error'; message: string };

/**
 * Opened by the phone camera after scanning the activity QR (/checkin?a=<activity>&t=<code>).
 * authGuard sends signed-out members to /login?returnUrl=/checkin?a=..&t=.. and the login page
 * navigates back to that full URL, so the scan still counts after signing in (the code stays valid
 * for about two minutes). The member is taken from the session, never from the link.
 */
@Component({
  selector: 'athar-member-checkin',
  imports: [RouterLink, CesPulseComponent],
  template: `
    <div class="cxa-page-shell flex items-center justify-center px-4 py-12">
      <main dir="rtl" class="w-full max-w-md rounded-3xl border border-[#e5e7eb] bg-white p-8 text-center shadow-lg">
        @switch (state().kind) {
          @case ('idle') {
            <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#3D3D96]/10 text-[#3D3D96]" aria-hidden="true">
              <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6M20 20v-1" />
              </svg>
            </div>
            <h1 class="mt-5 text-2xl font-extrabold text-[#23224E]">تسجيل حضور الفعاليات</h1>
            <p class="mt-2 text-sm leading-relaxed text-[#666666]">
              عند حضورك لأي فعالية، وجّه كاميرا جوالك نحو رمز QR المعروض على الشاشة ليُفتح هذا الرابط تلقائياً وتُحتسب نقاط الأثر في رصيدك.
            </p>
            <p class="mt-4 rounded-2xl border border-[#3D3D96]/15 bg-[#EDEDF7]/70 px-4 py-3 text-xs leading-relaxed text-[#23224E]">
              يتجدد رمز الحضور كل 30 ثانية ويُفتح التسجيل قبل بداية الفعالية بساعتين.
            </p>
          }
          @case ('loading') {
            <div class="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-[#3D3D96]/20 border-t-[#3D3D96]" aria-hidden="true"></div>
            <p class="mt-4 font-semibold text-slate-700" aria-live="polite">جارٍ تسجيل حضورك…</p>
          }
          @case ('ok') {
            @if (result(); as r) {
              <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full text-4xl text-white shadow-md" [class]="r.alreadyCheckedIn ? 'bg-amber-500' : 'bg-[#1E7A4D]'" aria-hidden="true">
                {{ r.alreadyCheckedIn ? '!' : '✓' }}
              </div>
              <h1 class="mt-5 text-2xl font-extrabold text-[#23224E]" aria-live="polite">
                {{ r.alreadyCheckedIn ? 'حضورك مسجّل مسبقاً' : 'تم تسجيل حضورك بنجاح' }}
              </h1>
              <p class="mt-2 text-sm text-[#666666]">أهلاً {{ r.fullNameAr }} ({{ r.tierNameAr }})</p>
              @if (!r.alreadyCheckedIn) {
                <p class="mt-5 rounded-2xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 p-4 font-bold text-[#3D3D96]">
                  +{{ r.pointsAwarded }} نقطة أثر · رصيدك الآن {{ r.totalPoints }} نقطة
                </p>
              } @else {
                <p class="mt-4 text-sm text-slate-500">لا تُضاف نقاط عند المسح مرة ثانية.</p>
              }
              <athar-ces-pulse
                class="mt-6 block"
                touchpoint="EVENT_CHECKIN"
                mode="member"
                prompt="ما مدى سهولة تسجيل حضورك للفعالية؟"
              />
            }
          }
          @case ('error') {
            <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-600 text-4xl text-white shadow-md" aria-hidden="true">✕</div>
            <h1 class="mt-5 text-2xl font-extrabold text-[#23224E]">تعذر تسجيل الحضور</h1>
            <p role="alert" class="mt-2 text-sm leading-relaxed text-[#666666]">{{ errorText() }}</p>
          }
        }
        <a routerLink="/member" class="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-[#3D3D96] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#32327D]">الذهاب إلى لوحة العضو</a>
      </main>
    </div>
  `,
})
export class MemberCheckInComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly result = computed(() => {
    const s = this.state();
    return s.kind === 'ok' ? s.result : null;
  });
  protected readonly errorText = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : '';
  });

  ngOnInit(): void {
    void this.checkIn();
  }

  private async checkIn(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const activityId = params.get('a')?.trim() ?? '';
    const token = params.get('t') ?? '';
    if (!activityId && !token) {
      this.state.set({ kind: 'idle' });
      return;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activityId) || !token) {
      const message = 'الرابط غير مكتمل. امسح رمز الفعالية المعروض على الشاشة مرة أخرى.';
      this.state.set({ kind: 'error', message });
      this.toast.error('تعذر تسجيل الحضور', message);
      return;
    }
    try {
      const result = await firstValueFrom<CheckInResult>(
        this.http.post<CheckInResult>(`/api/activities/${activityId}/check-in`, { token }),
      );
      this.state.set({ kind: 'ok', result });
      if (result.alreadyCheckedIn) {
        this.toast.info('حضورك مسجّل مسبقاً', 'تم تسجيل حضورك لهذه الفعالية من قبل.');
      } else {
        this.toast.success('تم تسجيل حضورك', `أُضيفت +${result.pointsAwarded} نقطة أثر إلى رصيدك.`);
      }
    } catch (e) {
      const message = messageFor(e);
      this.state.set({ kind: 'error', message });
      this.toast.error('تعذر تسجيل الحضور', message);
    }
  }
}

function messageFor(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  const detail = String((e.error as { detail?: string } | null)?.detail ?? '');
  if (e.status === 0) return 'لا يوجد اتصال بالإنترنت. تأكد من الاتصال وامسح الرمز مرة أخرى.';
  if (detail.startsWith('Check-in code expired')) return 'انتهت صلاحية الرمز (يتجدد كل 30 ثانية). امسح الرمز الظاهر على الشاشة الآن.';
  if (detail.startsWith('Check-in is closed')) return 'التسجيل مغلق لهذه الفعالية الآن. يفتح قبل البداية بساعتين.';
  if (detail.startsWith('Minimum level required:')) {
    const req = Number(detail.replace('Minimum level required:', '').trim()) || 2;
    const pts = req === 4 ? 300 : req === 3 ? 150 : req === 2 ? 50 : 0;
    return `يتطلب هذا النشاط المستوى ${req} (${pts} نقطة أثر) على الأقل لحضوره.`;
  }
  if (detail.startsWith('No active member')) return 'عضويتك غير نشطة (منتهية أو موقوفة أو بانتظار السداد). جدّد عضويتك من لوحتك أو راجع مكتب العضويات.';
  if (detail.startsWith('Only members')) return 'هذا الحساب ليس حساب عضو. سجّل الدخول بحساب العضو.';
  if (e.status === 404) return 'الفعالية غير موجودة.';
  return 'تعذر تسجيل الحضور. اطلب من الموظف تسجيلك برقم عضويتك.';
}
