-- Task A: staff review gate before payment + tier audience split (INDIVIDUAL vs COMPANY)
ALTER TABLE member DROP CONSTRAINT member_status_check;
ALTER TABLE member ADD CONSTRAINT member_status_check CHECK (status IN
  ('PENDING_REVIEW', 'PENDING_PAYMENT', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED', 'SUSPENDED', 'REJECTED')) NOT VALID;
ALTER TABLE member ADD COLUMN suspended_from_status VARCHAR(20);
ALTER TABLE member ADD CONSTRAINT member_suspended_from_status_check CHECK (suspended_from_status IS NULL OR suspended_from_status IN
  ('PENDING_REVIEW', 'PENDING_PAYMENT', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED')) NOT VALID;

ALTER TABLE membership_tier ADD COLUMN audience VARCHAR(15) NOT NULL DEFAULT 'INDIVIDUAL'
  CHECK (audience IN ('INDIVIDUAL', 'COMPANY'));
UPDATE membership_tier SET audience = 'COMPANY' WHERE code = 'SUPPORTER';

-- Task C: support ticket staff assignee
ALTER TABLE support_ticket ADD COLUMN assigned_to UUID REFERENCES member (id) ON DELETE SET NULL;
CREATE INDEX idx_support_ticket_assigned ON support_ticket (assigned_to) WHERE assigned_to IS NOT NULL;
