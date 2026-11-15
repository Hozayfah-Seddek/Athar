import { Component, computed, ElementRef, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

type CardTier = 'AFFILIATE' | 'AMBASSADOR' | 'SUPPORTER';

interface CardTheme {
  labelAr: string;
  labelEn: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  badgeFill: string;
}

const THEMES: Record<CardTier, CardTheme> = {
  AFFILIATE: {
    labelAr: 'عضو منتسب',
    labelEn: 'AFFILIATE MEMBER',
    bgStart: '#0f172a',
    bgEnd: '#1e293b',
    accent: '#38bdf8',
    badgeFill: '#0284c7',
  },
  AMBASSADOR: {
    labelAr: 'سفير تجربة العميل',
    labelEn: 'CX AMBASSADOR',
    bgStart: '#064e3b',
    bgEnd: '#047857',
    accent: '#fbbf24',
    badgeFill: '#d97706',
  },
  SUPPORTER: {
    labelAr: 'داعم استراتيجي',
    labelEn: 'STRATEGIC SUPPORTER',
    bgStart: '#451a03',
    bgEnd: '#92400e',
    accent: '#fde68a',
    badgeFill: '#b45309',
  },
};

@Component({
  selector: 'athar-linkedin-card-studio',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div class="mb-8">
        <h1 class="text-3xl font-bold text-slate-900">استوديو بطاقة لينكدإن</h1>
        <p class="mt-2 text-slate-600">
          صمّم بطاقة عضويتك الرقمية في جمعية تجربة العميل السعودية وصدّرها مباشرة بصيغة PNG عالية الدقة.
        </p>
      </div>

      <div class="grid gap-8 lg:grid-cols-12">
        <form class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <fieldset class="space-y-2">
            <legend class="mb-2 text-sm font-semibold text-slate-800">اختر فئة البطاقة</legend>
            <div class="grid grid-cols-3 gap-2">
              <label
                class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition"
                [class.border-emerald-700]="tierCode() === 'AFFILIATE'"
                [class.bg-emerald-50]="tierCode() === 'AFFILIATE'"
              >
                <input
                  type="radio"
                  name="cardTier"
                  value="AFFILIATE"
                  [checked]="tierCode() === 'AFFILIATE'"
                  (change)="tierCode.set('AFFILIATE')"
                  class="accent-emerald-700"
                />
                <span>منتسب</span>
              </label>
              <label
                class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition"
                [class.border-emerald-700]="tierCode() === 'AMBASSADOR'"
                [class.bg-emerald-50]="tierCode() === 'AMBASSADOR'"
              >
                <input
                  type="radio"
                  name="cardTier"
                  value="AMBASSADOR"
                  [checked]="tierCode() === 'AMBASSADOR'"
                  (change)="tierCode.set('AMBASSADOR')"
                  class="accent-emerald-700"
                />
                <span>سفير</span>
              </label>
              <label
                class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition"
                [class.border-emerald-700]="tierCode() === 'SUPPORTER'"
                [class.bg-emerald-50]="tierCode() === 'SUPPORTER'"
              >
                <input
                  type="radio"
                  name="cardTier"
                  value="SUPPORTER"
                  [checked]="tierCode() === 'SUPPORTER'"
                  (change)="tierCode.set('SUPPORTER')"
                  class="accent-emerald-700"
                />
                <span>داعم</span>
              </label>
            </div>
          </fieldset>

          <div>
            <label for="card-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
            <input
              id="card-name-ar"
              name="fullNameAr"
              type="text"
              autocomplete="name"
              [ngModel]="fullNameAr()"
              (ngModelChange)="fullNameAr.set($event)"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label for="card-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
            <input
              id="card-name-en"
              name="fullNameEn"
              type="text"
              dir="ltr"
              [ngModel]="fullNameEn()"
              (ngModelChange)="fullNameEn.set($event)"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label for="card-headline" class="block text-sm font-semibold text-slate-800">المسمى المهني</label>
            <input
              id="card-headline"
              name="headlineAr"
              type="text"
              [ngModel]="headlineAr()"
              (ngModelChange)="headlineAr.set($event)"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label for="card-number" class="block text-sm font-semibold text-slate-800">رقم العضوية</label>
            <input
              id="card-number"
              name="membershipNumber"
              type="text"
              dir="ltr"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              [ngModel]="membershipNumber()"
              (ngModelChange)="membershipNumber.set($event)"
              class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900"
            />
          </div>

          <button
            type="button"
            (click)="exportPng()"
            class="w-full rounded-xl bg-emerald-700 px-5 py-3 text-base font-bold text-white transition hover:bg-emerald-800"
          >
            تحميل البطاقة (PNG)
          </button>
        </form>

        <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
          <p class="mb-3 text-sm font-semibold text-slate-700">المعاينة الفورية (1200 × 630)</p>
          <div class="overflow-hidden rounded-xl border border-slate-200">
            <svg
              #cardSvg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 1200 630"
              role="img"
              aria-label="معاينة بطاقة العضوية الرقمية للينكدإن"
              class="h-auto w-full"
            >
              <defs>
                <linearGradient id="atharCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" [attr.stop-color]="theme().bgStart" />
                  <stop offset="100%" [attr.stop-color]="theme().bgEnd" />
                </linearGradient>
              </defs>
              <rect width="1200" height="630" fill="url(#atharCardGrad)" />
              <circle cx="140" cy="110" r="220" [attr.fill]="theme().accent" fill-opacity="0.1" />
              <circle cx="1080" cy="540" r="260" [attr.fill]="theme().accent" fill-opacity="0.12" />
              <rect x="64" y="64" width="1072" height="502" rx="28" fill="none" [attr.stroke]="theme().accent" stroke-opacity="0.35" stroke-width="2" />

              <rect x="860" y="96" width="230" height="54" rx="27" [attr.fill]="theme().badgeFill" />
              <text x="975" y="131" text-anchor="middle" fill="#ffffff" font-size="24" font-weight="700" font-family="sans-serif">
                {{ theme().labelAr }}
              </text>

              <text x="110" y="130" fill="#ffffff" font-size="30" font-weight="700" font-family="sans-serif">
                ATHAR | أثر
              </text>
              <text x="110" y="165" [attr.fill]="theme().accent" font-size="18" font-weight="600" font-family="sans-serif">
                Saudi CX Association — جمعية تجربة العميل
              </text>

              <text x="1085" y="300" text-anchor="end" fill="#ffffff" font-size="56" font-weight="800" font-family="sans-serif">
                {{ fullNameAr() || 'الاسم الكامل' }}
              </text>
              <text x="1085" y="355" text-anchor="end" [attr.fill]="theme().accent" font-size="30" font-weight="600" font-family="sans-serif">
                {{ fullNameEn() || 'Full Name' }}
              </text>
              <text x="1085" y="415" text-anchor="end" fill="#e2e8f0" font-size="28" font-family="sans-serif">
                {{ headlineAr() || 'ممارس تجربة العميل' }}
              </text>

              <text x="110" y="515" fill="#cbd5e1" font-size="20" font-family="monospace">
                ID: {{ membershipNumber() || 'ATH-00001001' }}
              </text>
              <text x="1085" y="515" text-anchor="end" [attr.fill]="theme().accent" font-size="20" font-weight="700" font-family="sans-serif">
                {{ theme().labelEn }}
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LinkedinCardStudioComponent {
  private readonly cardSvg = viewChild<ElementRef<SVGSVGElement>>('cardSvg');

  protected readonly tierCode = signal<CardTier>('AMBASSADOR');
  protected readonly fullNameAr = signal('سارة محمد العتيبي');
  protected readonly fullNameEn = signal('Sara Al-Otaibi');
  protected readonly headlineAr = signal('قائدة تجربة العميل والتحول الرقمي');
  protected readonly membershipNumber = signal('ATH-00001001');

  protected readonly theme = computed(() => THEMES[this.tierCode()]);

  protected exportPng(): void {
    const svgEl = this.cardSvg()?.nativeElement;
    if (!svgEl) {
      return;
    }

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 1200, 630);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `athar-${(this.membershipNumber() || 'card').toLowerCase()}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }
}
