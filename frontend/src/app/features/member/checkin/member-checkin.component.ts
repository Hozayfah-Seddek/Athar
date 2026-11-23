import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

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
  imports: [RouterLink],
  template: `
    <main dir="rtl" class="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center p-6 text-center">
      @switch (state().kind) {
        @case ('loading') {
          <div class="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-700" aria-hidden="true"></div>
          <p class="mt-4 font-semibold text-slate-700" aria-live="polite">جارٍ تسجيل حضورك…</p>
        }
        @case ('ok') {
          @if (result(); as r) {
            <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full text-4xl text-white" [class]="r.alreadyCheckedIn ? 'bg-amber-500' : 'bg-emerald-600'" aria-hidden="true">
              {{ r.alreadyCheckedIn ? '!' : '✓' }}
            </div>
            <h1 class="mt-4 text-2xl font-extrabold text-slate-900" aria-live="polite">
              {{ r.alreadyCheckedIn ? 'حضورك مسجّل مسبقاً' : 'تم تسجيل حضورك' }}
            </h1>
            <p class="mt-2 text-slate-600">أهلاً {{ r.fullNameAr }}</p>
            @if (!r.alreadyCheckedIn) {
              <p class="mt-4 rounded-2xl bg-emerald-50 p-4 font-bold text-emerald-900 ring-1 ring-emerald-200">
                +{{ r.pointsAwarded }} نقطة · رصيدك الآن {{ r.totalPoints }} نقطة
              </p>
            } @else {
              <p class="mt-4 text-sm text-slate-500">لا تُضاف نقاط عند المسح مرة ثانية.</p>
            }
          }
        }
        @case ('error') {
          <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-600 text-4xl text-white" aria-hidden="true">✕</div>
          <h1 class="mt-4 text-2xl font-extrabold text-slate-900">تعذر تسجيل الحضور</h1>
          <p role="alert" class="mt-2 text-slate-700">{{ errorText() }}</p>
        }
      }
      <a routerLink="/member" class="mt-8 inline-block rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800">الذهاب إلى لوحتي</a>
    </main>
  `,
})
export class MemberCheckInComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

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
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activityId) || !token) {
      this.state.set({ kind: 'error', message: 'الرابط غير مكتمل. امسح رمز الفعالية المعروض على الشاشة مرة أخرى.' });
      return;
    }
    try {
      const result = await firstValueFrom<CheckInResult>(
        this.http.post<CheckInResult>(`/api/activities/${activityId}/check-in`, { token }),
      );
      this.state.set({ kind: 'ok', result });
    } catch (e) {
      this.state.set({ kind: 'error', message: messageFor(e) });
    }
  }
}

function messageFor(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  const detail = String((e.error as { detail?: string } | null)?.detail ?? '');
  if (e.status === 0) return 'لا يوجد اتصال بالإنترنت. تأكد من الاتصال وامسح الرمز مرة أخرى.';
  if (detail.startsWith('Check-in code expired')) return 'انتهت صلاحية الرمز (يتجدد كل 30 ثانية). امسح الرمز الظاهر على الشاشة الآن.';
  if (detail.startsWith('Check-in is closed')) return 'التسجيل مغلق لهذه الفعالية الآن. يفتح قبل البداية بساعتين.';
  if (detail.startsWith('No active member')) return 'عضويتك غير نشطة (منتهية أو موقوفة أو بانتظار السداد). جدّد عضويتك من لوحتك أو راجع مكتب العضويات.';
  if (detail.startsWith('Only members')) return 'هذا الحساب ليس حساب عضو. سجّل الدخول بحساب العضو.';
  if (e.status === 404) return 'الفعالية غير موجودة.';
  return 'تعذر تسجيل الحضور. اطلب من الموظف تسجيلك برقم عضويتك.';
}
