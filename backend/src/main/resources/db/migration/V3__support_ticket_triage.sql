-- Ticket triage fields for AI handoff tickets (Person 3 admin triage view).
-- All new text columns stay Zero-PII: summary_ar is derived from the redacted question,
-- membership_number (ATH-########) is a public certificate id, staff_note is written by staff.

ALTER TABLE support_ticket
    ADD COLUMN priority          VARCHAR(10)  NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH')),
    ADD COLUMN summary_ar        VARCHAR(200),
    ADD COLUMN membership_number VARCHAR(20),
    ADD COLUMN staff_note        TEXT,
    ADD COLUMN updated_at        TIMESTAMPTZ;

CREATE INDEX idx_support_ticket_status_created ON support_ticket (status, created_at DESC);
