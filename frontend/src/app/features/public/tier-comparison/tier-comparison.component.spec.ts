import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Tier } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { TierComparisonComponent } from './tier-comparison.component';

const MOCK_TIERS: Tier[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    code: 'AFFILIATE',
    nameAr: 'منتسب',
    nameEn: 'Affiliate',
    annualFeeHalalas: 25000,
    durationMonths: 12,
    benefitsAr:
      'احصل على بطاقة عضوية المنتسب، شارك في أنشطة وفعاليات الجمعية، احصل على خصومات وعروض للأعضاء من شركاء CXA',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000007',
    code: 'PRACTITIONER',
    nameAr: 'ممارس',
    nameEn: 'Practitioner',
    annualFeeHalalas: 50000,
    durationMonths: 12,
    benefitsAr:
      'الحصول على بطاقة عضوية الممارس، المشاركة في أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض للأعضاء من شركاء الجمعية',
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
    durationMonths: 12,
    benefitsAr:
      'الحصول على بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، احصل على خصومات وعروض للأعضاء من شركاء الجمعية، احصل على ترحيب شخصي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'INDIVIDUAL',
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    code: 'STARTUP_ORG',
    nameAr: 'المنشآت الناشئة',
    nameEn: 'Startup Organization',
    annualFeeHalalas: 1500000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    code: 'GOLD_ORG',
    nameAr: 'المنشآت الذهبية',
    nameEn: 'Gold Organization',
    annualFeeHalalas: 5000000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، أولوية في رعاية الفعاليات',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
  {
    id: '00000000-0000-0000-0000-000000000006',
    code: 'DIAMOND_ORG',
    nameAr: 'المنشآت الماسية',
    nameEn: 'Diamond Organization',
    annualFeeHalalas: 10000000,
    durationMonths: 12,
    benefitsAr:
      'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، شراكة وأولوية استراتيجية في رعاية الفعاليات',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    audience: 'COMPANY',
  },
];

