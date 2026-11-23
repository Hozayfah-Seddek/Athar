#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5433}"
PGUSER="${PGUSER:-athar}"
PGDATABASE="${PGDATABASE:-athar}"

run_psql() {
  if command -v docker >/dev/null 2>&1 && docker compose -f "$ROOT_DIR/docker-compose.yml" ps --status running db 2>/dev/null | grep -q db; then
    docker compose -f "$ROOT_DIR/docker-compose.yml" exec -T db psql -U "$PGUSER" -d "$PGDATABASE"
  elif command -v psql >/dev/null 2>&1; then
    psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE"
  else
    echo "Neither running Docker 'db' container nor local 'psql' was found." >&2
    exit 1
  fi
}

echo "[seed] Inserting demo members, badges, activities, CES pulses, and ticket into $PGDATABASE..."

run_psql <<'SQL'
-- 1. Staff and Member accounts (dev/demo only: {noop} passwords are accepted by DelegatingPasswordEncoder)
INSERT INTO member (
    membership_number, first_name_ar, last_name_ar, full_name_ar,
    first_name_en, last_name_en, full_name_en,
    national_id, birth_date, gender, email, phone, is_mobile_verified, password_hash,
    role, tier_id, status, account_type, agreed_privacy, agreed_terms, newsletter_opt_in,
    payment_reference, qr_token, points, joined_at, expires_at
)
VALUES
(
    'ATH-00000001', 'مشرف', 'عمليات أثر', 'مشرف عمليات أثر',
    'Athar', 'Staff', 'Athar Operations Staff',
    '1000000001', '1990-01-15', 'MALE', 'staff@athar.cx.sa', '+966500000001', TRUE,
    '{noop}Athar2026!', 'STAFF',
    (SELECT id FROM membership_tier WHERE code = 'SUPPORTER'),
    'ACTIVE', 'INDIVIDUAL', TRUE, TRUE, FALSE,
    'seed-pay-staff-001', 'qr-seed-staff-001', 0, now() - interval '90 days', now() + interval '275 days'
),
(
    'ATH-00001001', 'سارة', 'العتيبي', 'سارة محمد العتيبي',
    'Sara', 'Al-Otaibi', 'Sara Al-Otaibi',
    '1055123456', '1994-05-20', 'FEMALE', 'member@athar.cx.sa', '+966551234567', TRUE,
    '{noop}Athar2026!', 'MEMBER',
    (SELECT id FROM membership_tier WHERE code = 'AMBASSADOR'),
    'ACTIVE', 'INDIVIDUAL', TRUE, TRUE, TRUE,
    'seed-pay-member-001', 'qr-seed-member-001', 145, now() - interval '30 days', now() + interval '335 days'
)
ON CONFLICT (email) DO NOTHING;

-- 2. Badges for demo member
INSERT INTO member_badge (member_id, badge)
SELECT id, b.badge
FROM member
CROSS JOIN (VALUES ('WELCOME'), ('VOLUNTEER'), ('VOICE_OF_CUSTOMER')) AS b(badge)
WHERE member.email = 'member@athar.cx.sa'
ON CONFLICT DO NOTHING;

-- 3. Sample activities (idempotent check by title_ar)
INSERT INTO activity (title_ar, type, starts_at, points)
SELECT v.title_ar, v.type, v.starts_at, v.points
FROM (VALUES
    ('ملتقى تجربة العميل السنوي بالرياض', 'EVENT', now() + interval '7 days', 50),
    ('ورشة تصميم رحلة المستفيد', 'WORKSHOP', now() + interval '14 days', 30),
    ('مبادرة التطوع لاستطلاع رضا الزوار', 'VOLUNTEER', now() + interval '21 days', 75)
) AS v(title_ar, type, starts_at, points)
WHERE NOT EXISTS (SELECT 1 FROM activity a WHERE a.title_ar = v.title_ar);

-- 4. Sample CES evaluations (last 30 days)
INSERT INTO ces_evaluation (member_id, touchpoint, score, comment)
SELECT m.id, 'ONBOARDING', 7, 'عملية التسجيل واضحة وسريعة.'
FROM member m
WHERE m.email = 'member@athar.cx.sa'
  AND NOT EXISTS (SELECT 1 FROM ces_evaluation WHERE touchpoint = 'ONBOARDING');

INSERT INTO ces_evaluation (member_id, touchpoint, score, comment)
SELECT NULL, 'PUBLIC_TIERS', 6, 'المقارنة بين الفئات مفيدة.'
WHERE NOT EXISTS (SELECT 1 FROM ces_evaluation WHERE touchpoint = 'PUBLIC_TIERS');

-- 5. Sample redacted AI handoff ticket
INSERT INTO support_ticket (department, category, intent, question_redacted, status)
SELECT 'FINANCE', 'INQUIRY', 'INFORMATIONAL', 'استفسار عن آلية استرداد الرسوم عند الترقية من منتسب إلى سفير [PHONE]', 'OPEN'
WHERE NOT EXISTS (SELECT 1 FROM support_ticket WHERE department = 'FINANCE' AND intent = 'INFORMATIONAL');
SQL

echo "[seed] Complete."
