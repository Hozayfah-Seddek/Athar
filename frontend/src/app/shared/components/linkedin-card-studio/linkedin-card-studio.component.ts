import {
  afterRenderEffect,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../../core/services/toast.service';

const CARD_W = 1080;
const CARD_H = 1080;
const BG_URL = '/cxa/welcome-card-bg.png';
const BG_LOAD_TIMEOUT_MS = 5000;
const MAX_PREPARE_RETRIES = 2;
const PREPARE_RETRY_DELAY_MS = 250;
const EXPORT_NAME = 'athar-membership-card.png';
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const NAME_AR_FONT_SIZE = 44;
const NAME_AR_MIN_SINGLE_LINE_SIZE = 26;
const NAME_AR_WRAP_MAX_SIZE = 32;
const NAME_AR_WRAP_MIN_SIZE = 20;
const NAME_AR_TOO_LONG_ERROR =
  'الاسم بالعربية أطول من المساحة المتاحة في البطاقة؛ يرجى اختصاره قبل التصدير.';

type CardTier = 'AFFILIATE' | 'PRACTITIONER' | 'AMBASSADOR' | 'STARTUP_ORG' | 'GOLD_ORG' | 'DIAMOND_ORG' | 'SUPPORTER';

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
  honorific: string;
  nameAr: string;
  noPhoto: boolean;
  photoDataUrl: string | null;
  photoRevision: number;
}

interface FitOptions {
  baseSize: number;
  minSingleLineSize: number;
  wrapMaxSize: number;
  wrapMinSize: number;
  fontWeight: number;
}

export const HONORIFIC_OPTIONS: { value: string; label: string }[] = [
  { value: 'الاستاذ', label: 'الاستاذ /' },
  { value: 'الاستاذة', label: 'الاستاذة /' },
  { value: 'الدكتور', label: 'الدكتور /' },
  { value: 'الدكتورة', label: 'الدكتورة /' },
  { value: 'المهندس', label: 'المهندس /' },
  { value: 'المهندسة', label: 'المهندسة /' },
  { value: 'سعادة', label: 'سعادة /' },
  { value: 'شركة', label: 'شركة /' },
  { value: '', label: 'بدون لقب' },
];

const SLOT = {
  HEADLINE: { x: 540, y: 258, maxWidth: 880 },
  AVATAR: { cx: 540, cy: 533, r: 210, ringR: 213 },
  NAME_AR: { x: 540, y: 826, maxWidth: 840 },
} as const;

const THEMES: Record<CardTier, { welcomeAr: string; ringStroke: string }> = {
  AFFILIATE: { welcomeAr: 'عضوية المنتسب', ringStroke: '#4b5563' },
  PRACTITIONER: { welcomeAr: 'عضوية الممارس', ringStroke: '#1E7A4D' },
  AMBASSADOR: { welcomeAr: 'عضوية السفير', ringStroke: '#5250a3' },
  STARTUP_ORG: { welcomeAr: 'عضوية المنشآت الناشئة', ringStroke: '#047857' },
  GOLD_ORG: { welcomeAr: 'عضوية المنشآت الذهبية', ringStroke: '#b45309' },
  DIAMOND_ORG: { welcomeAr: 'عضوية المنشآت الماسية', ringStroke: '#3D3D96' },
  SUPPORTER: { welcomeAr: 'عضوية الداعم', ringStroke: '#5250a3' },
};

const FONT_SANS = "'Azer', 'IBM Plex Sans Arabic', 'Tajawal', 'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif";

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
    else if ("ilI1 .-,!'|/".includes(ch)) units += 0.34;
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

function defaultHonorificFor(tierCode: string, fullNameAr: string): string {
  if (tierCode === 'SUPPORTER' || tierCode === 'STARTUP_ORG' || tierCode === 'GOLD_ORG' || tierCode === 'DIAMOND_ORG') {
    return 'شركة';
  }
  const first = fullNameAr.trim().split(/\s+/)[0] ?? '';
  if (['سارة', 'نورة', 'هند', 'أمل', 'فاطمة', 'مها', 'ريم'].includes(first)) {
    return 'الاستاذة';
  }
  return 'الاستاذ';
}

