-- Optimistic-locking version column so staff approve/reject cannot act on stale offering content

ALTER TABLE member_service
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