describe('TierComparisonComponent', () => {
  let fixture: ComponentFixture<TierComparisonComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [TierComparisonComponent],
      providers: [
        provideRouter([]),
        {
          provide: ApiService,
          useValue: {
            getPublicTiers: () => of(MOCK_TIERS),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TierComparisonComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    root = fixture.nativeElement as HTMLElement;
    const dialog = root.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
      dialog.dispatchEvent(new Event('close'));
    };
  });

  function clickButtonContaining(text: string, scope: ParentNode = root): HTMLButtonElement {
    const buttons = Array.from(scope.querySelectorAll('button'));
    const byAria = buttons.find((b) => b.getAttribute('aria-label') === text);
    const byText = buttons.find(
      (b) => b.getAttribute('aria-label') !== 'إغلاق' && b.textContent?.includes(text),
    );
    const btn = byAria ?? byText;
    if (!btn) {
      throw new Error(`Button containing "${text}" not found`);
    }
    btn.click();
    fixture.detectChanges();
    return btn;
  }

  it('removes "مقارنة", CES pulse, and LinkedIn Studio CTA from the landing page', () => {
    expect(root.textContent).not.toContain('مقارنة');
    expect(root.querySelector('athar-ces-pulse')).toBeNull();
    expect(root.querySelector('a[href*="/studio"]')).toBeNull();
  });

  it('states the active category right before the cards and switches category cleanly', () => {
    const tabpanel = root.querySelector('#cxa-plans-tabpanel') as HTMLElement;
    expect(tabpanel.textContent).toContain('عضويات الأفراد والممارسين');
    expect(tabpanel.textContent).not.toContain('3 فئات');

    clickButtonContaining('عضويات الجهات والشركات');
    expect(tabpanel.textContent).toContain('عضويات الجهات والشركات');
    expect(tabpanel.textContent).not.toContain('3 فئات');
  });

  it('maps PRACTITIONER, STARTUP_ORG, GOLD_ORG, and DIAMOND_ORG to distinct card classes', () => {
    const cardClassForTier = (tierCode: string): string => {
      const card = root.querySelector(`a.cxa-plan-col[href*="tier=${tierCode}"] .cxa-v-card`);
      if (!card) throw new Error(`Card for tier "${tierCode}" not found`);
      return card.className;
    };

    expect(cardClassForTier('PRACTITIONER')).toContain('cxa-v-card--practitioner');

    clickButtonContaining('عضويات الجهات والشركات');
    expect(cardClassForTier('STARTUP_ORG')).toContain('cxa-v-card--startup-org');
    expect(cardClassForTier('GOLD_ORG')).toContain('cxa-v-card--gold-org');
    expect(cardClassForTier('DIAMOND_ORG')).toContain('cxa-v-card--diamond-org');
  });

  it('filters aligned feature rows by audience and distinguishes Startup, Gold, and Diamond orgs', () => {
    // Individual rows should not include organization-only rows like درع العضوية
    let table = root.querySelector('[role="table"]') as HTMLElement;
    expect(table.textContent).toContain('بطاقة عضوية رقمية');
    expect(table.textContent).not.toContain('درع العضوية');

    // Switch to organizations
    clickButtonContaining('عضويات الجهات والشركات');
    table = root.querySelector('[role="table"]') as HTMLElement;
    const rows = Array.from(table.querySelectorAll('[role="row"]')).slice(1); // skip sr-only header row

    const findRowAvailability = (label: string): string[] => {
      const row = rows.find((r) => r.querySelector('[role="rowheader"]')?.textContent?.includes(label));
      if (!row) throw new Error(`Row "${label}" not found`);
      return Array.from(row.querySelectorAll('[role="cell"]')).map(
        (cell) => cell.querySelector('.sr-only')?.textContent?.trim() ?? '',
      );
    };

    // Startup: no products/sponsorship/strategic; Gold: products & sponsorship, no strategic; Diamond: all three
    expect(findRowAvailability('درع العضوية')).toEqual(['متاح', 'متاح', 'متاح']);
    expect(findRowAvailability('صفحة مخصصة لمنتجات الجهة')).toEqual(['غير متاح', 'متاح', 'متاح']);
    expect(findRowAvailability('أولوية في رعاية الفعاليات')).toEqual(['غير متاح', 'متاح', 'متاح']);
    expect(findRowAvailability('شراكة وأولوية استراتيجية في رعاية الفعاليات')).toEqual([
      'غير متاح',
      'غير متاح',
      'متاح',
    ]);
  });

  it('guides users through the conversational Qistas wizard (always/sometimes/no) for all 6 tiers', () => {
    const dialog = root.querySelector('dialog') as HTMLDialogElement;

    const runWizard = (audienceText: string, q2Text: string, q3Text: string): string => {
      clickButtonContaining(dialog.open ? 'تغيير الإجابات' : 'ابدأ مرشّح العضوية');
      expect(dialog.open).toBe(true);
      clickButtonContaining(audienceText, dialog);
      clickButtonContaining(q2Text, dialog);
      clickButtonContaining(q3Text, dialog);
      const recText = dialog.textContent ?? '';
      clickButtonContaining('إعادة الاختيار', dialog);
      expect(dialog.textContent).toContain('السؤال ١ من ٣');
      clickButtonContaining('إغلاق', dialog);
      return recText;
    };

    expect(runWizard('لنفسي', 'نادراً / غير مهتم حالياً', 'بداية بسيطة بأقل تكلفة')).toContain('منتسب');
    expect(runWizard('لنفسي', 'مهتم أحياناً', 'الفعاليات الحصرية دون ظهور إعلامي')).toContain('ممارس');
    expect(runWizard('لنفسي', 'مهتم جداً', 'الفعاليات الحصرية دون ظهور إعلامي')).toContain('ممارس');
    expect(runWizard('لنفسي', 'مهتم جداً', 'ترحيب رسمي وبروز مهني باسمي')).toContain('سفير');
    expect(runWizard('باسم جهة أو شركة', 'لا', 'لا')).toContain('المنشآت الناشئة');
    expect(runWizard('باسم جهة أو شركة', 'أحياناً', 'أحياناً')).toContain('المنشآت الذهبية');
    expect(runWizard('باسم جهة أو شركة', 'دائماً', 'دائماً')).toContain('المنشآت الماسية');

    // Verify Back navigation across steps 3 -> 2 -> 1
    clickButtonContaining('ابدأ مرشّح العضوية');
    clickButtonContaining('باسم جهة أو شركة', dialog);
    expect(dialog.textContent).toContain('السؤال ٢ من ٣');
    clickButtonContaining('أحياناً', dialog);
    expect(dialog.textContent).toContain('السؤال ٣ من ٣');
    clickButtonContaining('السابق', dialog);
    expect(dialog.textContent).toContain('السؤال ٢ من ٣');
    clickButtonContaining('السابق', dialog);
    expect(dialog.textContent).toContain('السؤال ١ من ٣');
  });

  it('keeps edits in draft state when dismissing after opening "تغيير الإجابات" and focuses step headings', () => {
    const dialog = root.querySelector('dialog') as HTMLDialogElement;

    // Complete wizard once to recommend PRACTITIONER
    clickButtonContaining('ابدأ مرشّح العضوية');
    clickButtonContaining('لنفسي', dialog);
    expect(document.activeElement?.getAttribute('data-wizard-step-heading')).not.toBeNull();
    clickButtonContaining('مهتم أحياناً', dialog);
    clickButtonContaining('الفعاليات الحصرية دون ظهور إعلامي', dialog);
    clickButtonContaining('إغلاق', dialog);
    expect(root.textContent).toContain('الفئة المقترحة: ممارس');

    // Reopen via "تغيير الإجابات", pick COMPANY, then dismiss without finishing
    clickButtonContaining('تغيير الإجابات');
    clickButtonContaining('باسم جهة أو شركة', dialog);
    clickButtonContaining('إغلاق', dialog);

    // Landing-page recommendation must remain unchanged
    expect(root.textContent).toContain('الفئة المقترحة: ممارس');
  });
});
