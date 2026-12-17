-- News & Editorial Announcements + Referral Codes & Points Rewards

CREATE TABLE news_article (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    slug             VARCHAR(160) NOT NULL UNIQUE,
    title_ar         VARCHAR(250) NOT NULL,
    summary_ar       TEXT,
    body_md          TEXT         NOT NULL,
    category         VARCHAR(80)  NOT NULL DEFAULT 'أخبار الجمعية',
    is_published     BOOLEAN      NOT NULL DEFAULT FALSE,
    published_at     TIMESTAMPTZ,
    author_member_id UUID         REFERENCES member (id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_news_article_published ON news_article (is_published, published_at DESC)
    WHERE is_published = TRUE;

ALTER TABLE member
    ADD COLUMN referral_code VARCHAR(20) UNIQUE;

UPDATE member
SET referral_code = 'REF-' || upper(substr(md5(id::text), 1, 6))
WHERE referral_code IS NULL
  AND role = 'MEMBER'
  AND status IN ('ACTIVE', 'GRACE_PERIOD');

CREATE TABLE referral_redemption (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    referrer_member_id UUID        NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    referred_member_id UUID        NOT NULL UNIQUE REFERENCES member (id) ON DELETE CASCADE,
    points_awarded     INTEGER     NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (referrer_member_id <> referred_member_id)
);
CREATE INDEX idx_referral_redemption_referrer ON referral_redemption (referrer_member_id);
