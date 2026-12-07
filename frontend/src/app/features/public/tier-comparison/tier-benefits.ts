/** Benefits are free text from the tier editor: one per line, or separated by Arabic/Latin commas. */
export function parseBenefits(text: string | null): string[] {
  if (!text) return [];
  const items = text
    .split(/\r?\n|[،,؛;]/)
    .map((b) => b.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((b) => b.length > 0);
  // "لا تشمل خصومات، أو عروضًا": an item opening with "أو" continues the previous one and keeps its exclusion.
  const merged: string[] = [];
  for (const item of items) {
    if (merged.length > 0 && /^(?:أو|او)\s/.test(item)) {
      merged[merged.length - 1] += `، ${item}`;
    } else {
      merged.push(item);
    }
  }
  return merged;
}

/** Rows of the aligned feature matrix; each is matched against the tier's own benefit text so staff edits show up here. */
export const MATRIX_FEATURES: { label: string; pattern: RegExp }[] = [
  { label: 'بطاقة عضوية رقمية', pattern: /بطاقة/ },
  { label: 'المشاركة في أنشطة الجمعية وفعالياتها', pattern: /أنشطة/ },
  { label: 'خصومات وعروض من شركاء الجمعية', pattern: /خصوم|عروض/ },
  { label: 'فعاليات حصرية', pattern: /حصري/ },
  { label: 'ترحيب في قنوات التواصل الاجتماعي وبوابة الجمعية', pattern: /ترحيب/ },
  { label: 'الإدراج في دليل المنشآت وصفحة تعريفية للجهة', pattern: /دليل المنشآت|تعريفية/ },
  { label: 'درع العضوية', pattern: /درع/ },
  { label: 'صفحة مخصصة لمنتجات الجهة', pattern: /منتجات/ },
  { label: 'أولوية في رعاية الفعاليات', pattern: /رعاية/ },
  { label: 'شراكة وأولوية استراتيجية في رعاية الفعاليات', pattern: /شراكة|استراتيجية/ },
];

/** Particles that open an exclusion clause ("ولا تشمل العضوية خصومات"). */
const NEGATION_LEAD = '(?:^|\\s)و?(?:لا|ليس|ليست|بدون|باستثناء|عدا|يستثنى)(?=\\s|$)';
/** An exclusion clause starts at a negation particle, so "بطاقة رقمية ولا تشمل خصومات" splits before "ولا". */
const CLAUSE_SPLIT = new RegExp(`(?=${NEGATION_LEAD})`);
const NEGATED = new RegExp(
  `${NEGATION_LEAD}|غير\\s+(?:متاح|متاحة|متوفر|متوفرة|مشمول|مشمولة|متضمن|متضمنة)`,
);

/** True when some clause names the feature without excluding it. */
export function hasFeature(benefits: string[], pattern: RegExp): boolean {
  return benefits
    .flatMap((b) => b.split(CLAUSE_SPLIT))
    .some((clause) => pattern.test(clause) && !NEGATED.test(clause));
}
