-- Link support tickets to signed-in members, add WAITING_FOR_MEMBER status, and add ticket conversation thread.

ALTER TABLE support_ticket
    ADD COLUMN IF NOT EXISTS member_id UUID REFERENCES member (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_support_ticket_member_created
    ON support_ticket (member_id, created_at DESC);

-- Legacy tickets keep member_id NULL because membership_number is public and not authenticated ownership.

-- Expand support_ticket.status check constraint to include WAITING_FOR_MEMBER.
ALTER TABLE support_ticket DROP CONSTRAINT IF EXISTS support_ticket_status_check;
ALTER TABLE support_ticket
    ADD CONSTRAINT support_ticket_status_check
        CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_MEMBER', 'CLOSED'));

-- Conversation messages on a support ticket (all message text is PII-redacted before storage).
CREATE TABLE support_ticket_message (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id      UUID         NOT NULL REFERENCES support_ticket (id) ON DELETE CASCADE,
    sender_type    VARCHAR(16)  NOT NULL CHECK (sender_type IN ('MEMBER', 'STAFF')),
    sender_id      UUID         REFERENCES member (id) ON DELETE SET NULL,
    sender_name_ar VARCHAR(160) NOT NULL,
    body_redacted  TEXT         NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_ticket_message_ticket_created
    ON support_ticket_message (ticket_id, created_at ASC);
