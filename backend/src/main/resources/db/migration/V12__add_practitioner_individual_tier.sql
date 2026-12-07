-- Add middle individual membership tier: Practitioner (ممارس) between Affiliate (250 SAR) and Ambassador (750 SAR)
DELETE FROM membership_tier
WHERE code IN ('EXECUTIVE', 'EXPERT')
  AND NOT EXISTS (SELECT 1 FROM member WHERE tier_id = membership_tier.id)
  AND NOT EXISTS (SELECT 1 FROM payment WHERE target_tier_id = membership_tier.id);

INSERT INTO membership_tier (code, name_ar, name_en, annual_fee_halalas, duration_months, benefits_ar, status, visibility, audience)
VALUES (
    'PRACTITIONER',
    'ممارس',
    'Practitioner',
    50000,
    12,
    'الحصول على بطاقة عضوية الممارس، المشاركة في أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض للأعضاء من شركاء الجمعية',
    'PUBLISHED',
    'PUBLIC',
    'INDIVIDUAL'
)
ON CONFLICT (code) DO NOTHING;

-- Replace robotic / [PHONE]-tagged seeded support ticket questions with natural Arabic questions (demo DBs only)
UPDATE support_ticket
SET summary_ar = 'احتساب فرق الرسوم عند الترقية لعضوية السفير',
    question_redacted = 'السلام عليكم، أنا حالياً مشترك في عضوية المنتسب وأرغب بالترقية إلى عضوية السفير. هل أدفع الفرق فقط أم الرسوم كاملة، وهل يمكن استرداد المتبقي من اشتراكي الحالي؟'
WHERE member_id IS NULL
  AND intent = 'INFORMATIONAL'
  AND department = 'FINANCE'
  AND EXISTS (SELECT 1 FROM member d WHERE d.email = 'member@athar.cx.sa')
  AND (question_redacted LIKE '%استرداد الرسوم عند الترقية%'
       OR question_redacted LIKE '%احتساب فرق الرسوم أو استردادها%');

UPDATE support_ticket
SET summary_ar = 'متطلبات تسجيل المنشآت في الفئة الذهبية',
    question_redacted = 'مساء الخير، نود تسجيل شركتنا في فئة المنشآت الذهبية. ما هي المستندات المطلوبة، وكم تستغرق مراجعة الطلب بعد السداد؟'
WHERE member_id IS NULL
  AND intent = 'INFORMATIONAL'
  AND department = 'MEMBERSHIP'
  AND EXISTS (SELECT 1 FROM member d WHERE d.email = 'member@athar.cx.sa')
  AND (question_redacted LIKE '%متطلبات تسجيل شركة في فئة الداعم%'
       OR question_redacted LIKE '%المستندات والمتطلبات اللازمة لتسجيل شركتنا في فئة المنشآت الذهبية%');

-- Seed an open member-owned support ticket for the Ambassador demo account (member@athar.cx.sa)
INSERT INTO support_ticket (
    department, category, intent, summary_ar, question_redacted,
    status, priority, member_id, membership_number, requester_name, requester_email
)
SELECT
    'EVENTS',
    'INQUIRY',
    'INFORMATIONAL',
    'تحديث شهادة حضور ملتقى تجربة العميل',
    'السلام عليكم، حضرت ملتقى تجربة العميل السنوي بالرياض وسجّلت الحضور عبر رمز QR، متى تصدر شهادة الحضور وتُضاف نقاط الفعالية إلى لوحة العضو؟',
    'OPEN',
    'NORMAL',
    m.id,
    m.membership_number,
    TRIM(COALESCE(m.first_name_ar, '') || ' ' || COALESCE(m.last_name_ar, '')),
    m.email
FROM member m
WHERE m.email = 'member@athar.cx.sa'
  AND NOT EXISTS (
      SELECT 1 FROM support_ticket t
      WHERE t.member_id = m.id
        AND t.summary_ar = 'تحديث شهادة حضور ملتقى تجربة العميل'
  );

-- Seed realistic members across all tiers (idempotent) so KPIs and charts reflect real, balanced data
INSERT INTO member (
    membership_number, first_name_ar, last_name_ar, full_name_ar,
    first_name_en, last_name_en, full_name_en,
    national_id, gender, email, phone, is_mobile_verified, password_hash,
    role, tier_id, status, account_type, agreed_privacy, agreed_terms,
    points, joined_at, expires_at
)
SELECT
    v.membership_number, v.first_name_ar, v.last_name_ar, v.first_name_ar || ' ' || v.last_name_ar,
    v.first_name_en, v.last_name_en, v.first_name_en || ' ' || v.last_name_en,
    v.national_id, v.gender, v.email, v.phone, true,
    COALESCE(
        (SELECT password_hash FROM member WHERE email = 'member@athar.cx.sa' LIMIT 1),
        '$2a$10$7EqJtq98hPqEX7fNZaFWoOHi6A8sJ3e0B3xR1y9S8W7kX8G8m5z1W'
    ),
    'MEMBER', t.id, v.status, v.account_type, true, true,
    v.points,
    now() - (v.joined_days_ago || ' days')::interval,
    now() + (v.expires_in_days || ' days')::interval
