-- Optimistic locking version on member to prevent stale dirty flushes from clobbering concurrent updates.
ALTER TABLE member ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
