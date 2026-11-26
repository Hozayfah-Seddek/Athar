import { hasFeature, parseBenefits } from './tier-benefits';

const has = (text: string, pattern: RegExp) => hasFeature(parseBenefits(text), pattern);

const SUPPORTER =
  'بطاقة عضوية الداعم، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية، ترحيب رسمي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية، الحق في حضور الجمعية العمومية والتصويت فيها';

describe('tier benefits', () => {
  it('splits benefits on commas and new lines and strips bullets', () => {
    expect(parseBenefits('- بطاقة\n• خصومات، ترحيب')).toEqual(['بطاقة', 'خصومات', 'ترحيب']);
  });

  it('keeps affirmative supporter benefits', () => {
    expect(has(SUPPORTER, /تصويت/)).toBe(true);
    expect(has(SUPPORTER, /الجمعية العمومية/)).toBe(true);
    expect(has(SUPPORTER, /خصوم|عروض/)).toBe(true);
    expect(has(SUPPORTER, /ترحيب/)).toBe(true);
    expect(has('حق التصويت', /تصويت/)).toBe(true);
  });

  it('does not infer voting from attendance', () => {
    expect(has('حضور الجمعية العمومية', /تصويت/)).toBe(false);
  });

  it('treats explicit exclusions as unavailable', () => {
    expect(has('لا تشمل العضوية خصومات أو عروض', /خصوم|عروض/)).toBe(false);
    expect(has('التصويت غير متاح', /تصويت/)).toBe(false);
  });

  it('keeps the exclusion for coordinated "أو" items', () => {
    expect(has('لا تشمل العضوية خصومات، أو عروضًا من الشركاء', /خصوم|عروض/)).toBe(false);
    expect(has('بطاقة عضوية، لا تشمل خصومات، أو عروضًا من الشركاء', /بطاقة/)).toBe(true);
  });

  it('applies an exclusion only to its own clause', () => {
    const text = 'بطاقة عضوية رقمية ولا تشمل العضوية خصومات';
    expect(has(text, /بطاقة/)).toBe(true);
    expect(has(text, /خصوم|عروض/)).toBe(false);
  });

  it('does not treat unrelated "غير" as an exclusion', () => {
    expect(has('خصومات غير محدودة', /خصوم/)).toBe(true);
  });
});
