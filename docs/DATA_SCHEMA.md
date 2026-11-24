# Data Schema & Migrations

Schema is managed exclusively by **Flyway** (`backend/src/main/resources/db/migration/`). Hibernate runs with `spring.jpa.hibernate.ddl-auto: validate` and never alters tables.

## Money, Identifiers & Time Conventions

- **Primary Keys**: `UUID` everywhere (`DEFAULT gen_random_uuid()` in PostgreSQL 16+).
- **Currency**: Integer **halalas** (`annual_fee_halalas`, `amount_halalas`, `base_price_halalas`; `1 SAR = 100 halalas`). Divide by `100` only at UI presentation.
- **Timestamps**: `TIMESTAMPTZ` everywhere (`Instant` in Java). Membership validity is displayed in `Asia/Riyadh` when formatted as a date.
- **Zero-PII Boundary**: `member.national_id` and `member.birth_date` are stored strictly for official registration and are **never** exposed in public DTOs, logs, `MemberVerificationTool`, or AI `support_ticket` rows.

## Flyway Migrations (`V1`–`V5`)

1. `V1__init_schema.sql`: Core UUID tables (`organization`, `membership_tier`, `member`, `member_badge`, `payment`, `activity`, `activity_attendance`, `ces_evaluation`, `support_ticket`).
2. `V2__seed_tiers.sql`: Official `cxa.sa` public tiers (`AFFILIATE` = 250 SAR, `AMBASSADOR` = 750 SAR, `SUPPORTER` = 100,000 SAR).
3. `V3__cxa_domain_extensions.sql`: Pre-provisioned Phase 2 tables (`member_profile`, `member_service`, `mentorship_booking`, `impact_activity_log`, `sponsor`) and isolated `athar_ai` schema (`athar_ai.knowledge_base_item`, `athar_ai.agent_audit_log`).
4. `V4__review_gate_tier_audience_ticket_assignee.sql`: Adds `PENDING_REVIEW` and `REJECTED` to `member.status` (`NOT VALID` check), adds `member.suspended_from_status` (`NOT VALID` check), adds `membership_tier.audience` (`INDIVIDUAL` | `COMPANY`, setting `SUPPORTER` to `COMPANY`), and adds `support_ticket.assigned_to` (`UUID REFERENCES member(id)`).
5. `V5__validate_member_status_check.sql`: Validates `member_status_check` and `member_suspended_from_status_check` in a separate transaction (`SHARE UPDATE EXCLUSIVE` lock).

## Entity Relationship Diagram (Core `V1`)

```mermaid
erDiagram
    organization ||--o{ member : "sponsors / employs"
    membership_tier ||--o{ member : "assigned to"
    member ||--o{ member_badge : "earns"
    member ||--o{ payment : "initiates"
    member ||--o{ activity_attendance : "checks in"
    activity ||--o{ activity_attendance : "records"
    member ||--o{ ces_evaluation : "submits (nullable)"

    organization {
        uuid id PK
        varchar company_name
        varchar unified_number UK
        varchar representative_name
        varchar representative_mobile
        smallint cx_maturity_score
        timestamptz created_at
    }

    membership_tier {
        uuid id PK
        varchar code UK
        varchar name_ar
        varchar name_en
        integer annual_fee_halalas
        text benefits_ar
        varchar status "DRAFT|PUBLISHED|ARCHIVED"
        varchar visibility "PUBLIC|PRIVATE"
        varchar audience "INDIVIDUAL|COMPANY"
        timestamptz created_at
    }

    member {
        uuid id PK
        bigint version
        varchar membership_number UK "ATH-########"
        varchar first_name_ar
        varchar last_name_ar
        varchar full_name_ar
        varchar first_name_en
        varchar last_name_en
        varchar full_name_en
        varchar national_id UK "Never exposed to AI/public"
        date birth_date "Never exposed to AI/public"
        varchar gender "MALE|FEMALE"
        varchar email UK
        varchar phone "+9665XXXXXXXX"
        boolean is_mobile_verified
        varchar password_hash
        varchar role "MEMBER|STAFF"
        uuid tier_id FK
        varchar status "PENDING_REVIEW|PENDING_PAYMENT|ACTIVE|GRACE_PERIOD|EXPIRED|SUSPENDED|REJECTED"
        varchar suspended_from_status "nullable"
        varchar account_type "INDIVIDUAL|COMPANY"
        uuid organization_id FK "nullable"
        boolean agreed_privacy
        boolean agreed_terms
        boolean newsletter_opt_in
        varchar payment_reference UK
        varchar qr_token UK
        varchar qoyod_customer_id
        integer points
        timestamptz joined_at
        timestamptz expires_at
        timestamptz created_at
    }

    member_badge {
        uuid member_id PK,FK
        varchar badge PK
    }

    payment {
        uuid id PK
        uuid member_id FK
        varchar purpose "JOIN|RENEW"
        varchar payment_method "TAP_GATEWAY|BANK_TRANSFER"
        integer amount_halalas
        varchar currency "SAR"
        varchar reference UK
        varchar tap_charge_id UK
        varchar status "INITIATED|CAPTURED|FAILED"
        varchar gateway_status
        varchar qoyod_invoice_id
        varchar qoyod_receipt_id
        timestamptz created_at
        timestamptz updated_at
    }

    activity {
        uuid id PK
        varchar title_ar
        varchar type "EVENT|WORKSHOP|VOLUNTEER"
        timestamptz starts_at
        integer base_price_halalas
        integer points
        timestamptz created_at
    }

    activity_attendance {
        uuid id PK
        uuid activity_id FK
        uuid member_id FK
        varchar certificate_code UK
        timestamptz attended_at
    }

    ces_evaluation {
        uuid id PK
        uuid member_id FK "ON DELETE SET NULL"
        varchar touchpoint
        smallint score "1..7"
        text comment
        timestamptz created_at
    }

    support_ticket {
        uuid id PK
        varchar department "MEMBERSHIP|FINANCE|EVENTS|LEGAL"
        varchar category "INQUIRY|COMPLAINT|..."
        varchar intent
        varchar priority "LOW|NORMAL|HIGH"
        varchar summary_ar "derived, Zero-PII"
        text question_redacted "Zero-PII enforced"
        varchar membership_number "ATH-######## if mentioned"
        text staff_note
        uuid assigned_to FK "nullable -> member(id)"
        varchar status "OPEN|IN_PROGRESS|CLOSED"
        timestamptz updated_at
        timestamptz created_at
    }
```

## Migration Strategy

1. Once deployed to a shared/live environment, never edit already-applied `V1`–`V5` files; add `V6__<short_snake_case>.sql` for new changes.
2. If upgrading from an older local dev volume created before the UUID migration, run `docker compose down -v && docker compose up -d db` once.
3. Update the corresponding JPA entity (`sa.cx.athar.model`) and run `cd backend && ./mvnw -o test` plus a boot against PostgreSQL so `ddl-auto: validate` confirms the mapping.
