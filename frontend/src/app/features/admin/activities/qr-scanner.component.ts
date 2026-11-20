import { Component, ElementRef, OnDestroy, output, signal, viewChild } from '@angular/core';

/** Minimal typing for the Shape Detection API (not yet in TypeScript's DOM lib). */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const SCAN_INTERVAL_MS = 250;
const SAME_CODE_COOLDOWN_MS = 3000;

/**
 * Camera QR scanner for member badges. Uses the browser's built-in BarcodeDetector
 * (Chrome on Android, ChromeOS and macOS; Safari/Firefox and Windows Chrome fall back to manual
 * entry or a USB/Bluetooth scanner, which types into the manual field like a keyboard).
 */
@Component({
  selector: 'athar-qr-scanner',
  standalone: true,
  template: `
    @if (!supported) {
      <p class="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
        المتصفح لا يدعم مسح QR بالكاميرا. استخدم الإدخال اليدوي أو قارئ باركود خارجي، أو افتح الصفحة من Chrome على الجوال.
      </p>
    } @else {
      <div class="overflow-hidden rounded-2xl bg-slate-900">
        <div class="relative aspect-4/3" [class.hidden]="!active()">
          <video #video class="h-full w-full object-cover" muted playsinline aria-label="معاينة الكاميرا"></video>
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div class="h-1/2 w-1/2 rounded-2xl border-4 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]"></div>
          </div>
        </div>
        <div class="flex items-center justify-between gap-3 p-3">
          <p class="text-xs text-slate-300">{{ message() }}</p>
          @if (active()) {
            <button type="button" (click)="stop()" class="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20">إيقاف الكاميرا</button>
          } @else {
            <button type="button" (click)="start()" class="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400">تشغيل الكاميرا للمسح</button>
          }
        </div>
      </div>
    }
  `,
})
export class QrScannerComponent implements OnDestroy {
  readonly scanned = output<string>();

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly Detector = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;

  protected readonly supported = !!this.Detector && !!navigator.mediaDevices?.getUserMedia;
  protected readonly active = signal(false);
  protected readonly message = signal('وجّه الكاميرا نحو رمز QR في بطاقة العضو.');

  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastCode = '';
  private lastAt = 0;
  /** True while waiting for camera permission, so a second click cannot open a second camera. */
  private starting = false;
  /**
   * Bumped by every start and stop. Work that resumes after an await (camera permission, a frame
   * being decoded) checks it and gives up if the session it belonged to was stopped meanwhile.
   */
  private session = 0;

  async start(): Promise<void> {
    if (!this.Detector || this.active() || this.starting) return;
    this.starting = true;
    const session = ++this.session;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (session !== this.session) {
        // Stopped or destroyed while the permission prompt was open: release the camera at once.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.active.set(true);
      const el = this.video()?.nativeElement;
      if (!el) return this.stop();
      el.srcObject = stream;
      await el.play();
      if (session !== this.session) return;
      this.message.set('جارٍ المسح…');
      this.loop(new this.Detector({ formats: ['qr_code'] }), el, session);
    } catch {
      if (session !== this.session) return;
      this.stop();
      this.message.set('تعذر الوصول للكاميرا. اسمح بالإذن من إعدادات المتصفح أو استخدم الإدخال اليدوي.');
    } finally {
      if (session === this.session) this.starting = false;
    }
  }

  stop(): void {
    this.session++; // invalidates a pending start() and any frame still being decoded
    this.starting = false;
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.active.set(false);
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private loop(detector: BarcodeDetectorLike, el: HTMLVideoElement, session: number): void {
    this.timer = setTimeout(async () => {
      if (session !== this.session) return;
      try {
        const codes = await detector.detect(el);
        if (session !== this.session) return; // scanning stopped while this frame was decoded
        const value = codes[0]?.rawValue?.trim();
        const now = Date.now();
        if (value && (value !== this.lastCode || now - this.lastAt > SAME_CODE_COOLDOWN_MS)) {
          this.lastCode = value;
          this.lastAt = now;
          navigator.vibrate?.(60);
          this.scanned.emit(value);
        }
      } catch {
        // A frame that cannot be decoded is normal; keep scanning.
      }
      if (session === this.session) this.loop(detector, el, session);
    }, SCAN_INTERVAL_MS);
  }
}