FROM (VALUES
    ('ATH-00001021', 'أحمد', 'الحربي', 'Ahmed', 'Al-Harbi', '1055112233', 'MALE', 'ahmed.harbi@athar.cx.sa', '+966551100221', 'AFFILIATE', 'ACTIVE', 'INDIVIDUAL', 65, 95, 270),
    ('ATH-00001022', 'ريم', 'الشمري', 'Reem', 'Al-Shammari', '1055112234', 'FEMALE', 'reem.shammari@athar.cx.sa', '+966551100222', 'AFFILIATE', 'ACTIVE', 'INDIVIDUAL', 40, 45, 320),
    ('ATH-00001023', 'سلطان', 'الغامدي', 'Sultan', 'Al-Ghamdi', '1055112235', 'MALE', 'sultan.ghamdi@athar.cx.sa', '+966551100223', 'PRACTITIONER', 'ACTIVE', 'INDIVIDUAL', 130, 70, 295),
    ('ATH-00001024', 'لمى', 'العسيري', 'Lama', 'Al-Asiri', '1055112236', 'FEMALE', 'lama.asiri@athar.cx.sa', '+966551100224', 'PRACTITIONER', 'ACTIVE', 'INDIVIDUAL', 95, 25, 340),
    ('ATH-00001025', 'طارق', 'السبيعي', 'Tariq', 'Al-Subaie', '1055112237', 'MALE', 'tariq.subaie@athar.cx.sa', '+966551100225', 'STARTUP_ORG', 'ACTIVE', 'COMPANY', 80, 50, 315),
    ('ATH-00001026', 'دانة', 'المطيري', 'Dana', 'Al-Mutairi', '1055112238', 'FEMALE', 'dana.mutairi@athar.cx.sa', '+966551100226', 'GOLD_ORG', 'ACTIVE', 'COMPANY', 160, 110, 255),
    ('ATH-00001027', 'وليد', 'الشهري', 'Waleed', 'Al-Shehri', '1055112239', 'MALE', 'waleed.shehri@athar.cx.sa', '+966551100227', 'AFFILIATE', 'EXPIRED', 'INDIVIDUAL', 30, 410, -45)
) AS v(membership_number, first_name_ar, last_name_ar, first_name_en, last_name_en, national_id, gender, email, phone, tier_code, status, account_type, points, joined_days_ago, expires_in_days)
JOIN membership_tier t ON t.code = v.tier_code
WHERE EXISTS (SELECT 1 FROM member d WHERE d.email = 'member@athar.cx.sa')
  AND NOT EXISTS (
      SELECT 1 FROM member m
      WHERE m.email = v.email
         OR m.membership_number = v.membership_number
         OR m.national_id = v.national_id
  );

-- Seed recent 30-day activity attendances (idempotent)
INSERT INTO activity_attendance (activity_id, member_id, certificate_code, attended_at)
SELECT a.id, m.id, 'CERT-' || m.membership_number || '-' || substr(a.id::text, 1, 6), now() - interval '6 days'
FROM member m
CROSS JOIN LATERAL (SELECT id FROM activity ORDER BY starts_at ASC LIMIT 1) a
WHERE m.email IN (
    'member@athar.cx.sa', 'noura@athar.cx.sa', 'ahmed.harbi@athar.cx.sa',
    'sultan.ghamdi@athar.cx.sa', 'lama.asiri@athar.cx.sa', 'dana.mutairi@athar.cx.sa'
)
ON CONFLICT (activity_id, member_id) DO NOTHING;

-- Seed balanced CES evaluations across all touchpoints (idempotent)
INSERT INTO ces_evaluation (member_id, touchpoint, score, comment, created_at)
SELECT m.id, v.touchpoint, v.score, v.comment, now() - (v.days_ago || ' days')::interval
FROM (VALUES
    ('sultan.ghamdi@athar.cx.sa', 'ONBOARDING', 7, 'إجراءات الانضمام والتفعيل كانت سلسة وواضحة جداً.', 4),
    ('lama.asiri@athar.cx.sa', 'MEMBER_PORTAL', 6, 'لوحة العضو وبطاقة العضوية الرقمية ممتازة وسريعة.', 7),
    ('ahmed.harbi@athar.cx.sa', 'PUBLIC_TIERS', 7, 'مقارنة الفئات ومرشّح العضوية ساعداني في اختيار الفئة المناسبة.', 9),
    ('reem.shammari@athar.cx.sa', 'PUBLIC_TIERS', 6, 'الأسعار والمزايا واضحة ومنظمة.', 12),
    ('dana.mutairi@athar.cx.sa', 'ONBOARDING', 6, 'تجربة تسجيل المنشآت واضحة ومرتبة.', 15),
    ('tariq.subaie@athar.cx.sa', 'MEMBER_PORTAL', 5, 'تجربة جيدة، أتمنى إضافة تنبيهات للفعاليات القادمة.', 18)
) AS v(email, touchpoint, score, comment, days_ago)
JOIN member m ON m.email = v.email
WHERE NOT EXISTS (SELECT 1 FROM ces_evaluation c WHERE c.comment = v.comment);
