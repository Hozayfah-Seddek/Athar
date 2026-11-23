-- Pre-provisioned CXA domain tables and isolated AI schema (athar_ai).
-- Keeps Hibernate ddl-auto=validate green on core tables while eliminating future DB migrations.

CREATE SCHEMA IF NOT EXISTS athar_ai;

-- PDPL-gated member directory & 3-track Impact Profile
CREATE TABLE member_profile (
    member_id                 UUID        PRIMARY KEY REFERENCES member (id) ON DELETE CASCADE,
    bio_ar                    TEXT,
    bio_en                    TEXT,
    specialties               TEXT[]      NOT NULL DEFAULT '{}',
    interests                 TEXT[]      NOT NULL DEFAULT '{}',
    show_in_directory         BOOLEAN     NOT NULL DEFAULT FALSE,
    visible_fields_config     JSONB       NOT NULL DEFAULT '{}'::jsonb,
    is_speaker_available      BOOLEAN     NOT NULL DEFAULT FALSE,
    impact_points_cx          INTEGER     NOT NULL DEFAULT 0 CHECK (impact_points_cx >= 0),
    impact_points_association INTEGER     NOT NULL DEFAULT 0 CHECK (impact_points_association >= 0),
    impact_points_dev         INTEGER     NOT NULL DEFAULT 0 CHECK (impact_points_dev >= 0),
    impact_level              VARCHAR(15) NOT NULL DEFAULT 'LEVEL_1'
                              CHECK (impact_level IN ('LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4')),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_member_profile_directory ON member_profile (show_in_directory) WHERE show_in_directory = TRUE;

-- Paid & volunteer services offered by members
CREATE TABLE member_service (
    id                 UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_member_id UUID         NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    title              VARCHAR(200) NOT NULL,
    description        TEXT,
    service_type       VARCHAR(20)  NOT NULL CHECK (service_type IN ('PAID', 'VOLUNTEER')),
    is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_member_service_provider ON member_service (provider_member_id);

-- Mentorship bookings
CREATE TABLE mentorship_booking (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    mentee_id    UUID         NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    mentor_id    UUID         NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    topic        VARCHAR(255) NOT NULL,
    scheduled_at TIMESTAMPTZ  NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'REQUESTED'
                 CHECK (status IN ('REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CHECK (mentee_id <> mentor_id)
);

-- 3-track impact activity proof & staff approval
CREATE TABLE impact_activity_log (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id      UUID        NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    track          VARCHAR(30) NOT NULL CHECK (track IN ('CX_IMPACT', 'ASSOCIATION_CONTRIBUTION', 'PROFESSIONAL_DEV')),
    proof_url      TEXT        NOT NULL,
    points_awarded INTEGER     NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
    status         VARCHAR(20) NOT NULL DEFAULT 'PENDING_AGENT'
                   CHECK (status IN ('PENDING_AGENT', 'PENDING_STAFF', 'APPROVED', 'REJECTED')),
    approved_by    UUID        REFERENCES member (id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_impact_log_member_status ON impact_activity_log (member_id, status);

-- Event & Hackathon Sponsors
CREATE TABLE sponsor (
    id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id        UUID        NOT NULL REFERENCES organization (id) ON DELETE CASCADE,
    package_tier           VARCHAR(20) NOT NULL CHECK (package_tier IN ('MAIN', 'SUPPORTING')),
    commitments_json       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    qr_invites_issued      INTEGER     NOT NULL DEFAULT 0 CHECK (qr_invites_issued >= 0),
    post_event_report_json JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Isolated AI Knowledge Base & Audit Log (AGENTS.md Rule 1: never imported by core packages)
CREATE TABLE athar_ai.knowledge_base_item (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    question_ar TEXT        NOT NULL,
    answer_ar   TEXT,
    source_ref  TEXT,
    status      VARCHAR(25) NOT NULL DEFAULT 'UNANSWERED_QUERY'
                CHECK (status IN ('UNANSWERED_QUERY', 'APPROVED_FAQ')),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_kb_status ON athar_ai.knowledge_base_item (status);

CREATE TABLE athar_ai.agent_audit_log (
    id                      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_type              VARCHAR(30)  NOT NULL
                            CHECK (agent_type IN ('MEMBERSHIP_AGENT', 'SUPPORT_AGENT', 'INSIGHTS_AGENT', 'SITE_CONTENT_AGENT')),
    action_name             VARCHAR(150) NOT NULL,
    target_entity_type      VARCHAR(100) NOT NULL,
    target_entity_id        UUID         NOT NULL,
    payload_snapshot        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    requires_human_approval BOOLEAN      NOT NULL DEFAULT FALSE,
    approved_by_member_id   UUID         REFERENCES public.member (id) ON DELETE SET NULL,
    executed_at             TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_audit_pending ON athar_ai.agent_audit_log (requires_human_approval)
    WHERE requires_human_approval = TRUE AND approved_by_member_id IS NULL;
