import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Tier } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';

const FALLBACK_TIERS: Tier[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 25000,
    benefitsAr:
      'بطاقة عضوية المنتسب، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    code: 'AMBASSADOR',
    nameAr: 'سفير',
    nameEn: 'Ambassador',
    annualFeeHalalas: 75000,
    benefitsAr:
      'بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض من شركاء الجمعية، ترحيب شخصي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    code: 'SUPPORTER',
    nameAr: 'داعم',
    nameEn: 'Supporter',
    annualFeeHalalas: 10000000,
    benefitsAr:
      'بطاقة عضوية الداعم، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية، الحق في حضور الجمعية العمومية والتصويت فيها',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
];

const feeFormat = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 });

/** Money arrives as integer halalas; divide only for display. */
function feeSar(halalas: number): string {
  return feeFormat.format(halalas / 100);
}

/** Benefits are free text from the tier editor: one per line, or separated by Arabic/Latin commas. */
function parseBenefits(text: string | null): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n|[،,؛;]/)
    .map((b) => b.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((b) => b.length > 0);
}

/** Rows of the comparison matrix; each is matched against the tier's own benefit text so staff edits show up here. */
const MATRIX_FEATURES: { label: string; pattern: RegExp }[] = [
  { label: 'بطاقة عضوية رقمية', pattern: /بطاقة/ },
  { label: 'المشاركة في أنشطة الجمعية وفعالياتها', pattern: /أنشطة|فعاليات/ },
  { label: 'فعاليات حصرية', pattern: /حصري/ },
  { label: 'خصومات وعروض من شركاء الجمعية', pattern: /خصوم|عروض/ },
  { label: 'ترحيب شخصي في قنوات الجمعية', pattern: /ترحيب/ },
  { label: 'حضور الجمعية العمومية', pattern: /الجمعية العمومية/ },
  { label: 'حق التصويت', pattern: /تصويت/ },
];

/** A benefit that states an exclusion ("لا تشمل العضوية خصومات") must not tick a feature. */
const NEGATION = /(?:^|\s)و?(?:لا|ليس|ليست|باستثناء|عدا|يستثنى)(?=\s|$)/;

function hasFeature(benefits: string[], pattern: RegExp): boolean {
  return benefits.some((b) => pattern.test(b) && !NEGATION.test(b));
}

interface TierView extends Tier {
  fee: string;
  benefits: string[];
  features: boolean[];
}

