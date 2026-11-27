-- Align Athar schema with Saudi CX Association FAQ PDF:
-- 1. Editable tier duration (duration_months) + 3 official corporate tiers (Startup, Gold, Diamond)
-- 2. Ambassador LinkedIn/photo + welcome post scheduling
-- 3. Self-service tier upgrade (UPGRADE) + bank transfer reconciliation metadata
-- 4. Organization directory profile fields
-- 5. Admin-managed CX domains (cx_domain) & partner offers (partner_offer)

ALTER TABLE membership_tier
    ADD COLUMN duration_months INTEGER NOT NULL DEFAULT 12 CHECK (duration_months > 0);

UPDATE membership_tier
SET status = 'ARCHIVED', visibility = 'PRIVATE'
WHERE code = 'SUPPORTER';

INSERT INTO membership_tier (code, name_ar, name_en, annual_fee_halalas, duration_months, benefits_ar, status, visibility, audience)
VALUES
    ('STARTUP_ORG', 'المنشآت الناشئة', 'Startup Organization', 1500000, 12,
     'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية',
     'PUBLISHED', 'PUBLIC', 'COMPANY'),
    ('GOLD_ORG', 'المنشآت الذهبية', 'Gold Organization', 5000000, 12,
     'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، أولوية في رعاية الفعاليات',
     'PUBLISHED', 'PUBLIC', 'COMPANY'),
    ('DIAMOND_ORG', 'المنشآت الماسية', 'Diamond Organization', 10000000, 12,
     'بطاقة عضوية المنشأة، الإدراج في دليل المنشآت، الترحيب عبر وسائل التواصل الاجتماعي والبريد الإلكتروني، صفحة تعريفية بالجهة على الموقع، درع العضوية، صفحة لمنتجات الجهة، شراكة وأولوية استراتيجية في رعاية الفعاليات',
     'PUBLISHED', 'PUBLIC', 'COMPANY')
ON CONFLICT (code) DO UPDATE
SET
    name_ar            = EXCLUDED.name_ar,
    name_en            = EXCLUDED.name_en,
    annual_fee_halalas = EXCLUDED.annual_fee_halalas,
    duration_months    = EXCLUDED.duration_months,
    benefits_ar        = EXCLUDED.benefits_ar,
    status             = EXCLUDED.status,
    visibility         = EXCLUDED.visibility,
    audience           = EXCLUDED.audience;

ALTER TABLE member
    ADD COLUMN linkedin_url VARCHAR(255),
    ADD COLUMN photo_url TEXT,
    ADD COLUMN welcome_post_status VARCHAR(20) NOT NULL DEFAULT 'NOT_APPLICABLE'
        CHECK (welcome_post_status IN ('NOT_APPLICABLE', 'SCHEDULED', 'PUBLISHED')),
    ADD COLUMN welcome_post_scheduled_for DATE,
    ADD COLUMN payment_sequence BIGINT NOT NULL DEFAULT 0;

ALTER TABLE payment DROP CONSTRAINT IF EXISTS payment_purpose_check;
ALTER TABLE payment ADD CONSTRAINT payment_purpose_check CHECK (purpose IN ('JOIN', 'RENEW', 'UPGRADE'));
ALTER TABLE payment
    ADD COLUMN target_tier_id UUID REFERENCES membership_tier (id),
    ADD COLUMN bank_transfer_reference VARCHAR(120),
    ADD COLUMN bank_transfer_note VARCHAR(500),
    ADD COLUMN request_order BIGINT NOT NULL DEFAULT 0;

ALTER TABLE organization
    ADD COLUMN description_ar TEXT,
    ADD COLUMN website_url VARCHAR(255),
    ADD COLUMN products_summary_ar TEXT,
    ADD COLUMN show_in_directory BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE cx_domain (
    id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name_ar    VARCHAR(120) NOT NULL UNIQUE,
    name_en    VARCHAR(120),
    category   VARCHAR(80)  NOT NULL DEFAULT 'المجالات المهنية',
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
    sort_order INTEGER      NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO cx_domain (name_ar, name_en, category, is_active, sort_order)
VALUES
    ('تصميم الرحلات', 'Journey Design', 'تجربة العميل', TRUE, 1),
    ('قياس التجارب', 'Experience Measurement', 'القياس والتحليل', TRUE, 2),
    ('صوت العميل', 'Voice of Customer', 'القياس والتحليل', TRUE, 3),
    ('المهن والتطوير المهني', 'CX Careers & Development', 'المهن والتأهيل', TRUE, 4),
    ('حوكمة الخدمة', 'Service Governance', 'الحوكمة والتميز', TRUE, 5),
    ('تجربة الموظف', 'Employee Experience', 'الثقافة والتمكين', TRUE, 6)
ON CONFLICT (name_ar) DO NOTHING;

CREATE TABLE partner_offer (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_name_ar VARCHAR(160) NOT NULL,
    title_ar        VARCHAR(200) NOT NULL,
    description_ar  TEXT,
    discount_code   VARCHAR(80),
    min_tier_code   VARCHAR(40),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    expires_at      DATE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO partner_offer (partner_name_ar, title_ar, description_ar, discount_code, min_tier_code, is_active, expires_at)
SELECT v.partner_name_ar, v.title_ar, v.description_ar, v.discount_code, v.min_tier_code, TRUE, v.expires_at::date
FROM (VALUES
    ('أكاديمية التميز لتجربة العميل', 'خصم ٢٥٪ على الدبلوم المهني في تصميم الرحلات', 'خصم حصري لأعضاء الجمعية على الدفعة الفصلية القادمة عبر البوابة.', 'CXA-ACADEMY25', 'AFFILIATE', '2027-06-30'),
    ('منصة استطلاع الرقمية', 'اشتراك سنوي مخفّض بنسبة ٣٠٪ لأدوات قياس CES و NPS', 'باقة قياس صوت العميل والاستبيانات الذكية للممارسين والمنشآت.', 'CXA-SURVEY30', 'AFFILIATE', '2027-06-30'),
    ('ملتقى الرياض لتجربة العميل', 'أولوية ومقعد مجاني في ورش القمة السنوية', 'دعوة خاصة لحضور الورش التنفيذية المغلقة وجلسات القيادات.', 'CXA-SUMMIT-VIP', 'AMBASSADOR', '2027-03-31'),
    ('مركز الإتقان للاستشارات', 'جلسة تقييم مجانية لنضج تجربة العميل (CX Maturity)', 'تقييم تشخيصي لممارسات الجهة مع خارطة طريق ربع سنوية.', 'CXA-ORG-MATURITY', 'STARTUP_ORG', '2027-12-31')
) AS v(partner_name_ar, title_ar, description_ar, discount_code, min_tier_code, expires_at)
WHERE NOT EXISTS (SELECT 1 FROM partner_offer p WHERE p.discount_code = v.discount_code);
