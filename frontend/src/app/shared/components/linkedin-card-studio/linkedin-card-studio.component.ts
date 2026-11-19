import {
  afterRenderEffect,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { encodeQr } from './qr-matrix';

const CARD_W = 1200;
const CARD_H = 627;
const BG_URL = '/assets/linkedin-card-bg.png';
const BG_LOAD_TIMEOUT_MS = 5000;
const MAX_PREPARE_RETRIES = 2;
const PREPARE_RETRY_DELAY_MS = 250;
const EXPORT_NAME = 'athar-membership-card.png';
const QR_QUIET = 4;
const NAME_AR_FONT_SIZE = 48;
const NAME_AR_MIN_SINGLE_LINE_SIZE = 28;
const NAME_AR_WRAP_MAX_SIZE = 32;
const NAME_AR_WRAP_MIN_SIZE = 20;
const NAME_EN_FONT_SIZE = 26;
const NAME_EN_MIN_SINGLE_LINE_SIZE = 16;
const NAME_EN_WRAP_MIN_SIZE = 12;
const NAME_AR_TOO_LONG_ERROR =
  'الاسم بالعربية أطول من المساحة المتاحة في البطاقة؛ يرجى اختصاره قبل التصدير.';

type CardTier = 'AFFILIATE' | 'AMBASSADOR' | 'SUPPORTER';

interface RenderedCard {
  key: string;
  file: File;
  membershipNumber: string;
}

interface FittedText {
  fontSize: number;
  lines: string[];
  fits: boolean;
}

interface CardFields {
  membershipNumber: string;
  tierCode: string;
  tierNameAr: string;
  nameAr: string;
  nameEn: string;
  headline: string;
}

interface FitOptions {
  baseSize: number;
  minSingleLineSize: number;
  wrapMaxSize: number;
  wrapMinSize: number;
  fontWeight: number;
}

const SLOT = {
  BRAND: { x: 72, y: 104, maxWidth: 360 },
  TIER: { x: 1128, y: 74, maxWidth: 280 },
  NAME_AR: { x: 1128, y: 268, maxWidth: 760 },
  NAME_EN: { x: 1128, y: 334, maxWidth: 760 },
  HEADLINE: { x: 1128, y: 396, maxWidth: 760 },
  MEMBERSHIP: { x: 72, y: 568, maxWidth: 320 },
  QR: { x: 72, y: 348, size: 174, maxWidth: 174 },
} as const;

const THEMES: Record<CardTier, { labelAr: string; accent: string; badgeFill: string }> = {
  AFFILIATE: { labelAr: 'عضو منتسب', accent: '#38bdf8', badgeFill: '#0284c7' },
  AMBASSADOR: { labelAr: 'سفير تجربة العميل', accent: '#fbbf24', badgeFill: '#b45309' },
  SUPPORTER: { labelAr: 'داعم استراتيجي', accent: '#fde68a', badgeFill: '#92400e' },
};

const FONT_SANS = "'IBM Plex Sans Arabic', 'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif";
const FONT_MONO = "'JetBrains Mono', Consolas, ui-monospace, monospace";

let measureCtx: CanvasRenderingContext2D | null | undefined;

function measureTextWidth(
  text: string,
  fontSize: number,
  fontFamily: string,
  fontWeight = 600,
): number {
  if (!text) return 0;
  if (measureCtx === undefined) {
    measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  if (measureCtx) {
    measureCtx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    return measureCtx.measureText(text).width;
  }
  let units = 0;
  for (const ch of text) {
    if ('WMGOQD@'.includes(ch)) units += 0.9;
    else if ("ilI1 .-,!'|".includes(ch)) units += 0.34;
    else if (ch >= 'A' && ch <= 'Z') units += 0.72;
    else if (ch >= '\u0600' && ch <= '\u06FF') units += 0.6;
    else units += 0.58;
  }
  const weightScale = fontWeight >= 700 ? 1.06 : 1;
  return units * fontSize * weightScale;
}

function splitBalanced(text: string): [string, string] {
  const mid = Math.floor(text.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 1; i < text.length - 1; i++) {
    if (/\s/.test(text[i])) {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx > 0) {
    const first = text.slice(0, bestIdx).trim();
    const second = text.slice(bestIdx + 1).trim();
    if (first && second) return [first, second];
  }
  return [text.slice(0, mid), text.slice(mid)];
}

function fitSlotText(rawText: string, maxWidth: number, opts: FitOptions): FittedText {
  const text = rawText.trim();
  if (!text) return { fontSize: opts.baseSize, lines: [''], fits: true };
  const budget = maxWidth * 0.96;
  const widthAtDefault = measureTextWidth(text, opts.baseSize, FONT_SANS, opts.fontWeight);
  if (widthAtDefault <= budget) {
    return { fontSize: opts.baseSize, lines: [text], fits: true };
  }
  let scaled = Math.min(opts.baseSize - 1, Math.floor((opts.baseSize * budget) / widthAtDefault));
  if (scaled >= opts.minSingleLineSize) {
    while (
      scaled >= opts.minSingleLineSize &&
      measureTextWidth(text, scaled, FONT_SANS, opts.fontWeight) > budget
    ) {
      scaled--;
    }
    if (scaled >= opts.minSingleLineSize) {
      return { fontSize: scaled, lines: [text], fits: true };
    }
  }
  const lines = splitBalanced(text);
  for (let size = opts.wrapMaxSize; size >= opts.wrapMinSize; size--) {
    if (
      measureTextWidth(lines[0], size, FONT_SANS, opts.fontWeight) <= budget &&
      measureTextWidth(lines[1], size, FONT_SANS, opts.fontWeight) <= budget
    ) {
      return { fontSize: size, lines, fits: true };
    }
  }
  return { fontSize: opts.wrapMinSize, lines, fits: false };
}

@Component({
  selector: 'athar-linkedin-card-studio',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 class="text-3xl font-bold text-slate-900">استوديو بطاقة لينكدإن</h1>
      <p class="mt-2 max-w-2xl text-slate-600">
        عدّل الاسم والمسمى، ثم صدّر البطاقة بصيغة PNG بحجم 1200 × 627.
      </p>

      <div class="mt-8 grid gap-8 lg:grid-cols-12">
        <form
          (submit)="onSubmit($event)"
          class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4"
        >
          <fieldset class="space-y-4">
            <legend class="text-sm font-semibold text-slate-800">نصوص قابلة للتعديل</legend>
            <div>
              <label for="card-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
              <input
                id="card-name-ar"
                name="fullNameAr"
                type="text"
                autocomplete="name"
                enterkeyhint="next"
                maxlength="80"
                [attr.aria-invalid]="nameArTooLong() ? 'true' : null"
                [attr.aria-describedby]="nameArTooLong() ? 'card-name-ar-error' : null"
                [ngModel]="nameAr()"
                (ngModelChange)="nameAr.set($event)"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
              @if (nameArTooLong()) {
                <p id="card-name-ar-error" role="alert" class="mt-1 text-sm text-red-700">
                  {{ nameArTooLongError }}
                </p>
              }
            </div>
            <div>
              <label for="card-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
              <input
                id="card-name-en"
                name="fullNameEn"
                type="text"
                dir="ltr"
                lang="en"
                autocomplete="name"
                enterkeyhint="next"
                maxlength="80"
                [ngModel]="nameEn()"
                (ngModelChange)="nameEn.set($event)"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label for="card-headline" class="block text-sm font-semibold text-slate-800">المسمى المهني</label>
              <input
                id="card-headline"
                name="headlineAr"
                type="text"
                autocomplete="organization-title"
                enterkeyhint="done"
                maxlength="100"
                [ngModel]="headline()"
                (ngModelChange)="headline.set($event)"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </fieldset>

          <div class="flex flex-col gap-2">
            <button
              type="submit"
              [disabled]="busy()"
              class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              تحميل البطاقة (PNG)
            </button>
            <button
              type="button"
              (click)="sharePng()"
              [disabled]="busy() || !shareReady()"
              class="w-full rounded-xl border border-emerald-700 px-5 py-3 text-base font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
            >
              مشاركة البطاقة
            </button>
          </div>
          <p role="status" aria-live="polite" aria-atomic="true" class="min-h-5 text-sm text-slate-600">
            {{ status() ?? '' }}
          </p>
        </form>

        <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-8">
          <p class="mb-3 text-sm font-semibold text-slate-700">المعاينة (1200 × 627)</p>
          <div
            class="relative aspect-[1200/627] w-full overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-emerald-950 via-emerald-900 to-amber-900"
          >
            @if (bgState() !== 'error') {
              <img
                [src]="bgUrl"
                width="1200"
                height="627"
                alt=""
                class="block h-full w-full object-cover"
                [class.invisible]="!bgVisible()"
                (load)="onBgLoad($event)"
                (error)="onBgError()"
              />
            }
            <svg
              #overlaySvg
              xmlns="http://www.w3.org/2000/svg"
              [attr.viewBox]="'0 0 ' + cardW + ' ' + cardH"
              [attr.width]="cardW"
              [attr.height]="cardH"
              direction="ltr"
              role="img"
              [attr.aria-label]="'بطاقة عضوية ' + membershipNumber()"
              class="absolute inset-0 h-full w-full"
            >
              <defs>
                <clipPath [attr.id]="textClipId">
                  <rect
                    [attr.x]="SLOT.NAME_AR.x - SLOT.NAME_AR.maxWidth"
                    y="0"
                    [attr.width]="SLOT.NAME_AR.maxWidth"
                    [attr.height]="cardH"
                  />
                </clipPath>
              </defs>
              <rect
                [attr.x]="SLOT.TIER.x - SLOT.TIER.maxWidth"
                [attr.y]="SLOT.TIER.y"
                [attr.width]="SLOT.TIER.maxWidth"
                height="48"
                rx="24"
                [attr.fill]="theme().badgeFill"
              />
              <text
                [attr.x]="SLOT.TIER.x - SLOT.TIER.maxWidth / 2"
                [attr.y]="SLOT.TIER.y + 31"
                direction="rtl"
                text-anchor="middle"
                fill="#ffffff"
                font-size="20"
                font-weight="700"
                [attr.font-family]="fontSans"
              >
                {{ tierLabel() }}
              </text>
              <text
                [attr.x]="SLOT.BRAND.x"
                [attr.y]="SLOT.BRAND.y"
                direction="ltr"
                text-anchor="start"
                fill="#ffffff"
                font-size="28"
                font-weight="700"
                [attr.font-family]="fontSans"
              >
                ATHAR | أثر
              </text>
              <text
                [attr.x]="SLOT.NAME_AR.x"
                [attr.y]="nameArY()"
                direction="rtl"
                text-anchor="start"
                [attr.clip-path]="'url(#' + textClipId + ')'"
                fill="#ffffff"
                [attr.font-size]="nameArLayout().fontSize"
                font-weight="800"
                [attr.font-family]="fontSans"
              >
                @if (nameArLayout().lines.length === 1) {
                  {{ nameArLayout().lines[0] }}
                } @else {
                  @for (line of nameArLayout().lines; track $index) {
                    <tspan [attr.x]="SLOT.NAME_AR.x" [attr.dy]="$first ? 0 : nameArLayout().fontSize + 10">{{ line }}</tspan>
                  }
                }
              </text>
              <text
                [attr.x]="SLOT.NAME_EN.x"
                [attr.y]="nameEnY()"
                direction="ltr"
                lang="en"
                text-anchor="end"
                [attr.clip-path]="'url(#' + textClipId + ')'"
                [attr.fill]="theme().accent"
                [attr.font-size]="nameEnLayout().fontSize"
                font-weight="600"
                [attr.font-family]="fontSans"
              >
                @if (nameEnLayout().lines.length === 1) {
                  {{ nameEnLayout().lines[0] }}
                } @else {
                  @for (line of nameEnLayout().lines; track $index) {
                    <tspan [attr.x]="SLOT.NAME_EN.x" [attr.dy]="$first ? 0 : nameEnLayout().fontSize + 6">{{ line }}</tspan>
                  }
                }
              </text>
              <text
                [attr.x]="SLOT.HEADLINE.x"
                [attr.y]="headlineY()"
                direction="rtl"
                text-anchor="start"
                [attr.clip-path]="'url(#' + textClipId + ')'"
                fill="#e2e8f0"
                font-size="22"
                [attr.font-family]="fontSans"
              >
                {{ headline() }}
              </text>
              <text
                [attr.x]="SLOT.MEMBERSHIP.x"
                [attr.y]="SLOT.MEMBERSHIP.y"
                direction="ltr"
                text-anchor="start"
                fill="#e2e8f0"
                font-size="20"
                [attr.font-family]="fontMono"
              >
                {{ membershipNumber() }}
              </text>
              @if (qr(); as q) {
                <rect
                  [attr.x]="SLOT.QR.x"
                  [attr.y]="SLOT.QR.y"
                  [attr.width]="SLOT.QR.size"
                  [attr.height]="SLOT.QR.size"
                  rx="12"
                  fill="#ffffff"
                />
                <g shape-rendering="crispEdges">
                  @let cell = SLOT.QR.size / (q.size + qrQuiet * 2);
                  @for (row of q.modules; track $index; let r = $index) {
                    @for (on of row; track $index; let c = $index) {
                      @if (on) {
                        <rect
                          [attr.x]="SLOT.QR.x + (c + qrQuiet) * cell"
                          [attr.y]="SLOT.QR.y + (r + qrQuiet) * cell"
                          [attr.width]="cell"
                          [attr.height]="cell"
                          fill="#064e3b"
                        />
                      }
                    }
                  }
                </g>
              }
            </svg>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LinkedinCardStudioComponent {
  private static nextId = 0;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly overlaySvg = viewChild<ElementRef<SVGSVGElement>>('overlaySvg');
  private prepareSeq = 0;
  private prepareTimer: ReturnType<typeof setTimeout> | null = null;
  private loadedBgImg: HTMLImageElement | null = null;

  protected readonly cardW = CARD_W;
  protected readonly cardH = CARD_H;
  protected readonly bgUrl = BG_URL;
  protected readonly SLOT = SLOT;
  protected readonly qrQuiet = QR_QUIET;
  protected readonly fontSans = FONT_SANS;
  protected readonly fontMono = FONT_MONO;
  protected readonly nameArTooLongError = NAME_AR_TOO_LONG_ERROR;
  protected readonly textClipId = `athar-card-text-clip-${++LinkedinCardStudioComponent.nextId}`;

  readonly membershipNumber = input('ATH-00001001');
  readonly tierCode = input<string>('AMBASSADOR');
  readonly tierNameAr = input<string | null | undefined>(undefined);
  readonly fullNameAr = input('سارة محمد العتيبي');
  readonly fullNameEn = input<string | null>('Sara Al-Otaibi');
  readonly headlineAr = input('قائدة تجربة العميل والتحول الرقمي');

  protected readonly nameAr = linkedSignal(() => this.fullNameAr());
  protected readonly nameEn = linkedSignal(() => this.fullNameEn() ?? '');
  protected readonly headline = linkedSignal(() => this.headlineAr());

  protected readonly bgState = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly bgVisible = computed(() => this.bgState() === 'loaded');
  protected readonly busy = signal(false);
  protected readonly status = signal<string | null>(null);
  protected readonly preparedCard = signal<RenderedCard | null>(null);

  protected readonly theme = computed(() => {
    const code = this.tierCode();
    return Object.hasOwn(THEMES, code) ? THEMES[code as CardTier] : THEMES.AMBASSADOR;
  });
  protected readonly tierLabel = computed(() => this.tierNameAr() || this.theme().labelAr);
  protected readonly nameArLayout = computed(() =>
    fitSlotText(this.nameAr(), SLOT.NAME_AR.maxWidth, {
      baseSize: NAME_AR_FONT_SIZE,
      minSingleLineSize: NAME_AR_MIN_SINGLE_LINE_SIZE,
      wrapMaxSize: NAME_AR_WRAP_MAX_SIZE,
      wrapMinSize: NAME_AR_WRAP_MIN_SIZE,
      fontWeight: 800,
    }),
  );
  protected readonly nameArTooLong = computed(() => !this.nameArLayout().fits);
  protected readonly nameArY = computed(() =>
    this.nameArLayout().lines.length > 1 ? SLOT.NAME_AR.y - 28 : SLOT.NAME_AR.y,
  );
  protected readonly nameEnLayout = computed(() =>
    fitSlotText(this.nameEn(), SLOT.NAME_EN.maxWidth, {
      baseSize: NAME_EN_FONT_SIZE,
      minSingleLineSize: NAME_EN_MIN_SINGLE_LINE_SIZE,
      wrapMaxSize: 20,
      wrapMinSize: NAME_EN_WRAP_MIN_SIZE,
      fontWeight: 600,
    }),
  );
  protected readonly nameEnY = computed(
    () => SLOT.NAME_EN.y + (this.nameArLayout().lines.length > 1 ? 8 : 0),
  );
  protected readonly headlineY = computed(
    () =>
      SLOT.HEADLINE.y +
      (this.nameArLayout().lines.length > 1 ? 8 : 0) +
      (this.nameEnLayout().lines.length > 1 ? 24 : 0),
  );
  protected readonly qr = computed(() => {
    const id = this.membershipNumber().trim();
    if (!id) return null;
    try {
      return encodeQr(id);
    } catch {
      return null;
    }
  });
  private readonly currentFields = computed<CardFields>(() => ({
    membershipNumber: this.membershipNumber(),
    tierCode: this.tierCode(),
    tierNameAr: this.tierNameAr() ?? '',
    nameAr: this.nameAr(),
    nameEn: this.nameEn(),
    headline: this.headline(),
  }));
  protected readonly cardKey = computed(() => this.buildCardKey(this.currentFields(), this.bgVisible()));
  protected readonly shareReady = computed(
    () => !this.nameArTooLong() && this.preparedCard()?.key === this.cardKey(),
  );

  constructor() {
    afterRenderEffect((onCleanup) => {
      const key = this.cardKey();
      const busy = this.busy();
      const invalid = this.nameArTooLong();
      const overlay = this.overlaySvg()?.nativeElement;
      if (busy || invalid || !overlay || untracked(() => this.preparedCard()?.key === key)) return;
      const seq = ++this.prepareSeq;
      this.clearPrepareTimer();
      this.prepareTimer = setTimeout(() => {
        this.prepareTimer = null;
        void this.prepareCard(seq, key, 0);
      }, 80);
      onCleanup(() => {
        this.clearPrepareTimer();
        this.prepareSeq++;
      });
    });
  }

  protected onBgLoad(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.loadedBgImg = img;
      this.bgState.set('loaded');
    }
  }

  protected onBgError(): void {
    this.loadedBgImg = null;
    this.bgState.set('error');
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void this.exportPng();
  }

  protected async exportPng(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.status.set(null);
    try {
      this.cdr.detectChanges();
      if (this.nameArTooLong()) {
        this.status.set(NAME_AR_TOO_LONG_ERROR);
        return;
      }
      const existing = this.preparedCard();
      const card = existing && existing.key === this.cardKey() ? existing : await this.rasterize();
      if (!card) {
        this.status.set('تعذر تصدير البطاقة؛ يرجى المحاولة مرة أخرى.');
        return;
      }
      if (card.key === this.cardKey()) {
        this.preparedCard.set(card);
      }
      this.download(card.file);
      this.status.set(`تم تنزيل البطاقة (${EXPORT_NAME}).`);
    } finally {
      this.busy.set(false);
    }
  }

  protected async sharePng(): Promise<void> {
    if (this.busy()) return;
    if (this.nameArTooLong()) {
      this.status.set(NAME_AR_TOO_LONG_ERROR);
      return;
    }
    const card = this.preparedCard();
    if (!card || card.key !== this.cardKey()) return;
    this.busy.set(true);
    this.status.set(null);
    try {
      const payload: ShareData = {
        files: [card.file],
        title: 'بطاقة عضوية أثر',
        text: card.membershipNumber,
      };
      if (typeof navigator.canShare === 'function' && navigator.canShare(payload)) {
        try {
          await navigator.share(payload);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      this.download(card.file);
      this.status.set('المشاركة غير متاحة في هذا المتصفح؛ تم تنزيل الملف.');
    } finally {
      this.busy.set(false);
    }
  }

  private clearPrepareTimer(): void {
    if (this.prepareTimer !== null) {
      clearTimeout(this.prepareTimer);
      this.prepareTimer = null;
    }
  }

  private buildCardKey(fields: CardFields, bgVisible: boolean): string {
    return JSON.stringify([
      fields.membershipNumber,
      fields.tierCode,
      fields.tierNameAr,
      fields.nameAr,
      fields.nameEn,
      fields.headline,
      bgVisible,
    ]);
  }

  private async prepareCard(seq: number, key: string, attempt = 0): Promise<void> {
    const isCurrent = () =>
      seq === this.prepareSeq && key === this.cardKey() && !this.busy() && !this.nameArTooLong();
    if (!isCurrent()) return;
    const card = await this.rasterize(isCurrent);
    if (!isCurrent()) return;
    if (card && card.key === key) {
      this.preparedCard.set(card);
    } else if (!card && attempt < MAX_PREPARE_RETRIES) {
      this.clearPrepareTimer();
      this.prepareTimer = setTimeout(() => {
        this.prepareTimer = null;
        void this.prepareCard(seq, key, attempt + 1);
      }, PREPARE_RETRY_DELAY_MS);
    }
  }

  private async resolveBackground(): Promise<HTMLImageElement | null> {
    if (this.bgState() === 'error') return null;
    if (this.bgState() === 'loaded' && this.loadedBgImg && this.loadedBgImg.naturalWidth > 0) {
      return this.loadedBgImg;
    }
    const img = await this.loadBackground();
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      this.loadedBgImg = img;
      this.bgState.set('loaded');
      return img;
    }
    return null;
  }

  private async rasterize(isCurrent?: () => boolean): Promise<RenderedCard | null> {
    const overlay = this.overlaySvg()?.nativeElement;
    if (!overlay) return null;
    const fields = this.currentFields();
    const membershipNumber = fields.membershipNumber;
    const svg = new XMLSerializer().serializeToString(overlay);
    try {
      if ('fonts' in document) {
        await document.fonts.ready;
        if (isCurrent && !isCurrent()) return null;
      }
      const bg = await this.resolveBackground();
      if (isCurrent && !isCurrent()) return null;
      const bgUsed = Boolean(bg && bg.naturalWidth > 0 && bg.naturalHeight > 0);
      const key = this.buildCardKey(fields, bgUsed);
      const canvas = document.createElement('canvas');
      canvas.width = CARD_W;
      canvas.height = CARD_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      if (bgUsed && bg) {
        const scale = Math.max(CARD_W / bg.naturalWidth, CARD_H / bg.naturalHeight);
        const sw = CARD_W / scale;
        const sh = CARD_H / scale;
        const sx = (bg.naturalWidth - sw) / 2;
        const sy = (bg.naturalHeight - sh) / 2;
        ctx.drawImage(bg, sx, sy, sw, sh, 0, 0, CARD_W, CARD_H);
      } else {
        const grad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
        grad.addColorStop(0, '#022c22');
        grad.addColorStop(0.55, '#064e3b');
        grad.addColorStop(1, '#78350f');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CARD_W, CARD_H);
      }
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const overlayImg = await this.loadImage(url);
        if (isCurrent && !isCurrent()) return null;
        ctx.drawImage(overlayImg, 0, 0, CARD_W, CARD_H);
      } finally {
        URL.revokeObjectURL(url);
      }
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!png || (isCurrent && !isCurrent())) return null;
      return {
        key,
        file: new File([png], EXPORT_NAME, { type: 'image/png' }),
        membershipNumber,
      };
    } catch {
      return null;
    }
  }

  private download(file: File): void {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = EXPORT_NAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private loadBackground(timeoutMs = BG_LOAD_TIMEOUT_MS): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const finish = (result: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        resolve(result);
      };
      const timer = setTimeout(() => finish(null), timeoutMs);
      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      img.src = BG_URL;
    });
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image load failed'));
      img.src = src;
    });
  }
}
