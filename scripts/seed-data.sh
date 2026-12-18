#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# An explicit PGHOST/PGPORT (e.g. Replit, another demo DB) wins over a running Compose db.
EXPLICIT_CONN="${PGHOST:+1}${PGPORT:+1}"
PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5433}"
PGUSER="${PGUSER:-athar}"
PGDATABASE="${PGDATABASE:-athar}"

# ON_ERROR_STOP + single transaction: any failed statement aborts the whole seed (nothing half-applied)
# and returns non-zero, so set -e stops before the completion message.
PSQL_OPTS=(-v ON_ERROR_STOP=1 --single-transaction)

compose_db_running() {
  command -v docker >/dev/null 2>&1 &&
    docker compose -f "$ROOT_DIR/docker-compose.yml" ps --status running db 2>/dev/null | grep -q db
}

run_psql() {
  if [[ -z "$EXPLICIT_CONN" ]] && compose_db_running; then
    docker compose -f "$ROOT_DIR/docker-compose.yml" exec -T db psql "${PSQL_OPTS[@]}" -U "$PGUSER" -d "$PGDATABASE"
  elif command -v psql >/dev/null 2>&1; then
    psql "${PSQL_OPTS[@]}" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE"
  else
    echo "Neither running Docker 'db' container nor local 'psql' was found." >&2
    exit 1
  fi
}

echo "[seed] Inserting demo organizations, members, directory profiles, badges, activities, CES pulses, and tickets into $PGDATABASE..."

run_psql <<'SQL'
-- All data below is synthetic demo data (fictional names, test IDs, test phones). Never use real PII.
-- Demo passwords use {noop}, accepted by DelegatingPasswordEncoder (dev/demo only).

-- 1. Organizations for company (STARTUP_ORG / GOLD_ORG / DIAMOND_ORG) accounts
INSERT INTO organization (company_name, unified_number, representative_name, representative_mobile, description_ar, website_url, products_summary_ar, show_in_directory)
VALUES
    ('شركة الأفق للحلول', '7001112223', 'ماجد الزهراني', '+966555678901',
     'شركة تقنية ناشئة متخصصة في حلول خدمة العملاء الرقمية والمساعدات الذكية.',
     'https://alofoq.sa', 'منصة تذاكر الدعم السحابية، روبوت المحادثة العربي', TRUE),
    ('شركة الريادة لتجربة العميل', '7001234567', 'هند العنزي', '+966559876543',
     'شركة استشارية رائدة في تصميم رحلات المستفيدين وقياس مؤشرات الجهد والرضا في القطاعين العام والخاص.',
     'https://riyadah-cx.sa', 'لوحة قياس CES/NPS، استشارات حوكمة تجربة العميل، مختبر اختبار قابلية الاستخدام', TRUE),
    ('مجموعة الخليج للخدمات', '7002223334', 'سعود الشمري', '+966553334455',
     'مجموعة وطنية لتشغيل مراكز التواصل وتجربة المستفيدين على مستوى المملكة.',
     'https://gulfservices.sa', 'تشغيل مراكز تجربة العملاء الموحدة، برامج الجودة والتأهيل', TRUE),
    ('شركة مسار التحول الرقمي', '7003334445', 'خالد الدوسري', '+966554445566',
     'شركة متخصصة في أتمتة رحلات المستفيدين وربط قنوات الخدمة.',
     'https://masar-dx.sa', 'محرك رحلات المستفيدين الرقمي', TRUE)
ON CONFLICT (unified_number) DO UPDATE
SET
    description_ar      = COALESCE(organization.description_ar, EXCLUDED.description_ar),
    website_url         = COALESCE(organization.website_url, EXCLUDED.website_url),
    products_summary_ar = COALESCE(organization.products_summary_ar, EXCLUDED.products_summary_ar),
    show_in_directory   = TRUE;

-- 2. Demo members: staff, individuals, companies, and applicants across all lifecycle statuses
INSERT INTO member (
    membership_number, first_name_ar, last_name_ar, full_name_ar,
    first_name_en, last_name_en, full_name_en,
    national_id, birth_date, gender, email, phone, is_mobile_verified, password_hash,
    role, tier_id, status, account_type, organization_id,
    agreed_privacy, agreed_terms, newsletter_opt_in,
    payment_reference, qr_token, points, joined_at, expires_at,
    linkedin_url, welcome_post_status, welcome_post_scheduled_for
)
SELECT
    v.membership_number, v.first_ar, v.last_ar, v.full_ar,
    v.first_en, v.last_en, v.full_en,
    v.national_id, v.birth_date::date, v.gender, v.email, v.phone, v.mobile_verified, '{noop}Athar2026!',
    v.role, t.id, v.status, v.account_type, o.id,
    TRUE, TRUE, v.newsletter,
    v.pay_ref, v.qr_token, v.points,
    now() - make_interval(days => v.joined_days_ago),
    now() + make_interval(days => v.expires_in_days),
    v.linkedin_url, v.welcome_status,
    CASE WHEN v.welcome_days IS NULL THEN NULL ELSE CURRENT_DATE + v.welcome_days END
