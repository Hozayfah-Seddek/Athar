-- Athar core schema. Money stored as integer halalas (1 SAR = 100 halalas).

CREATE TABLE membership_tier (
    id                  BIGSERIAL PRIMARY KEY,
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
    id                  BIGSERIAL PRIMARY KEY,
    membership_number   VARCHAR(20)  NOT NULL UNIQUE,
    full_name_ar        VARCHAR(160) NOT NULL,
    full_name_en        VARCHAR(160),
    email               VARCHAR(254) NOT NULL UNIQUE,
    phone               VARCHAR(20),
    password_hash       VARCHAR(100) NOT NULL,
    role                VARCHAR(20)  NOT NULL CHECK (role IN ('MEMBER', 'STAFF')),
    tier_id             BIGINT       NOT NULL REFERENCES membership_tier (id),
    status              VARCHAR(20)  NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'SUSPENDED')),
    payment_reference   VARCHAR(64)  UNIQUE,
    points              INTEGER      NOT NULL DEFAULT 0,
    joined_at           TIMESTAMPTZ,
    expires_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_member_status ON member (status);

CREATE TABLE member_badge (
    member_id   BIGINT      NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    badge       VARCHAR(40) NOT NULL,
    PRIMARY KEY (member_id, badge)
);

CREATE TABLE activity (
    id          BIGSERIAL PRIMARY KEY,
    title_ar    VARCHAR(200) NOT NULL,
    type        VARCHAR(20)  NOT NULL CHECK (type IN ('EVENT', 'WORKSHOP', 'VOLUNTEER')),
    starts_at   TIMESTAMPTZ  NOT NULL,
    points      INTEGER      NOT NULL DEFAULT 0 CHECK (points >= 0),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE activity_attendance (
    id           BIGSERIAL PRIMARY KEY,
    activity_id  BIGINT      NOT NULL REFERENCES activity (id),
    member_id    BIGINT      NOT NULL REFERENCES member (id),
    attended_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (activity_id, member_id)
);

CREATE TABLE ces_evaluation (
    id          BIGSERIAL PRIMARY KEY,
    member_id   BIGINT      REFERENCES member (id) ON DELETE SET NULL,
    touchpoint  VARCHAR(40) NOT NULL,
    score       SMALLINT    NOT NULL CHECK (score BETWEEN 1 AND 7),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ces_created_at ON ces_evaluation (created_at);

-- AI handoff tickets: question text is stored only after PII redaction.
CREATE TABLE support_ticket (
    id                 BIGSERIAL PRIMARY KEY,
    department         VARCHAR(20) NOT NULL CHECK (department IN ('MEMBERSHIP', 'FINANCE', 'EVENTS', 'LEGAL')),
    intent             VARCHAR(30) NOT NULL,
    question_redacted  TEXT        NOT NULL,
    status             VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'CLOSED')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