@Component({
  selector: 'athar-tier-comparison',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div class="mx-auto max-w-3xl text-center">
        <span class="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          جمعية تجربة العميل السعودية
        </span>
        <h1 class="mt-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
          فئات عضوية جمعية تجربة العميل
        </h1>
        <p class="mt-3 text-base text-slate-600">
          اختر الفئة المناسبة للأفراد أو الشركات، وأرسل طلب الانضمام لمراجعته وإصدار بطاقتك الرقمية.
        </p>
      </div>

      @for (group of tierGroups(); track group.key) {
        @if (group.items.length > 0) {
          <div class="mt-10">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h2 class="text-xl font-bold text-slate-900">{{ group.title }}</h2>
              <span class="text-xs font-medium text-slate-500">{{ group.subtitle }}</span>
            </div>
            <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              @for (tier of group.items; track tier.code) {
                <article
                  class="flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-sm transition hover:shadow-md"
                  [class.border-emerald-600]="tier.code === 'AMBASSADOR'"
                  [class.ring-2]="tier.code === 'AMBASSADOR'"
                  [class.ring-emerald-100]="tier.code === 'AMBASSADOR'"
                  [class.border-slate-200]="tier.code !== 'AMBASSADOR'"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="text-xl font-bold text-slate-900">{{ tier.nameAr }}</h3>
                      <span class="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700" dir="ltr">
                        {{ tier.nameEn }}
                      </span>
                    </div>

                    <p class="mt-4 flex flex-wrap items-baseline gap-1 text-3xl font-extrabold text-emerald-800">
                      @if (tier.annualFeeHalalas === 0) {
                        <span>مجاناً</span>
                      } @else {
                        <span>{{ tier.fee }}</span>
                        <span class="text-sm font-medium text-slate-500">ر.س / سنوياً</span>
                      }
                    </p>

                    @if (tier.benefits.length > 0) {
                      <ul class="mt-4 space-y-2 text-start text-sm leading-relaxed text-slate-700">
                        @for (benefit of tier.benefits; track $index) {
                          <li class="flex items-start gap-2">
                            <span class="mt-0.5 shrink-0 font-bold text-emerald-700" aria-hidden="true">✓</span>
                            <span>{{ benefit }}</span>
                          </li>
                        }
                      </ul>
                    } @else {
                      <p class="mt-4 text-sm leading-relaxed text-slate-600">مزايا العضوية الكاملة في جمعية تجربة العميل.</p>
                    }
                  </div>

                  <div class="mt-6 flex flex-col gap-2">
                    <a
                      [routerLink]="['/register']"
                      [queryParams]="{ tier: tier.code }"
                      class="inline-flex justify-center rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
                    >
                      انضم كـ {{ tier.nameAr }}
                    </a>
                  </div>
                </article>
              }
            </div>
          </div>
        }
      }

      @if (tierViews().length > 1) {
        <div class="mt-12 hidden md:block">
          <h2 class="text-xl font-bold text-slate-900">مقارنة المزايا بين الفئات</h2>
          <p class="mt-1 text-sm text-slate-600">حقوق التصويت، حضور الفعاليات، والخصومات لكل فئة.</p>
          <div class="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table class="w-full text-sm">
              <caption class="sr-only">مقارنة مزايا فئات العضوية</caption>
              <thead class="bg-slate-50">
                <tr>
                  <th scope="col" class="px-4 py-3 text-start font-semibold text-slate-600">الميزة</th>
                  @for (tier of tierViews(); track tier.code) {
                    <th scope="col" class="px-4 py-3 text-center font-bold text-slate-900">{{ tier.nameAr }}</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr>
                  <th scope="row" class="px-4 py-3 text-start font-medium text-slate-700">الرسوم السنوية</th>
                  @for (tier of tierViews(); track tier.code) {
                    <td class="px-4 py-3 text-center font-semibold text-emerald-800">
                      {{ tier.annualFeeHalalas === 0 ? 'مجاناً' : tier.fee + ' ر.س' }}
                    </td>
                  }
                </tr>
                <tr>
                  <th scope="row" class="px-4 py-3 text-start font-medium text-slate-700">الفئة المستهدفة</th>
                  @for (tier of tierViews(); track tier.code) {
                    <td class="px-4 py-3 text-center text-slate-700">{{ tier.audience === 'COMPANY' ? 'الشركات والجهات' : 'الأفراد' }}</td>
                  }
                </tr>
                @for (feature of features; track feature.label; let i = $index) {
                  <tr>
                    <th scope="row" class="px-4 py-3 text-start font-medium text-slate-700">{{ feature.label }}</th>
                    @for (tier of tierViews(); track tier.code) {
                      <td class="px-4 py-3 text-center">
                        @if (tier.features[i]) {
                          <span class="font-bold text-emerald-700" aria-hidden="true">✓</span>
                          <span class="sr-only">متاح</span>
                        } @else {
                          <span class="text-slate-300" aria-hidden="true">—</span>
                          <span class="sr-only">غير متاح</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <div class="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <h2 class="text-lg font-bold text-slate-900">جرّب بطاقة لينكدإن الرقمية</h2>
          <p class="text-sm text-slate-600">عاين تصميم بطاقة العضوية وصدّرها بصيغة PNG مباشرة.</p>
        </div>
        <a
          routerLink="/studio"
          class="rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50"
        >
          فتح استوديو البطاقة
        </a>
      </div>
    </section>
  `,
})
export class TierComparisonComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly features = MATRIX_FEATURES;
  protected readonly tiers = signal<Tier[]>(FALLBACK_TIERS);
  protected readonly tierViews = computed<TierView[]>(() =>
    this.tiers().map((t) => {
      const benefits = parseBenefits(t.benefitsAr);
      return {
        ...t,
        fee: feeSar(t.annualFeeHalalas),
        benefits,
        features: MATRIX_FEATURES.map((f) => hasFeature(benefits, f.pattern)),
      };
    }),
  );
  protected readonly tierGroups = computed(() => {
    const all = this.tierViews();
    return [
      {
        key: 'INDIVIDUAL',
        title: 'عضويات الأفراد',
        subtitle: 'للممارسين والمهتمين بتجربة العميل',
        items: all.filter((t) => t.audience !== 'COMPANY'),
      },
      {
        key: 'COMPANY',
        title: 'عضويات الشركات والجهات',
        subtitle: 'للمؤسسات الداعمة لتطوير تجربة العميل',
        items: all.filter((t) => t.audience === 'COMPANY'),
      },
    ];
  });

  async ngOnInit(): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.getPublicTiers());
      if (list.length > 0) {
        this.tiers.set(list);
      }
    } catch {
      // Keep fallback tiers visible when backend is offline during UI preview.
    }
  }
}
