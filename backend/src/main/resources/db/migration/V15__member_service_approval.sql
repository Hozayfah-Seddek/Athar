-- Add staff approval workflow to member_service (org-only offerings require review before listing)

ALTER TABLE member_service
    ADD COLUMN approval_status  VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                                CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN rejection_reason TEXT,
    ADD COLUMN reviewed_at      TIMESTAMPTZ;

-- Approve only existing offerings owned by eligible organization (COMPANY) accounts
UPDATE member_service ms
SET approval_status = 'APPROVED'
FROM member m
WHERE ms.provider_member_id = m.id
  AND m.account_type = 'COMPANY';

-- Deactivate legacy individual offerings so they are not left published and unmanageable by their owners
UPDATE member_service ms
SET is_active        = FALSE,
    approval_status  = 'REJECTED',
    rejection_reason = 'خدمات الأفراد غير متاحة؛ إضافة الخدمات مقتصرة على المنشآت الأعضاء.'
FROM member m
WHERE ms.provider_member_id = m.id
  AND m.account_type <> 'COMPANY';

CREATE INDEX idx_member_service_approval ON member_service (approval_status, is_active);
