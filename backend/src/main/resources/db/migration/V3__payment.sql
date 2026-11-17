-- Tap payment charges. Money stored as integer halalas (1 SAR = 100 halalas).

CREATE TABLE payment (
    id              BIGSERIAL PRIMARY KEY,
    member_id       BIGINT       NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    purpose         VARCHAR(10)  NOT NULL CHECK (purpose IN ('JOIN', 'RENEW')),
    amount_halalas  INTEGER      NOT NULL CHECK (amount_halalas > 0),
    currency        VARCHAR(3)   NOT NULL DEFAULT 'SAR',
    reference       VARCHAR(64)  NOT NULL UNIQUE,   -- Athar id, sent to Tap as reference.transaction
    tap_charge_id   VARCHAR(64)  UNIQUE,            -- Tap chg_... id, set after Tap responds
    status          VARCHAR(20)  NOT NULL CHECK (status IN ('INITIATED', 'CAPTURED', 'FAILED')),
    gateway_status  VARCHAR(20),                    -- raw Tap charge status for audit
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_member ON payment (member_id);
