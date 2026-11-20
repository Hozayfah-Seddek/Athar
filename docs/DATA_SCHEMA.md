# Data Schema & Migrations

Schema is managed exclusively by **Flyway** (`backend/src/main/resources/db/migration/`). Hibernate runs with `spring.jpa.hibernate.ddl-auto: validate` and never alters tables.

## Money & Time Conventions

- **Currency**: Integer **halalas** (`annual_fee_halalas`, `1 SAR = 100 halalas`). Divide by `100` only at UI presentation.
- **Timestamps**: `TIMESTAMPTZ` everywhere (`Instant` in Java). Membership validity is displayed in `Asia/Riyadh` when formatted as a date.

## Entity Relationship Diagram

```mermaid
erDiagram
    membership_tier ||--o{ member : "assigned to"
    member ||--o{ member_badge : "earns"
    member ||--o{ payment : "initiates"
    member ||--o{ activity_attendance : "checks in"
    activity ||--o{ activity_attendance : "records"
    member ||--o{ ces_evaluation : "submits (nullable)"

    membership_tier {
        bigserial id PK
        varchar code UK
        varchar name_ar
        varchar name_en
        integer annual_fee_halalas
        text benefits_ar
        varchar status "DRAFT|PUBLISHED|ARCHIVED"
        varchar visibility "PUBLIC|PRIVATE"
        timestamptz created_at
    }

    member {
        bigserial id PK
        varchar membership_number UK "ATH-########"
        varchar full_name_ar
        varchar full_name_en
        varchar email UK
        varchar phone
        varchar password_hash
        varchar role "MEMBER|STAFF"
        bigint tier_id FK
        varchar status "PENDING_PAYMENT|ACTIVE|EXPIRED|SUSPENDED"
        varchar payment_reference UK
        integer points
        timestamptz joined_at
        timestamptz expires_at
        timestamptz created_at
    }

    member_badge {
        bigint member_id PK,FK
        varchar badge PK
    }

    payment {
        bigserial id PK
        bigint member_id FK
        varchar purpose "JOIN|RENEW"
        integer amount_halalas
        varchar currency "SAR"
        varchar reference UK
        varchar tap_charge_id UK
        varchar status "INITIATED|CAPTURED|FAILED"
        varchar gateway_status
        timestamptz created_at
        timestamptz updated_at
    }

    activity {
        bigserial id PK
        varchar title_ar
        varchar type "EVENT|WORKSHOP|VOLUNTEER"
        timestamptz starts_at
        integer points
        timestamptz created_at
    }

    activity_attendance {
        bigserial id PK
        bigint activity_id FK
        bigint member_id FK
        timestamptz attended_at
    }

    ces_evaluation {
        bigserial id PK
        bigint member_id FK "ON DELETE SET NULL"
        varchar touchpoint
        smallint score "1..7"
        text comment
        timestamptz created_at
    }

    support_ticket {
        bigserial id PK
        varchar department "MEMBERSHIP|FINANCE|EVENTS|LEGAL"
        varchar intent
        text question_redacted "Zero-PII enforced"
        varchar status "OPEN|IN_PROGRESS|CLOSED"
        varchar priority "LOW|NORMAL|HIGH (V4)"
        varchar summary_ar "derived, Zero-PII (V4)"
        varchar membership_number "ATH-######## if mentioned (V4)"
        text staff_note "(V4)"
        timestamptz updated_at "(V4)"
        timestamptz created_at
    }
```

## Migration Strategy

1. Never edit `V1__init_schema.sql` or `V2__seed_tiers.sql` after another developer or environment has applied them.
2. Create a new file `backend/src/main/resources/db/migration/V3__<short_snake_case>.sql` for any new table, column, index, or reference seed.
3. Update the corresponding JPA entity (`sa.cx.athar.model`) and run `cd backend && mvn -o test` plus a boot against PostgreSQL so `ddl-auto: validate` confirms the mapping.