@Component({
  selector: 'athar-linkedin-card-studio',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto max-w-6xl sm:px-2">
          <h1 class="text-3xl font-extrabold text-white sm:text-4xl">استوديو بطاقة الترحيب (لينكدإن)</h1>
          <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
            ارفع صورتك الشخصية، اختر اللقب المناسب، وعدّل تهجئة الاسم لتصدير بطاقة الترحيب الرسمية بمقاس 1080 × 1080.
          </p>
        </div>
      </div>

      <section class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        <div class="grid items-start gap-8 lg:grid-cols-12">
          <form
            (submit)="onSubmit($event)"
            class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5"
          >
            <fieldset class="space-y-4">
              <legend class="text-sm font-bold text-[#23224E]">بيانات بطاقة الترحيب</legend>

              <!-- 1. Honorific Title Selector ("الاستاذ /", "الدكتور /", etc.) -->
              <div>
                <label for="card-honorific" class="block text-sm font-semibold text-slate-800">اللقب</label>
                <div class="select-wrapper mt-1">
                  <select
                  id="card-honorific"
                  name="honorific"
                  [ngModel]="honorific()"
                  (ngModelChange)="honorific.set($event)"
                  class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  @for (opt of honorificOptions; track opt.value) {
                    <option [value]="opt.value">{{ opt.label }}</option>
                  }
                </select>
                  <svg class="select-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>

              <!-- 2. Editable Name Spelling -->
              <div>
                <label for="card-name-ar" class="block text-sm font-semibold text-slate-800">تهجئة الاسم على البطاقة</label>
                <input
                  id="card-name-ar"
                  name="fullNameAr"
                  type="text"
                  autocomplete="name"
                  enterkeyhint="done"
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

              <!-- 3. Personal Photo Upload -->
              <div class="space-y-2.5">
                <span class="block text-sm font-semibold text-slate-800">الصورة الشخصية</span>
                <label class="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700">
                  <input
                    id="card-no-photo"
                    name="noPhoto"
                    type="checkbox"
                    [ngModel]="noPhoto()"
                    (ngModelChange)="noPhoto.set($event)"
                    class="h-4 w-4 rounded border-slate-300 accent-[#3D3D96]"
                  />
                  <span>بدون صورة شخصية (نص فقط)</span>
                </label>

                @if (!noPhoto()) {
                <label
                  for="card-photo"
                  class="mt-1.5 flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#3D3D96]/40 bg-[#f8f9fa] px-4 py-3 text-sm transition hover:border-[#3D3D96] hover:bg-[#3D3D96]/5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#3D3D96]"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    @if (photoDataUrl()) {
                      <img
                        [src]="photoDataUrl()"
                        alt="معاينة الصورة الشخصية"
                        class="h-11 w-11 shrink-0 rounded-full border border-[#5250a3] bg-white object-cover"
                      />
                    } @else {
                      <span
                        class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3D3D96]/10 text-[#3D3D96]"
                        aria-hidden="true"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="17 8 12 3 7 8" />
                          <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                      </span>
                    }
                    <div class="min-w-0">
                      <p class="truncate font-semibold text-[#23224E]">
                        {{ photoFileName() ?? 'اختر صورة شخصية (PNG أو JPG)' }}
                      </p>
                      <p class="text-xs text-slate-500">تُقصّ تلقائياً داخل الإطار الدائري الرسمي</p>
                    </div>
                  </div>
                  <span class="shrink-0 rounded-lg bg-[#3D3D96] px-3 py-1.5 text-xs font-bold text-white">
                    {{ photoDataUrl() ? 'تغيير' : 'رفع صورة' }}
                  </span>
                  <input
                    #photoInput
                    id="card-photo"
                    name="photo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    class="sr-only"
                    (change)="onPhotoSelected($event)"
                  />
                </label>

                @if (photoDataUrl()) {
                  <button
                    id="clear-photo-btn"
                    type="button"
                    (click)="clearPhoto(photoInput)"
                    class="mt-2 text-xs font-semibold text-red-700 hover:underline"
                  >
                    إزالة الصورة المرفوعة
                  </button>
                }
                }
              </div>
            </fieldset>

            <div class="flex flex-col gap-2.5 pt-1">
              <button
                type="submit"
                [disabled]="busy() || photoSelectionPending()"
                class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                تحميل البطاقة (PNG)
              </button>
              @if (allowSaveForWelcome()) {
                <button
                  id="save-welcome-card-btn"
                  type="button"
                  (click)="confirmSaveCard()"
                  [disabled]="busy() || savingCard() || photoSelectionPending()"
                  class="w-full rounded-xl bg-[#3D3D96] px-5 py-3 text-base font-bold text-white hover:bg-[#32327D] disabled:opacity-60"
                >
                  {{ savingCard() ? 'جارٍ الحفظ…' : savedForWelcome() ? '✓ تم حفظ البطاقة للترحيب (تحديث)' : 'تأكيد وحفظ البطاقة للترحيب' }}
                </button>
              }
              <button
                id="share-card-btn"
                type="button"
                (click)="sharePng()"
                [disabled]="busy() || photoSelectionPending() || !shareReady()"
                class="w-full rounded-xl border border-emerald-700 px-5 py-3 text-base font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
              >
                مشاركة البطاقة
              </button>
            </div>
            <p role="status" aria-live="polite" aria-atomic="true" class="min-h-5 text-sm text-slate-600">
              {{ status() ?? '' }}
            </p>
            @if (mobileSaveUrl(); as previewUrl) {
              <div class="rounded-xl border border-[#3D3D96]/25 bg-[#f8f9fa] p-3 text-center text-xs text-slate-700">
                <p class="font-bold text-[#3D3D96]">حفظ سريع على الجوال: اضغط مطولاً على الصورة لحفظها في ألبوم الصور</p>
                <img [src]="previewUrl" alt="نسخة قابلة للحفظ من بطاقة العضوية" class="mx-auto mt-2 max-h-44 rounded-lg border border-slate-200" />
              </div>
            }
          </form>

          <!-- Official 1:1 Square CXA Social Welcome Card Preview (1080 x 1080) -->
          <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div class="mb-3 flex items-center justify-between gap-2">
              <p class="text-sm font-bold text-slate-800">المعاينة الحية (1080 × 1080)</p>
              <span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600" dir="ltr">
                {{ membershipNumber() }}
              </span>
            </div>

            <div
              class="relative mx-auto aspect-square w-full max-w-[34rem] overflow-hidden rounded-2xl border border-slate-200 bg-[radial-gradient(circle_at_50%_48%,#2b1236_0%,#12091e_55%,#050308_100%)] shadow-xl"
            >
              @if (bgState() !== 'error') {
                <img
                  [src]="bgUrl"
                  width="1080"
                  height="1080"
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
                  <clipPath [attr.id]="avatarClipId">
                    <circle
                      [attr.cx]="SLOT.AVATAR.cx"
                      [attr.cy]="SLOT.AVATAR.cy"
                      [attr.r]="SLOT.AVATAR.r"
                    />
                  </clipPath>
                  <clipPath [attr.id]="textClipId">
                    <rect
                      [attr.x]="SLOT.NAME_AR.x - SLOT.NAME_AR.maxWidth / 2"
                      y="0"
                      [attr.width]="SLOT.NAME_AR.maxWidth"
                      [attr.height]="cardH"
                    />
                  </clipPath>
                </defs>

                <!-- Fallback Header & Footer Branding when background image hasn't loaded -->
                @if (!bgVisible()) {
                  <text
                    x="540"
                    y="148"
                    direction="rtl"
                    text-anchor="middle"
                    fill="#ffffff"
                    font-size="26"
                    font-weight="700"
                    [attr.font-family]="fontSans"
                  >
                    جمعية تجربة العميل السعودية
                  </text>
                  <text
                    x="540"
                    y="996"
                    direction="ltr"
                    text-anchor="middle"
                    fill="#d1d5db"
                    font-size="22"
                    font-weight="500"
                    [attr.font-family]="fontSans"
                  >
                    cxa.sa · CXSaudi
                  </text>
                }

                <!-- Official CXA Welcome Headline: "نرحب بعضو الجمعية في عضوية السفير" -->
                <text
                  [attr.x]="SLOT.HEADLINE.x"
                  [attr.y]="noPhoto() ? 430 : SLOT.HEADLINE.y"
                  direction="rtl"
                  text-anchor="middle"
                  fill="#ffffff"
                  [attr.font-size]="noPhoto() ? 42 : 38"
                  [attr.font-family]="fontSans"
                >
                  <tspan font-weight="400" fill="#f3f4f6">نرحب بعضو الجمعية في </tspan>
                  <tspan font-weight="800" fill="#ffffff">{{ welcomeTierPhrase() }}</tspan>
                </text>

                @if (noPhoto()) {
                  <rect
                    [attr.x]="SLOT.HEADLINE.x - 80"
                    y="486"
                    width="160"
                    height="5"
                    rx="2.5"
                    [attr.fill]="theme().ringStroke"
                  />
                } @else {
                <!-- Central Portrait Circle + Uploaded Photo / Default Silhouette + Indigo Ring -->
                @if (photoDataUrl(); as photo) {
                  <circle
                    [attr.cx]="SLOT.AVATAR.cx"
                    [attr.cy]="SLOT.AVATAR.cy"
                    [attr.r]="SLOT.AVATAR.r"
                    fill="#ffffff"
                  />
                  <image
                    [attr.href]="photo"
                    [attr.x]="SLOT.AVATAR.cx - SLOT.AVATAR.r"
                    [attr.y]="SLOT.AVATAR.cy - SLOT.AVATAR.r"
                    [attr.width]="SLOT.AVATAR.r * 2"
                    [attr.height]="SLOT.AVATAR.r * 2"
                    preserveAspectRatio="xMidYMid slice"
                    [attr.clip-path]="'url(#' + avatarClipId + ')'"
                  />
                } @else {
                  <circle
                    [attr.cx]="SLOT.AVATAR.cx"
                    [attr.cy]="SLOT.AVATAR.cy"
                    [attr.r]="SLOT.AVATAR.r"
                    fill="#161438"
                  />
                  <g [attr.clip-path]="'url(#' + avatarClipId + ')'" fill="#ffffff" fill-opacity="0.22">
                    <circle [attr.cx]="SLOT.AVATAR.cx" [attr.cy]="SLOT.AVATAR.cy - 44" r="68" />
                    <ellipse [attr.cx]="SLOT.AVATAR.cx" [attr.cy]="SLOT.AVATAR.cy + 148" rx="138" ry="108" />
                  </g>
                }
                <circle
                  [attr.cx]="SLOT.AVATAR.cx"
                  [attr.cy]="SLOT.AVATAR.cy"
                  [attr.r]="SLOT.AVATAR.ringR"
                  fill="none"
                  [attr.stroke]="theme().ringStroke"
                  stroke-width="8"
                />
                }

                <!-- Honorific + Member Name: e.g. "الاستاذ / عيد الأغا" -->
                <text
                  [attr.x]="SLOT.NAME_AR.x"
                  [attr.y]="nameArY()"
                  direction="rtl"
                  text-anchor="middle"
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
                      <tspan [attr.x]="SLOT.NAME_AR.x" [attr.dy]="$first ? 0 : nameArLayout().fontSize + 12">{{ line }}</tspan>
                    }
                  }
                </text>
              </svg>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LinkedinCardStudioComponent {
  private static nextId = 0;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly overlaySvg = viewChild<ElementRef<SVGSVGElement>>('overlaySvg');
  private prepareSeq = 0;
  private prepareTimer: ReturnType<typeof setTimeout> | null = null;
  private loadedBgImg: HTMLImageElement | null = null;
  private readonly instanceId = ++LinkedinCardStudioComponent.nextId;

  protected readonly cardW = CARD_W;
  protected readonly cardH = CARD_H;
  protected readonly bgUrl = BG_URL;
  protected readonly SLOT = SLOT;
  protected readonly fontSans = FONT_SANS;
  protected readonly honorificOptions = HONORIFIC_OPTIONS;
  protected readonly nameArTooLongError = NAME_AR_TOO_LONG_ERROR;
  protected readonly textClipId = `athar-card-text-clip-${this.instanceId}`;
  protected readonly avatarClipId = `athar-card-avatar-clip-${this.instanceId}`;

  readonly membershipNumber = input('ATH-00001001');
  readonly tierCode = input<string>('AMBASSADOR');
  readonly tierNameAr = input<string | null | undefined>(undefined);
  readonly fullNameAr = input('عيد الأغا');
  readonly fullNameEn = input<string | null>(null);
  readonly headlineAr = input('');
  readonly allowSaveForWelcome = input(false);
  readonly savingCard = input(false);
  readonly savedForWelcome = input(false);
  readonly saveCard = output<File>();

  protected readonly nameAr = linkedSignal(() => this.fullNameAr());
  protected readonly honorific = linkedSignal(() =>
    defaultHonorificFor(this.tierCode(), this.fullNameAr()),
  );
  protected readonly noPhoto = signal(false);
  protected readonly photoDataUrl = signal<string | null>(null);
  protected readonly photoFileName = signal<string | null>(null);
  protected readonly photoSelectionPending = signal(false);
  protected readonly photoRevision = signal(0);
  private activePhotoReader: FileReader | null = null;

  protected readonly bgState = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly bgVisible = computed(() => this.bgState() === 'loaded');
  protected readonly busy = signal(false);
  protected readonly status = signal<string | null>(null);
  protected readonly mobileSaveUrl = signal<string | null>(null);
  protected readonly preparedCard = signal<RenderedCard | null>(null);

  protected readonly theme = computed(() => {
    const code = this.tierCode();
    return Object.hasOwn(THEMES, code) ? THEMES[code as CardTier] : THEMES.AMBASSADOR;
  });

  protected readonly welcomeTierPhrase = computed(() => {
    const custom = this.tierNameAr()?.trim();
    if (custom) {
      if (custom === 'سفير') return 'عضوية السفير';
      if (custom === 'منتسب') return 'عضوية المنتسب';
      if (custom === 'داعم') return 'عضوية الداعم';
      return custom;
    }
    return this.theme().welcomeAr;
  });

  protected readonly displayFullName = computed(() => {
    const n = this.nameAr().trim();
    if (!n) return '';
    const h = this.honorific().trim();
    return h ? `${h} / ${n}` : n;
  });

  protected readonly nameArLayout = computed(() => {
    const textOnly = this.noPhoto();
    return fitSlotText(this.displayFullName(), SLOT.NAME_AR.maxWidth, {
      baseSize: textOnly ? 56 : NAME_AR_FONT_SIZE,
      minSingleLineSize: textOnly ? 30 : NAME_AR_MIN_SINGLE_LINE_SIZE,
      wrapMaxSize: textOnly ? 42 : NAME_AR_WRAP_MAX_SIZE,
      wrapMinSize: NAME_AR_WRAP_MIN_SIZE,
      fontWeight: 800,
    });
  });

  protected readonly nameArTooLong = computed(() => !this.nameArLayout().fits);
  protected readonly nameArY = computed(() => {
    const baseY = this.noPhoto() ? 585 : SLOT.NAME_AR.y;
    return this.nameArLayout().lines.length > 1 ? baseY - 22 : baseY;
  });

  private readonly currentFields = computed<CardFields>(() => ({
    membershipNumber: this.membershipNumber(),
    tierCode: this.tierCode(),
    tierNameAr: this.tierNameAr() ?? '',
    honorific: this.honorific(),
    nameAr: this.nameAr(),
    noPhoto: this.noPhoto(),
    photoDataUrl: this.noPhoto() ? null : this.photoDataUrl(),
    photoRevision: this.photoRevision(),
  }));

  protected readonly cardKey = computed(() => this.buildCardKey(this.currentFields(), this.bgVisible()));
  protected readonly shareReady = computed(
    () => !this.nameArTooLong() && this.preparedCard()?.key === this.cardKey(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      const url = this.mobileSaveUrl();
      if (url) URL.revokeObjectURL(url);
    });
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

  protected onPhotoSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (!file) return;

    this.invalidateActivePhotoReader();
    if (!file.type.startsWith('image/')) {
      this.status.set('يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP).');
      this.toast.warning('صيغة غير صالحة', 'يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP).');
      this.photoSelectionPending.set(false);
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      this.status.set('حجم الصورة يتجاوز الحد المسموح (8 ميجابايت).');
      this.toast.warning('حجم الصورة كبير', 'حجم الصورة يتجاوز الحد المسموح (8 ميجابايت).');
      this.photoSelectionPending.set(false);
      if (inputEl) inputEl.value = '';
      return;
    }

    this.photoSelectionPending.set(true);
    this.status.set(null);
    const reader = new FileReader();
    this.activePhotoReader = reader;
    reader.onload = async () => {
      if (reader !== this.activePhotoReader || typeof reader.result !== 'string') return;
      try {
        await this.loadImage(reader.result);
        if (reader !== this.activePhotoReader) return;
        this.photoDataUrl.set(reader.result);
        this.photoFileName.set(file.name);
        this.photoRevision.update((revision) => revision + 1);
        this.status.set(null);
      } catch {
        if (reader !== this.activePhotoReader) return;
        this.status.set('تعذر قراءة الصورة. يرجى اختيار ملف PNG أو JPG صالحاً.');
        this.toast.error('تعذر قراءة الصورة', 'يرجى اختيار ملف PNG أو JPG صالحاً.');
      } finally {
        if (reader === this.activePhotoReader) {
          this.activePhotoReader = null;
          this.photoSelectionPending.set(false);
          this.cdr.markForCheck();
        }
      }
    };
    reader.onerror = () => {
      if (reader !== this.activePhotoReader) return;
      this.status.set('تعذر قراءة ملف الصورة.');
      this.toast.error('تعذر قراءة الصورة', 'تعذر قراءة ملف الصورة.');
      this.activePhotoReader = null;
      this.photoSelectionPending.set(false);
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  protected clearPhoto(inputEl?: HTMLInputElement): void {
    this.invalidateActivePhotoReader();
    this.photoDataUrl.set(null);
    this.photoFileName.set(null);
    this.photoSelectionPending.set(false);
    this.photoRevision.update((revision) => revision + 1);
    if (inputEl) {
      inputEl.value = '';
    }
  }

  private invalidateActivePhotoReader(): void {
    if (this.activePhotoReader) {
      this.activePhotoReader.onload = null;
      this.activePhotoReader.onerror = null;
      this.activePhotoReader.abort();
    }
    this.activePhotoReader = null;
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

  protected async confirmSaveCard(): Promise<void> {
    if (this.busy() || this.savingCard() || this.photoSelectionPending()) return;
    this.cdr.detectChanges();
    if (this.nameArTooLong()) {
      this.status.set(NAME_AR_TOO_LONG_ERROR);
      return;
    }
    this.busy.set(true);
    try {
      const expectedKey = this.cardKey();
      const existing = this.preparedCard();
      const card = existing && existing.key === expectedKey ? existing : await this.rasterize();
      if (!card) {
        this.status.set('تعذر تجهيز البطاقة للحفظ؛ يرجى المحاولة مرة أخرى.');
        this.toast.error('تعذر الحفظ', 'تعذر تجهيز البطاقة للحفظ؛ يرجى المحاولة مرة أخرى.');
        return;
      }
      if (card.key !== expectedKey || card.key !== this.cardKey()) {
        this.status.set('تغيّرت بيانات البطاقة أثناء التجهيز؛ يرجى الضغط على الحفظ مرة أخرى.');
        return;
      }
      this.preparedCard.set(card);
      this.saveCard.emit(card.file);
    } finally {
      this.busy.set(false);
    }
  }

  protected async exportPng(): Promise<void> {
    if (this.busy() || this.photoSelectionPending()) return;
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
        this.toast.error('تعذر التصدير', 'تعذر تصدير البطاقة؛ يرجى المحاولة مرة أخرى.');
        return;
      }
      if (card.key === this.cardKey()) {
        this.preparedCard.set(card);
      }
      const isTouchMobile =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent ?? ''));
      if (isTouchMobile) {
        const sharePayload: ShareData = {
          files: [card.file],
          title: 'بطاقة عضوية أثر',
          text: card.membershipNumber,
        };
        if (typeof navigator.canShare === 'function' && navigator.canShare(sharePayload)) {
          try {
            await navigator.share(sharePayload);
            this.status.set('تم فتح نافذة الحفظ والمشاركة للجوال.');
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') return;
          }
        }
        const prev = this.mobileSaveUrl();
        if (prev) URL.revokeObjectURL(prev);
        this.mobileSaveUrl.set(URL.createObjectURL(card.file));
      }
      this.download(card.file);
      this.status.set(`تم تنزيل البطاقة (${EXPORT_NAME}).`);
      this.toast.success('تم تنزيل البطاقة', `تم حفظ البطاقة (${EXPORT_NAME}).`);
    } finally {
      this.busy.set(false);
    }
  }

  protected async sharePng(): Promise<void> {
    if (this.busy() || this.photoSelectionPending()) return;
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
      this.toast.info('تم تنزيل البطاقة', 'المشاركة غير متاحة في هذا المتصفح؛ تم تنزيل الملف.');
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
      fields.honorific,
      fields.nameAr,
      fields.noPhoto,
      fields.photoRevision,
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
    try {
      if ('fonts' in document) {
        await document.fonts.ready;
        if (isCurrent && !isCurrent()) return null;
      }
      const bg = await this.resolveBackground();
      if (isCurrent && !isCurrent()) return null;
      const bgUsed = Boolean(bg && bg.naturalWidth > 0 && bg.naturalHeight > 0);
      this.cdr.detectChanges();
      const svg = new XMLSerializer().serializeToString(overlay);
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
        grad.addColorStop(0, '#050308');
        grad.addColorStop(0.5, '#241033');
        grad.addColorStop(1, '#050308');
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