FROM (VALUES
    -- membership_number, first_ar, last_ar, full_ar, first_en, last_en, full_en, national_id, birth_date, gender, email, phone, mobile_verified, role, tier_code, status, account_type, unified_number, newsletter, pay_ref, qr_token, points, joined_days_ago, expires_in_days, linkedin_url, welcome_status, welcome_days
    ('ATH-00000001', 'مشرف', 'عمليات أثر', 'مشرف عمليات أثر', 'Athar', 'Operations Staff', 'Athar Operations Staff', '1012345672', '1988-05-14', 'MALE', 'staff@athar.cx.sa', '+966500000001', TRUE, 'STAFF', 'AFFILIATE', 'ACTIVE', 'INDIVIDUAL', NULL, FALSE, 'seed-pay-staff-001', 'qr-seed-staff-001', 0, 90, 275, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001001', 'سارة', 'العتيبي', 'سارة محمد العتيبي', 'Sara', 'Al-Otaibi', 'Sara Al-Otaibi', '1023456781', '1994-09-21', 'FEMALE', 'member@athar.cx.sa', '+966551234567', TRUE, 'MEMBER', 'AMBASSADOR', 'ACTIVE', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-member-001', 'qr-seed-member-001', 145, 30, 335, 'https://www.linkedin.com/in/sara-alotaibi-cx', 'PUBLISHED', -15),
    ('ATH-00001002', 'نورة', 'الشهري', 'نورة سعد الشهري', 'Noura', 'Al-Shehri', 'Noura Al-Shehri', '1034567899', '1991-03-12', 'FEMALE', 'noura@athar.cx.sa', '+966552345678', TRUE, 'MEMBER', 'AMBASSADOR', 'ACTIVE', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-member-002', 'qr-seed-member-002', 210, 60, 305, 'https://www.linkedin.com/in/noura-alshehri-cx', 'SCHEDULED', 4),
    ('ATH-00001003', 'فهد', 'الدوسري', 'فهد ناصر الدوسري', 'Fahad', 'Al-Dosari', 'Fahad Al-Dosari', '1045678909', '1990-11-02', 'MALE', 'fahad@athar.cx.sa', '+966553456789', TRUE, 'MEMBER', 'AMBASSADOR', 'PENDING_PAYMENT', 'INDIVIDUAL', NULL, FALSE, 'seed-pay-member-003', 'qr-seed-member-003', 0, NULL, NULL, 'https://www.linkedin.com/in/fahad-aldosari-cx', 'SCHEDULED', 7),
    ('ATH-00001004', 'ريم', 'الحربي', 'ريم خالد الحربي', 'Reem', 'Al-Harbi', 'Reem Al-Harbi', '1056789017', '1996-01-25', 'FEMALE', 'reem@athar.cx.sa', '+966554567890', TRUE, 'MEMBER', 'AMBASSADOR', 'ACTIVE', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-member-004', 'qr-seed-member-004', 320, 120, 245, 'https://www.linkedin.com/in/reem-alharbi-cx', 'PUBLISHED', -30),
    ('ATH-00001005', 'ماجد', 'الزهراني', 'ماجد يوسف الزهراني', 'Majed', 'Al-Zahrani', 'Majed Al-Zahrani', '1067890127', '1987-06-17', 'MALE', 'majed@athar.cx.sa', '+966555678901', TRUE, 'MEMBER', 'STARTUP_ORG', 'ACTIVE', 'COMPANY', '7001112223', FALSE, 'seed-pay-member-005', 'qr-seed-member-005', 40, 45, 320, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001006', 'لمى', 'السبيعي', 'لمى عبدالعزيز السبيعي', 'Lama', 'Al-Subaie', 'Lama Al-Subaie', '1078901236', '1992-08-30', 'FEMALE', 'lama@athar.cx.sa', '+966556789012', TRUE, 'MEMBER', 'AMBASSADOR', 'ACTIVE', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-member-006', 'qr-seed-member-006', 275, 150, 215, 'https://www.linkedin.com/in/lama-alsubaie-cx', 'PUBLISHED', -20),
    ('ATH-00001007', 'عبدالله', 'القحطاني', 'عبدالله فيصل القحطاني', 'Abdullah', 'Al-Qahtani', 'Abdullah Al-Qahtani', '1089012346', '1989-04-09', 'MALE', 'abdullah@athar.cx.sa', '+966557890123', TRUE, 'MEMBER', 'AMBASSADOR', 'GRACE_PERIOD', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-member-007', 'qr-seed-member-007', 120, 370, -5, 'https://www.linkedin.com/in/abdullah-alqahtani-cx', 'PUBLISHED', -350),
    ('ATH-00001008', 'حصة', 'المطيري', 'حصة عبدالرحمن المطيري', 'Hessa', 'Al-Mutairi', 'Hessa Al-Mutairi', '1090123454', '1995-12-03', 'FEMALE', 'hessa@athar.cx.sa', '+966558901234', TRUE, 'MEMBER', 'AFFILIATE', 'EXPIRED', 'INDIVIDUAL', NULL, FALSE, 'seed-pay-member-008', 'qr-seed-member-008', 60, 420, -55, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001009', 'تركي', 'الغامدي', 'تركي بدر الغامدي', 'Turki', 'Al-Ghamdi', 'Turki Al-Ghamdi', '1101234563', '1993-02-19', 'MALE', 'turki@athar.cx.sa', '+966559012345', TRUE, 'MEMBER', 'AFFILIATE', 'ACTIVE', 'INDIVIDUAL', NULL, FALSE, 'seed-pay-member-009', 'qr-seed-member-009', 25, 200, 165, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001010', 'هند', 'العنزي', 'هند صالح العنزي', 'Hind', 'Al-Anazi', 'Hind Al-Anazi', '1112345671', '1985-10-08', 'FEMALE', 'company.demo@athar.cx.sa', '+966552223344', TRUE, 'MEMBER', 'GOLD_ORG', 'ACTIVE', 'COMPANY', '7001234567', TRUE, 'seed-pay-corp-010', 'qr-seed-corp-010', 90, 20, 345, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001011', 'سعود', 'الشمري', 'سعود محمد الشمري', 'Saud', 'Al-Shammari', 'Saud Al-Shammari', '1123456780', '1984-07-22', 'MALE', 'company.pending@athar.cx.sa', '+966553334455', TRUE, 'MEMBER', 'DIAMOND_ORG', 'PENDING_PAYMENT', 'COMPANY', '7002223334', FALSE, 'seed-pay-corp-011', 'qr-seed-corp-011', 0, NULL, NULL, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001012', 'خالد', 'الدوسري', 'خالد عمر الدوسري', 'Khaled', 'Al-Dosari', 'Khaled Al-Dosari', '1134567898', '1993-07-08', 'MALE', 'applicant.review@athar.cx.sa', '+966554445566', FALSE, 'MEMBER', 'STARTUP_ORG', 'PENDING_REVIEW', 'COMPANY', '7003334445', FALSE, 'seed-pay-rev-012', 'qr-seed-rev-012', 0, NULL, NULL, NULL, 'NOT_APPLICABLE', NULL),
    ('ATH-00001013', 'مها', 'البقمي', 'مها أحمد البقمي', 'Maha', 'Al-Buqami', 'Maha Al-Buqami', '1145678908', '1998-05-11', 'FEMALE', 'applicant.review2@athar.cx.sa', '+966555556677', FALSE, 'MEMBER', 'AFFILIATE', 'ACTIVE', 'INDIVIDUAL', NULL, TRUE, 'seed-pay-rev-013', 'qr-seed-rev-013', 10, 5, 360, NULL, 'NOT_APPLICABLE', NULL)
) AS v(
    membership_number, first_ar, last_ar, full_ar, first_en, last_en, full_en,
    national_id, birth_date, gender, email, phone, mobile_verified,
    role, tier_code, status, account_type, unified_number, newsletter,
    pay_ref, qr_token, points, joined_days_ago, expires_in_days,
    linkedin_url, welcome_status, welcome_days
)
JOIN membership_tier t ON t.code = v.tier_code
LEFT JOIN organization o ON o.unified_number = v.unified_number
ON CONFLICT (email) DO NOTHING;

-- 2b. Seed one pending corporate bank transfer for staff reconciliation demo
INSERT INTO payment (member_id, purpose, payment_method, amount_halalas, currency, reference, status, bank_transfer_reference, bank_transfer_note)
SELECT m.id, 'JOIN', 'BANK_TRANSFER', t.annual_fee_halalas, 'SAR', 'seed-bank-001', 'INITIATED', 'SA-TRF-2026-8841', 'تحويل بنكي عبر مصرف الراجحي لعضوية المنشآت الماسية'
FROM member m
JOIN membership_tier t ON t.id = m.tier_id
WHERE m.email = 'company.pending@athar.cx.sa'
ON CONFLICT (reference) DO NOTHING;

-- 3. Badges
INSERT INTO member_badge (member_id, badge)
SELECT m.id, b.badge
FROM member m
JOIN (VALUES
    ('member@athar.cx.sa', 'WELCOME'),
    ('member@athar.cx.sa', 'VOLUNTEER'),
    ('member@athar.cx.sa', 'VOICE_OF_CUSTOMER'),
    ('noura@athar.cx.sa', 'WELCOME'),
    ('noura@athar.cx.sa', 'VOICE_OF_CUSTOMER'),
    ('reem@athar.cx.sa', 'WELCOME'),
    ('reem@athar.cx.sa', 'VOLUNTEER'),
    ('majed@athar.cx.sa', 'WELCOME'),
    ('lama@athar.cx.sa', 'WELCOME'),
    ('lama@athar.cx.sa', 'VOLUNTEER'),
    ('lama@athar.cx.sa', 'VOICE_OF_CUSTOMER'),
    ('abdullah@athar.cx.sa', 'WELCOME'),
    ('abdullah@athar.cx.sa', 'VOLUNTEER'),
    ('hessa@athar.cx.sa', 'WELCOME'),
    ('turki@athar.cx.sa', 'WELCOME'),
    ('company.demo@athar.cx.sa', 'WELCOME'),
    ('company.demo@athar.cx.sa', 'VOICE_OF_CUSTOMER')
) AS b(email, badge) ON b.email = m.email
ON CONFLICT DO NOTHING;

-- 4. Public member directory profiles (opted in, active members only)
INSERT INTO member_profile (member_id, bio_ar, specialties, show_in_directory, is_speaker_available)
SELECT m.id, v.bio_ar, v.specialties, TRUE, v.speaker
FROM (VALUES
    ('member@athar.cx.sa',
     'مستشارة تجربة العميل والتحول الرقمي، مهتمة ببناء رحلات المستفيدين وقياس الأثر.',
     ARRAY['تصميم رحلة العميل', 'قياس رضا العملاء', 'حوكمة الخدمة']::text[], TRUE),
    ('noura@athar.cx.sa',
     'متخصصة في قياس سهولة التعامل (CES) وتحليل ملاحظات العملاء لتحسين الخدمات الحكومية.',
     ARRAY['مؤشر جهد العميل', 'صوت العميل', 'تحليل البيانات']::text[], TRUE),
    ('reem@athar.cx.sa',
     'متطوعة نشطة في فعاليات الجمعية، وتعمل على تصميم تجارب الخدمة في القطاع الصحي.',
     ARRAY['تصميم الخدمة', 'إدارة الفعاليات']::text[], FALSE),
    ('lama@athar.cx.sa',
     'مدربة وميسّرة ورش في تجربة الموظف والعميل، ولديها خبرة في بناء ثقافة التميز في الخدمة.',
     ARRAY['تجربة الموظف', 'التدريب والتيسير', 'ثقافة الخدمة']::text[], TRUE)
) AS v(email, bio_ar, specialties, speaker)
JOIN member m ON m.email = v.email
ON CONFLICT (member_id) DO NOTHING;

-- 5. Sample activities (idempotent check by title_ar)
INSERT INTO activity (title_ar, type, starts_at, points)
SELECT v.title_ar, v.type, v.starts_at, v.points
FROM (VALUES
    ('ملتقى تجربة العميل السنوي بالرياض', 'EVENT', now() + interval '7 days', 50),
    ('ورشة تصميم رحلة المستفيد', 'WORKSHOP', now() + interval '14 days', 30),
    ('مبادرة التطوع لاستطلاع رضا الزوار', 'VOLUNTEER', now() + interval '21 days', 75),
    ('لقاء تجربة العميل الإقليمي في الدمام', 'EVENT', now() + interval '10 days', 40),
    ('ورشة قياس سهولة التعامل CES', 'WORKSHOP', now() + interval '28 days', 30),
    ('جلسة حوارية: الذكاء الاصطناعي في خدمة العملاء', 'EVENT', now() + interval '35 days', 50),
    ('مبادرة التطوع لدعم الفعاليات الإقليمية', 'VOLUNTEER', now() + interval '42 days', 75)
) AS v(title_ar, type, starts_at, points)
WHERE NOT EXISTS (SELECT 1 FROM activity a WHERE a.title_ar = v.title_ar);

-- 6b. Sample activity attendance records (idempotent by activity_id + member_id)
INSERT INTO activity_attendance (activity_id, member_id, certificate_code, attended_at)
SELECT
    a.id,
    m.id,
    'CERT-SEED-' || upper(substr(md5(a.title_ar || ':' || m.email), 1, 10)),
    now() - interval '2 days'
FROM (VALUES
    ('ملتقى تجربة العميل السنوي بالرياض', 'member@athar.cx.sa'),
    ('ملتقى تجربة العميل السنوي بالرياض', 'noura@athar.cx.sa'),
    ('ملتقى تجربة العميل السنوي بالرياض', 'lama@athar.cx.sa'),
    ('ورشة تصميم رحلة المستفيد', 'member@athar.cx.sa'),
    ('ورشة تصميم رحلة المستفيد', 'reem@athar.cx.sa'),
    ('مبادرة التطوع لاستطلاع رضا الزوار', 'reem@athar.cx.sa'),
    ('مبادرة التطوع لاستطلاع رضا الزوار', 'lama@athar.cx.sa'),
    ('مبادرة التطوع لاستطلاع رضا الزوار', 'abdullah@athar.cx.sa')
) AS v(activity_title, member_email)
JOIN activity a ON a.title_ar = v.activity_title
JOIN member m ON m.email = v.member_email
ON CONFLICT (activity_id, member_id) DO NOTHING;

-- 7. Sample CES evaluations (idempotent check by comment)
INSERT INTO ces_evaluation (member_id, touchpoint, score, comment)
SELECT m.id, v.touchpoint, v.score, v.comment
FROM (VALUES
    ('member@athar.cx.sa', 'ONBOARDING', 7, 'عملية التسجيل واضحة وسريعة.'),
    ('noura@athar.cx.sa', 'ONBOARDING', 6, 'التسجيل سهل لكن تمنيت شرحاً أوضح لمزايا كل فئة.'),
    ('fahad@athar.cx.sa', 'ONBOARDING', 5, 'احتجت أكثر من محاولة لإكمال خطوة الدفع.'),
    ('reem@athar.cx.sa', 'ONBOARDING', 7, 'تجربة سلسة وسريعة من البداية للنهاية.'),
    ('lama@athar.cx.sa', 'ONBOARDING', 6, 'الخطوات مرتبة، وأحببت وضوح الشروط والأحكام.'),
    ('company.demo@athar.cx.sa', 'ONBOARDING', 6, 'تسجيل الشركة واضح، وتمنيت إرشاداً أكثر حول إدخال الرقم الموحد.'),
    ('company.pending@athar.cx.sa', 'ONBOARDING', 4, 'لم يتضح لي موعد تأكيد الدفع بعد إتمام الطلب.')
) AS v(email, touchpoint, score, comment)
JOIN member m ON m.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM ces_evaluation c WHERE c.comment = v.comment);

INSERT INTO ces_evaluation (member_id, touchpoint, score, comment)
SELECT NULL, v.touchpoint, v.score, v.comment
FROM (VALUES
    ('PUBLIC_TIERS', 6, 'المقارنة بين الفئات مفيدة.'),
    ('PUBLIC_TIERS', 7, 'الأسعار والمزايا واضحة وسهلة المقارنة.'),
    ('PUBLIC_TIERS', 4, 'لم أفهم الفرق بين السفير والداعم من أول نظرة.')
) AS v(touchpoint, score, comment)
WHERE NOT EXISTS (SELECT 1 FROM ces_evaluation c WHERE c.comment = v.comment);

-- 8. Support tickets across all four departments (rewrite exact legacy seed fixtures, then idempotent insert by summary_ar)
UPDATE support_ticket
SET summary_ar = 'احتساب فرق الرسوم عند الترقية لعضوية السفير',
    question_redacted = 'السلام عليكم، أنا حالياً مشترك في عضوية المنتسب وأرغب بالترقية إلى عضوية السفير. هل أدفع الفرق فقط أم الرسوم كاملة، وهل يمكن استرداد المتبقي من اشتراكي الحالي؟'
WHERE member_id IS NULL
  AND membership_number IS NULL
  AND requester_name IS NULL
  AND requester_email IS NULL
  AND assigned_to IS NULL
  AND intent = 'INFORMATIONAL'
  AND department = 'FINANCE'
  AND (
      (summary_ar IS NULL
       AND question_redacted = 'استفسار عن آلية استرداد الرسوم عند الترقية من منتسب إلى سفير [PHONE]')
      OR (summary_ar = 'آلية احتساب فرق الرسوم عند الترقية'
          AND question_redacted = 'كيف يتم احتساب فرق الرسوم أو استردادها عند الترقية من عضوية المنتسب إلى السفير؟')
  );

UPDATE support_ticket
SET summary_ar = 'متطلبات تسجيل المنشآت في الفئة الذهبية',
    question_redacted = 'مساء الخير، نود تسجيل شركتنا في فئة المنشآت الذهبية. ما هي المستندات المطلوبة، وكم تستغرق مراجعة الطلب بعد السداد؟'
WHERE member_id IS NULL
  AND membership_number IS NULL
  AND requester_name IS NULL
  AND requester_email IS NULL
  AND assigned_to = (SELECT id FROM member WHERE email = 'staff@athar.cx.sa')
  AND intent = 'INFORMATIONAL'
  AND department = 'MEMBERSHIP'
  AND (
      (summary_ar = 'الاستفسار عن شروط عضوية الشركات'
       AND question_redacted = 'ما هي متطلبات تسجيل شركة في فئة الداعم؟')
      OR (summary_ar = 'متطلبات تسجيل المنشآت في الفئة الذهبية'
          AND question_redacted = 'ما هي المستندات والمتطلبات اللازمة لتسجيل شركتنا في فئة المنشآت الذهبية؟')
  );

INSERT INTO support_ticket (department, intent, summary_ar, question_redacted, status)
SELECT v.department, 'INFORMATIONAL', v.summary_ar, v.question_redacted, 'OPEN'
FROM (VALUES
    ('FINANCE', 'احتساب فرق الرسوم عند الترقية لعضوية السفير', 'السلام عليكم، أنا حالياً مشترك في عضوية المنتسب وأرغب بالترقية إلى عضوية السفير. هل أدفع الفرق فقط أم الرسوم كاملة، وهل يمكن استرداد المتبقي من اشتراكي الحالي؟'),
    ('FINANCE', 'تأكيد سداد رسوم عضوية السفير وإيصال الدفع', 'قمت بسداد رسوم عضوية السفير السنوية ولم يصلني إيصال الدفع حتى الآن، كيف أستخرج الإيصال؟'),
    ('FINANCE', 'خيارات سداد رسوم عضوية المنشآت الذهبية', 'هل تتوفر إمكانية تقسيط الرسوم السنوية لعضوية المنشآت الذهبية أو سدادها عبر تحويل بنكي؟')
) AS v(department, summary_ar, question_redacted)
WHERE NOT EXISTS (SELECT 1 FROM support_ticket t WHERE t.summary_ar = v.summary_ar);

-- Open member-owned ticket for Ambassador demo account (member@athar.cx.sa) to test two-way replies
INSERT INTO support_ticket (department, intent, summary_ar, question_redacted, status, member_id, membership_number, requester_name, requester_email)
SELECT 'EVENTS', 'INFORMATIONAL', 'تحديث شهادة حضور ملتقى تجربة العميل',
       'السلام عليكم، حضرت ملتقى تجربة العميل السنوي بالرياض وسجّلت الحضور عبر رمز QR، متى تصدر شهادة الحضور وتُضاف نقاط الفعالية إلى لوحة العضو؟',
       'OPEN', m.id, m.membership_number,
       TRIM(COALESCE(m.first_name_ar, '') || ' ' || COALESCE(m.last_name_ar, '')), m.email
FROM member m
WHERE m.email = 'member@athar.cx.sa'
  AND NOT EXISTS (
      SELECT 1 FROM support_ticket t
      WHERE t.member_id = m.id
        AND t.summary_ar = 'تحديث شهادة حضور ملتقى تجربة العميل'
  );

-- Tickets with a summary and an optional assigned staff member (support_ticket.assigned_to)
INSERT INTO support_ticket (department, intent, summary_ar, question_redacted, status, assigned_to)
SELECT v.department, 'INFORMATIONAL', v.summary_ar, v.question_redacted, v.status,
       (SELECT id FROM member WHERE email = v.assignee_email)
FROM (VALUES
    ('MEMBERSHIP', 'متطلبات تسجيل المنشآت في الفئة الذهبية', 'مساء الخير، نود تسجيل شركتنا في فئة المنشآت الذهبية. ما هي المستندات المطلوبة، وكم تستغرق مراجعة الطلب بعد السداد؟', 'IN_PROGRESS', 'staff@athar.cx.sa'),
    ('MEMBERSHIP', 'تجديد العضوية بعد انتهاء فترة السماح', 'انتهت فترة السماح لعضويتي، كيف أجدد العضوية؟', 'OPEN', NULL),
    ('EVENTS', 'التسجيل في الملتقى السنوي', 'كيف أسجل في ملتقى تجربة العميل السنوي، وهل التسجيل مجاني للأعضاء؟', 'OPEN', NULL),
    ('EVENTS', 'شهادة المشاركة في التطوع', 'متى أحصل على شهادة المشاركة بعد إنهاء مبادرة التطوع؟', 'IN_PROGRESS', 'staff@athar.cx.sa'),
    ('LEGAL', 'الاعتراض على تعليق العضوية', 'تم تعليق عضويتي، فما إجراءات الاعتراض المنصوص عليها في اللائحة؟', 'OPEN', NULL),
    ('LEGAL', 'سياسة حماية البيانات الشخصية', 'كيف تتعامل الجمعية مع بياناتي الشخصية، وكيف أطلب حذفها؟', 'OPEN', NULL)
) AS v(department, summary_ar, question_redacted, status, assignee_email)
WHERE NOT EXISTS (SELECT 1 FROM support_ticket t WHERE t.summary_ar = v.summary_ar);

-- 9. Referral codes backfill + 1 sample referral redemption
UPDATE member
SET referral_code = 'REF-' || upper(substr(md5(id::text), 1, 6))
WHERE referral_code IS NULL
  AND role = 'MEMBER'
  AND status IN ('ACTIVE', 'GRACE_PERIOD');

INSERT INTO referral_redemption (referrer_member_id, referred_member_id, points_awarded)
SELECT r.id, d.id, 50
FROM member r, member d
WHERE r.email = 'noura@athar.cx.sa'
  AND d.email = 'turki@athar.cx.sa'
ON CONFLICT (referred_member_id) DO NOTHING;

-- 10. Organization Services Directory offerings (org-owned; APPROVED + PENDING for staff review demo)
DELETE FROM member_service
WHERE title IN (
    'تدقيق رحلة المستفيد الرقمية',
    'بناء مؤشر جهد العميل CES',
    'ساعة استشارية تطوعية لرواد الأعمال',
    'تهيئة ثقافة تجربة العميل للمتطوعين'
);

INSERT INTO member_service (provider_member_id, title, description, service_type, category, delivery_mode, price_halalas, is_active, approval_status, reviewed_at)
SELECT m.id, v.title, v.description, v.service_type, v.category, v.delivery_mode, v.price_halalas, TRUE, v.approval_status,
       CASE WHEN v.approval_status = 'APPROVED' THEN now() - interval '2 days' ELSE NULL END
FROM (VALUES
    ('company.demo@athar.cx.sa', 'تدقيق رحلة المستفيد الرقمية للمنشآت', 'مراجعة شاملة لنقاط الاحتكاك في القنوات الرقمية وتقديم خارطة تحسين تنفيذية معتمدة.', 'PAID', 'تصميم الرحلات', 'REMOTE', 450000, 'APPROVED'),
    ('company.demo@athar.cx.sa', 'تأسيس لوحة مؤشرات CES و NPS', 'تصميم منظومة قياس صوت العميل وربطها بتقارير تنفيذية شهرية ومؤشرات أداء.', 'PAID', 'قياس الأثر', 'HYBRID', 650000, 'APPROVED'),
    ('majed@athar.cx.sa', 'إعداد روبوت محادثة عربي لخدمة العملاء', 'تهيئة مساعد رقمي باللغة العربية وتدريبه على الأسئلة الشائعة وربطه بنظام التذاكر.', 'PAID', 'التحول الرقمي', 'REMOTE', 380000, 'APPROVED'),
    ('majed@athar.cx.sa', 'جلسة تشخيص تطوعية للشركات الناشئة', 'جلسة استشارية مجانية لتقييم جاهزية قنوات خدمة العملاء لدى المنشآت الناشئة.', 'VOLUNTEER', 'استشارات', 'REMOTE', NULL, 'APPROVED'),
    ('company.demo@athar.cx.sa', 'ورشة عمل حضورية في حوكمة تجربة العميل', 'برنامج تدريبي مكثف للقيادات حول بناء سياسات ومعايير تجربة المستفيد.', 'PAID', 'التدريب والتيسير', 'IN_PERSON', 850000, 'PENDING'),
    ('majed@athar.cx.sa', 'اختبار قابلية الاستخدام لتطبيقات الجوال', 'جلسات اختبار عملية مع شريحة مستخدمين لتحديد العوائق قبل الإطلاق.', 'PAID', 'تصميم الرحلات', 'HYBRID', 320000, 'PENDING')
) AS v(email, title, description, service_type, category, delivery_mode, price_halalas, approval_status)
JOIN member m ON m.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM member_service ms WHERE ms.title = v.title);

-- 10b. Sample service request (pending inquiry from individual member to approved org service)
INSERT INTO member_service_request (service_id, requester_member_id, message, status)
SELECT ms.id, req.id, 'نرغب في الاستفادة من تدقيق رحلة تسجيل المستفيدين في تطبيقنا خلال الشهر القادم.', 'PENDING'
FROM member_service ms
JOIN member req ON req.email = 'member@athar.cx.sa'
WHERE ms.title = 'تدقيق رحلة المستفيد الرقمية للمنشآت'
  AND NOT EXISTS (
      SELECT 1 FROM member_service_request r
      WHERE r.service_id = ms.id AND r.requester_member_id = req.id
  );

-- 11. 1-on-1 Mentorship bookings
INSERT INTO mentorship_booking (mentee_id, mentor_id, topic, scheduled_at, status)
SELECT mentee.id, mentor.id, v.topic, v.scheduled_at, v.status
FROM (VALUES
    ('turki@athar.cx.sa', 'noura@athar.cx.sa', 'تحليل نتائج مؤشر CES في قطاع التجزئة', now() + interval '5 days', 'REQUESTED'),
    ('reem@athar.cx.sa', 'lama@athar.cx.sa', 'تصميم برنامج صوت الموظف المرتبط بالعميل', now() + interval '9 days', 'CONFIRMED')
) AS v(mentee_email, mentor_email, topic, scheduled_at, status)
JOIN member mentee ON mentee.email = v.mentee_email
JOIN member mentor ON mentor.email = v.mentor_email
WHERE NOT EXISTS (SELECT 1 FROM mentorship_booking mb WHERE mb.topic = v.topic);

-- 12. News & Editorial Announcements (published + 1 draft)
INSERT INTO news_article (slug, title_ar, summary_ar, body_md, category, is_published, published_at, author_member_id)
SELECT v.slug, v.title_ar, v.summary_ar, v.body_md, v.category, v.is_published,
       CASE WHEN v.is_published THEN now() - make_interval(days => v.days_ago) ELSE NULL END,
       staff.id
FROM (VALUES
    ('cxa-annual-forum-2026', 'انطلاق التسجيل في ملتقى تجربة العميل السنوي بالرياض',
     'تفتح جمعية تجربة العميل السعودية باب التسجيل للملتقى السنوي بمشاركة نخبة من القادة والممارسين.',
     E'## تفاصيل الملتقى\nتستعد جمعية تجربة العميل السعودية لإطلاق الملتقى السنوي في مدينة الرياض بمشاركة خبراء تجربة العميل والخدمات الرقمية.\n- جلسات حوارية مع قادة التحول\n- ورش عمل تطبيقية في قياس الأثر\n- تكريم أصحاب المبادرات التطوعية المتميزة',
     'فعاليات', TRUE, 3),
    ('mentorship-program-launch', 'إطلاق مسار الإرشاد المهني الفردي لأعضاء أثر',
     'خدمة جديدة تربط الأعضاء بمرشدين معتمدين في تصميم الرحلات وقياس الرضا.',
     E'## مسار الإرشاد 1-on-1\nأصبح بإمكان الأعضاء الفاعلين حجز جلسات إرشاد فردية مباشرة مع المرشدين المعتمدين في دليل الجمعية.\n- اختيار المرشد حسب التخصص\n- تحديد موضوع الجلسة والموعد المناسب',
     'مبادرات', TRUE, 1),
    ('qoyod-offers-update', 'تحديث حزمة مزايا الشركاء والخصومات التدريبية',
     'إضافة خصومات جديدة لدورات وشهادات تجربة العميل المعتمدة لأعضاء الباقات الفردية والمؤسسية.',
     E'## مزايا حصرية للأعضاء\nيمكنكم الآن استعراض أكواد الخصم المحدثة من خلال لوحة العضو في بوابة أثر.',
     'أخبار الجمعية', TRUE, 7),
    ('draft-q4-roadmap', 'مسودة: خطة برامج الربع الرابع للمتطوعين',
     'مسودة داخلية لمراجعة جدول المبادرات التطوعية قبل النشر.',
     E'مسودة أولية قيد المراجعة التحريرية من فريق الجمعية.',
     'مسودات', FALSE, 0)
) AS v(slug, title_ar, summary_ar, body_md, category, is_published, days_ago)
LEFT JOIN member staff ON staff.email = 'staff@athar.cx.sa'
ON CONFLICT (slug) DO NOTHING;
SQL

echo "[seed] Complete."
