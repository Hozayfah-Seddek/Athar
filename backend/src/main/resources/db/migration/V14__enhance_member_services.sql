-- Enhance Member Services Marketplace with metadata, optional SAR pricing (halalas), and in-app request inbox

ALTER TABLE member_service
    ADD COLUMN category      VARCHAR(80),
    ADD COLUMN delivery_mode VARCHAR(20) NOT NULL DEFAULT 'REMOTE'
                             CHECK (delivery_mode IN ('REMOTE', 'IN_PERSON', 'HYBRID')),
    ADD COLUMN price_halalas INTEGER
                             CHECK (price_halalas IS NULL OR price_halalas >= 0);

CREATE TABLE member_service_request (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id          UUID        NOT NULL REFERENCES member_service (id) ON DELETE CASCADE,
    requester_member_id UUID        NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    message             TEXT        NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                        CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_service_request_service ON member_service_request (service_id);
CREATE INDEX idx_service_request_requester ON member_service_request (requester_member_id);

-- Optional staff note/reason recorded on membership status changes (suspend, reject, approve, reinstate)
ALTER TABLE member
    ADD COLUMN status_reason TEXT;
