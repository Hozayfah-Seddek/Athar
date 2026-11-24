-- Validate member CHECK constraints in a separate transaction so row scans do not extend the schema-change lock.
ALTER TABLE member VALIDATE CONSTRAINT member_status_check;
ALTER TABLE member VALIDATE CONSTRAINT member_suspended_from_status_check;
