import { Component, effect, ElementRef, inject, input, OnDestroy, signal, viewChild } from '@angular/core';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime } from '../admin-format';
import { CheckInCode } from '../admin.models';

/**
 * Permanent, printable attendance QR for an activity. One token is persisted per activity so staff
 * can print or download the QR ahead of time; self check-in still enforces the open time window.
 */
@Component({
  selector: 'athar-checkin-qr',
  template: `
    <div #frame class="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 text-center" [class.justify-center]="fullscreen()">
      @if (error()) {
        <p role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">{{ error() }}</p>
      } @else if (code(); as c) {
        @if (!c.open) {
          <div class="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
            التسجيل الذاتي مغلق حالياً · يفتح من {{ dateTime(c.opensAt) }} حتى {{ dateTime(c.closesAt) }}. يمكنك طباعة الرمز مسبقاً.
          </div>
        }
        @if (image(); as png) {
          <p class="font-bold text-slate-900" [class]="fullscreen() ? 'text-3xl' : 'text-sm'">امسح الرمز بكاميرا جوالك لتسجيل حضورك</p>
          <img [src]="png" alt="رمز QR لتسجيل الحضور" class="my-3 aspect-square w-full" [style.max-width]="fullscreen() ? '70vh' : '16rem'" />
          <p class="text-slate-500" [class]="fullscreen() ? 'text-lg' : 'text-xs'">رمز ثابت لهذه الفعالية — جاهز للعرض أو الطباعة</p>
          <div class="mt-3 flex flex-wrap items-center justify-center gap-2">
            <a [href]="png" [download]="'checkin-' + activityId() + '.png'" class="rounded-lg bg-[#23224E] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#3D3D96]">
              تحميل للطباعة
            </a>
            <button type="button" (click)="toggleFullscreen()" class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              {{ fullscreen() ? 'إغلاق ملء الشاشة' : 'عرض بملء الشاشة' }}
            </button>
          </div>
        }
      } @else {
        <div class="aspect-square w-full max-w-64 ui-skeleton rounded-xl bg-slate-200/70" aria-hidden="true"></div>
      }
    </div>
  `,
})
export class CheckInQrComponent implements OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  readonly activityId = input.required<string>();

  protected readonly code = signal<CheckInCode | null>(null);
  protected readonly image = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly fullscreen = signal(false);
  protected readonly dateTime = dateTime;

  private session = 0;
  private readonly onFullscreenChange = () => this.fullscreen.set(document.fullscreenElement === this.frame().nativeElement);

  constructor() {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    effect(() => {
      const id = this.activityId();
      this.session++;
      this.code.set(null);
      this.image.set(null);
      void this.load(id, this.session);
    });
  }

  ngOnDestroy(): void {
    this.session++;
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
  }

  protected toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void this.frame().nativeElement.requestFullscreen?.();
  }

  private async load(activityId: string, session: number): Promise<void> {
    try {
      const c = await this.api.checkInCode(activityId);
      if (session !== this.session) return;
      this.error.set(null);
      this.code.set(c);
      const url = `${location.origin}/checkin?a=${c.activityId}&t=${encodeURIComponent(c.token)}`;
      const png = await toQrDataUrl(url);
      if (session !== this.session) return;
      this.image.set(png);
    } catch (e) {
      if (session !== this.session) return;
      this.error.set(`تعذر تحميل رمز الحضور: ${errorMessage(e)}`);
    }
  }
}

/** Draws the QR with the small "qrcode" package, loaded only when a QR is shown. */
async function toQrDataUrl(text: string): Promise<string> {
  const mod = await import('qrcode');
  const qr = (mod as unknown as { default?: typeof mod }).default ?? mod;
  return qr.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 1024 });
}
