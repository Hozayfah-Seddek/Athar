-- Athar core UUID schema (PostgreSQL 16+). Money stored as integer halalas (1 SAR = 100 halalas).

CREATE TABLE organization (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name          VARCHAR(200) NOT NULL,
    unified_number        VARCHAR(20)  NOT NULL UNIQUE,
    representative_name   VARCHAR(160) NOT NULL,
    representative_mobile VARCHAR(20)  NOT NULL,
    cx_maturity_score     SMALLINT     CHECK (cx_maturity_score BETWEEN 0 AND 100),
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE membership_tier (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    code                VARCHAR(40)  NOT NULL UNIQUE,
    name_ar             VARCHAR(120) NOT NULL,
    name_en             VARCHAR(120) NOT NULL,
    annual_fee_halalas  INTEGER      NOT NULL CHECK (annual_fee_halalas >= 0),
    benefits_ar         TEXT,
    status              VARCHAR(20)  NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    visibility          VARCHAR(20)  NOT NULL CHECK (visibility IN ('PUBLIC', 'PRIVATE')),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE member (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    version             BIGINT       NOT NULL DEFAULT 0,
    membership_number   VARCHAR(20)  NOT NULL UNIQUE,
    first_name_ar       VARCHAR(80),
    last_name_ar        VARCHAR(80),
    full_name_ar        VARCHAR(160) NOT NULL,
    first_name_en       VARCHAR(80),
    last_name_en        VARCHAR(80),
    full_name_en        VARCHAR(160),
    national_id         VARCHAR(20)  UNIQUE,
    birth_date          DATE,
    gender              VARCHAR(10)  CHECK (gender IN ('MALE', 'FEMALE')),
    email               VARCHAR(254) NOT NULL UNIQUE,
    phone               VARCHAR(20),
    is_mobile_verified  BOOLEAN      NOT NULL DEFAULT FALSE,
    password_hash       VARCHAR(100) NOT NULL,
    role                VARCHAR(20)  NOT NULL CHECK (role IN ('MEMBER', 'STAFF')),
    tier_id             UUID         NOT NULL REFERENCES membership_tier (id),
    status              VARCHAR(20)  NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED', 'SUSPENDED')),
    account_type        VARCHAR(15)  NOT NULL DEFAULT 'INDIVIDUAL' CHECK (account_type IN ('INDIVIDUAL', 'COMPANY')),
    organization_id     UUID         REFERENCES organization (id) ON DELETE SET NULL,
    agreed_privacy      BOOLEAN      NOT NULL DEFAULT FALSE,
    agreed_terms        BOOLEAN      NOT NULL DEFAULT FALSE,
    newsletter_opt_in   BOOLEAN      NOT NULL DEFAULT FALSE,
    payment_reference   VARCHAR(64)  UNIQUE,
    qr_token            VARCHAR(255) UNIQUE,
    qoyod_customer_id   VARCHAR(100),
    points              INTEGER      NOT NULL DEFAULT 0,
    joined_at           TIMESTAMPTZ,
    expires_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_member_status ON member (status);
CREATE INDEX idx_member_organization ON member (organization_id);

CREATE TABLE member_badge (
    member_id   UUID        NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    badge       VARCHAR(40) NOT NULL,
    PRIMARY KEY (member_id, badge)
);

CREATE TABLE payment (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id       UUID         NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    purpose         VARCHAR(10)  NOT NULL CHECK (purpose IN ('JOIN', 'RENEW')),
    payment_method  VARCHAR(20)  NOT NULL DEFAULT 'TAP_GATEWAY' CHECK (payment_method IN ('TAP_GATEWAY', 'BANK_TRANSFER')),
    amount_halalas  INTEGER      NOT NULL CHECK (amount_halalas > 0),
    currency        VARCHAR(3)   NOT NULL DEFAULT 'SAR',
    reference       VARCHAR(64)  NOT NULL UNIQUE,   -- Athar id, sent to Tap as reference.transaction
    tap_charge_id   VARCHAR(64)  UNIQUE,            -- Tap chg_... id, set after Tap responds
    status          VARCHAR(20)  NOT NULL CHECK (status IN ('INITIATED', 'CAPTURED', 'FAILED')),
    gateway_status  VARCHAR(20),                    -- raw Tap charge status for audit
    qoyod_invoice_id VARCHAR(100),
    qoyod_receipt_id VARCHAR(100),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_member ON payment (member_id);

CREATE TABLE activity (
    id                 UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    title_ar           VARCHAR(200) NOT NULL,
    type               VARCHAR(20)  NOT NULL CHECK (type IN ('EVENT', 'WORKSHOP', 'VOLUNTEER')),
    starts_at          TIMESTAMPTZ  NOT NULL,
    base_price_halalas INTEGER      NOT NULL DEFAULT 0 CHECK (base_price_halalas >= 0),
    points             INTEGER      NOT NULL DEFAULT 0 CHECK (points >= 0),
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE activity_attendance (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id      UUID         NOT NULL REFERENCES activity (id),
    member_id        UUID         NOT NULL REFERENCES member (id),
    certificate_code VARCHAR(100) UNIQUE,
    attended_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (activity_id, member_id)
);

CREATE TABLE ces_evaluation (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id   UUID        REFERENCES member (id) ON DELETE SET NULL,
    touchpoint  VARCHAR(40) NOT NULL,
    score       SMALLINT    NOT NULL CHECK (score BETWEEN 1 AND 7),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ces_created_at ON ces_evaluation (created_at);

-- AI handoff tickets: question text is stored only after PII redaction.
CREATE TABLE support_ticket (
    id                 UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    department         VARCHAR(20)  NOT NULL CHECK (department IN ('MEMBERSHIP', 'FINANCE', 'EVENTS', 'LEGAL')),
    category           VARCHAR(30)  NOT NULL DEFAULT 'INQUIRY' CHECK (category IN (
                           'INQUIRY', 'COMPLAINT', 'SUGGESTION', 'SERVICE_REQUEST',
                           'LEADERSHIP_MEETING', 'HOST_EVENT', 'JOB_POSTING', 'SPONSORSHIP'
                       )),
    intent             VARCHAR(30)  NOT NULL,
    priority           VARCHAR(10)  NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH')),
    summary_ar         VARCHAR(200),
    question_redacted  TEXT         NOT NULL,
    membership_number  VARCHAR(20),
    staff_note         TEXT,
    status             VARCHAR(20)  NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'CLOSED')),
    updated_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_support_ticket_status_created ON support_ticket (status, created_at DESC);
