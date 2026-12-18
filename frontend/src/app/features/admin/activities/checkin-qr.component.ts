import { Component, computed, ElementRef, inject, input, OnDestroy, signal, viewChild, effect } from '@angular/core';
import { AdminApiService, errorMessage } from '../admin-api.service';
import { dateTime } from '../admin-format';
import { CheckInCode } from '../admin.models';

/**
 * The attendance QR staff put on a screen at the door. Members scan it with their phone camera,
 * which opens /checkin in Athar and records their attendance. The code inside rotates every 30 s
 * (server-side HMAC), so a photo sent to someone who is not there stops working within two minutes.
 */
@Component({
  selector: 'athar-checkin-qr',
  template: `
    <div #frame class="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 text-center" [class.justify-center]="fullscreen()">
      @if (error()) {
        <p role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">{{ error() }}</p>
      } @else if (code(); as c) {
        @if (!c.open) {
          <div class="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <p class="font-bold">التسجيل الذاتي مغلق لهذه الفعالية الآن</p>
            <p class="mt-1">يفتح من {{ dateTime(c.opensAt) }} حتى {{ dateTime(c.closesAt) }}. للتجربة الآن عدّل موعد الفعالية ليكون قريباً.</p>
          </div>
        } @else if (image()) {
          <p class="font-bold text-slate-900" [class]="fullscreen() ? 'text-3xl' : 'text-sm'">امسح الرمز بكاميرا جوالك لتسجيل حضورك</p>
          <img [src]="image()" alt="رمز QR لتسجيل الحضور" class="my-3 aspect-square w-full" [style.max-width]="fullscreen() ? '70vh' : '16rem'" />
          <p class="text-slate-500" [class]="fullscreen() ? 'text-lg' : 'text-xs'">رمز ثابت لهذه الفعالية، يمكن طباعته. يعمل خلال وقت تسجيل الحضور فقط.</p>
        }
        <button type="button" (click)="toggleFullscreen()" class="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
          {{ fullscreen() ? 'إغلاق ملء الشاشة' : 'عرض بملء الشاشة' }}
        </button>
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
  private readonly now = signal(Date.now());
  /** When the next code is due, on this device's clock (from the server's relative refresh time). */
  private readonly nextAt = signal(0);
  protected readonly secondsLeft = computed(() => Math.max(0, Math.ceil((this.nextAt() - this.now()) / 1000)));
  protected readonly dateTime = dateTime;

  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly tick = setInterval(() => this.now.set(Date.now()), 1000);
  /** Bumped when the activity changes or the component is destroyed, so late answers are dropped. */
  private session = 0;
  private readonly onFullscreenChange = () => this.fullscreen.set(document.fullscreenElement === this.frame().nativeElement);

  constructor() {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    effect(() => {
      const id = this.activityId();
      this.session++;
      clearTimeout(this.refreshTimer);
      this.code.set(null);
      this.image.set(null);
      void this.refresh(id, this.session);
    });
  }

  ngOnDestroy(): void {
    this.session++;
    clearTimeout(this.refreshTimer);
    clearInterval(this.tick);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
  }

  protected toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void this.frame().nativeElement.requestFullscreen?.();
  }

  private async refresh(activityId: string, session: number): Promise<void> {
    let retryMs = 30_000;
    try {
      const c = await this.api.checkInCode(activityId);
      if (session !== this.session) return;
      // Use the server's relative time, capped at one rotation: the device clock may be off.
      retryMs = Math.min(Math.max(c.refreshInMillis, 0), ROTATION_MS) + 250;
      this.nextAt.set(Date.now() + retryMs);
      this.error.set(null);
      this.code.set(c);
      if (c.open) {
        const url = `${location.origin}/checkin?a=${c.activityId}&t=${encodeURIComponent(c.token)}`;
        const png = await toQrDataUrl(url);
        if (session !== this.session) return;
        this.image.set(png);
      }
    } catch (e) {
      if (session !== this.session) return;
      this.error.set(`تعذر تحميل رمز الحضور: ${errorMessage(e)}`);
      retryMs = 5_000;
    }
    if (session === this.session) this.refreshTimer = setTimeout(() => void this.refresh(activityId, session), retryMs);
  }
}

/** Server rotation period; a refresh is never scheduled further out than this. */
const ROTATION_MS = 30_000;

/** Draws the QR with the small "qrcode" package, loaded only when a QR is shown. */
async function toQrDataUrl(text: string): Promise<string> {
  const mod = await import('qrcode');
  const qr = (mod as unknown as { default?: typeof mod }).default ?? mod;
  return qr.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: 512 });
}
