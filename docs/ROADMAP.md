# Athar (أثر) — Remaining Features & Post-Hackathon Roadmap

Implementation roadmap for the remaining pre-provisioned schema tables (`V3__cxa_domain_extensions.sql`), nice-to-have features, and the 3-month CXA production migration.

**Checkbox Legend:**
- `[x]` = Complete
- `[~]` = In progress / Schema-only
- `[ ]` = Not started

---

## Feature & Route Ownership Matrix

| Route / Module | Feature Description | Suggested Owner | Notes / Technologies | Status |
|---|---|---|---|---|
| `/services` & `/member/services` | **Member Services Marketplace (`member_service`)** | **Person 1 + Person 2** | Table pre-provisioned in `V3`; `PAID` & `VOLUNTEER` services | `[x]` Complete |
| `/mentorship` | **1-on-1 Mentorship Booking (`mentorship_booking`)** | **Person 1 + Person 2** | Table pre-provisioned in `V3`; state machine + `mentee_id <> mentor_id` | `[x]` Complete |
| `/news` & `/admin/news` | **News & Editorial Announcements** | **Person 2 + Person 3** | `V13` migration; public feed + staff CRUD + Arabic copy | `[x]` Complete |
| `/member` & `/register?ref=` | **Referral Codes & Rewards Engine** | **Person 1** | `V13` migration; `AtharEventListener` points award | `[x]` Complete |
| *Production Ops* | **CXA Live Keys & External Integrations** | **All + CXA Tech** | Tap live, OpenAI + final bylaws, SMS OTP, Qoyod, Email, WABA, Wallet | `[ ]` Pending CXA |

---

## Timeline Overview

- [x] **Tomorrow — Build Sprint (Part 1)**: Wire `member_service` & `mentorship_booking` (DB tables already exist in `V3`)
- [x] **Tomorrow — Build Sprint (Part 2)**: Add `V13` migration + implement News/Editorial & Referral Codes
- [ ] **Month 1 (Weeks 1–4)**: Deploy to CXA hosting + HTTPS, Tap live (`TAP_SECRET_KEY`), Email (SPF/DKIM/DMARC), official bylaws + `OPENAI_API_KEY`
- [ ] **Month 2 (Weeks 5–8)**: Wire Saudi SMS OTP (`is_mobile_verified`) + Qoyod accounting sync (`qoyod_*` IDs)
- [ ] **Month 3 (Weeks 9–12)**: WhatsApp Business AI webhook (`/api/ai/chat`) + Apple/Google Wallet passes

---

## 1. Member Services Marketplace (`member_service` — Schema Ready in `V3`)

> **Existing Schema**: `V3__cxa_domain_extensions.sql` (`id`, `provider_member_id`, `title`, `description`, `service_type` [`PAID` | `VOLUNTEER`], `is_active`, `created_at`).
> **Ownership**: Backend (`Person 1`), Frontend (`Person 2`).

- [x] **Backend (`sa.cx.athar.{model,repository,dto,service,controller}`)**:
  - [x] Create `MemberServiceOffering.java` JPA entity mapping `member_service` (avoiding name clash with `MemberService` if needed)
  - [x] Create `MemberServiceOfferingRepository.java` (`findByIsActiveTrueOrderByCreatedAtDesc`, `findByProviderMemberId`)
  - [x] Create `MemberServiceDTO.java` & `CreateMemberServiceRequest.java` (Zero-PII public projection: provider name, tier, title, description, `serviceType`)
  - [x] Add `GET /api/public/services` (filterable by `serviceType`: `PAID` | `VOLUNTEER`) in `PublicController`
  - [x] Add `GET /api/member/services`, `POST /api/member/services`, `PATCH /api/member/services/{id}/toggle` in `MemberController` (active members only)
- [x] **Frontend (`frontend/src/app/features/`)**:
  - [x] Build `/services` public catalog page with `PAID` / `VOLUNTEER` filter pills and RTL cards
  - [x] Add "خدماتي" management panel on `/member` (or `/member/services`) to publish/pause offerings
- [x] **Verification**:
  - [x] Backend: `cd backend && ./mvnw -o test -Dtest='PublicControllerTest,MemberControllerTest'`
  - [x] Frontend: `cd frontend && CI=true npx ng test --watch=false`

---

## 2. 1-on-1 Mentorship Booking (`mentorship_booking` — Schema Ready in `V3`)

> **Existing Schema**: `V3__cxa_domain_extensions.sql` (`id`, `mentee_id`, `mentor_id`, `topic`, `scheduled_at`, `status` [`REQUESTED` | `CONFIRMED` | `COMPLETED` | `CANCELLED`], `created_at`, `CHECK (mentee_id <> mentor_id)`).
> **Ownership**: Backend (`Person 1`), Frontend (`Person 2`).

- [x] **Backend (`sa.cx.athar.{model,repository,dto,service,controller}`)**:
  - [x] Create `MentorshipBooking.java` JPA entity mapping `mentorship_booking` with state transition validation (`REQUESTED` → `CONFIRMED`/`CANCELLED`, `CONFIRMED` → `COMPLETED`/`CANCELLED`)
  - [x] Create `MentorshipBookingRepository.java` (`findByMenteeIdOrMentorIdOrderByScheduledAtDesc`)
  - [x] Create `MentorshipService.java` (enforces `mentee_id != mentor_id`, checks active membership, validates future `scheduledAt`)
  - [x] Expose `GET /api/public/mentors` (active members opted into directory / speaker or mentor availability)
  - [x] Expose `GET /api/member/mentorships`, `POST /api/member/mentorships`, `PATCH /api/member/mentorships/{id}/status`
- [x] **Frontend (`frontend/src/app/features/member/`)**:
  - [x] Build `/mentorship` page: mentor list + native `<dialog>` booking form (topic + date/time)
  - [x] Show incoming requests (for mentors: Confirm / Cancel) and outgoing bookings (for mentees: status badge + Cancel)
- [x] **Verification**:
  - [x] Backend: `cd backend && ./mvnw -o test -Dtest='MentorshipServiceTest,MemberControllerTest'`
  - [x] Frontend: `cd frontend && CI=true npx ng test --watch=false`

---

## 3. News & Editorial Announcements (`V13` Migration Required)

> **Ownership**: Migration & Entity (`Person 1`), Admin/Public UI (`Person 2`), Arabic Copy (`Person 3`).

- [x] **Database (`V13__news_and_referrals.sql`)**:
  - [x] Add `news_article` table (`id`, `slug`, `title_ar`, `summary_ar`, `body_md`, `category`, `is_published`, `published_at`, `author_member_id`, `created_at`)
- [x] **Backend**:
  - [x] Create `NewsArticle.java`, `NewsArticleRepository.java`, `NewsService.java`
  - [x] Expose `GET /api/public/news` & `GET /api/public/news/{slug}` in `PublicController`
  - [x] Expose `GET/POST/PUT/DELETE /api/admin/news` in `AdminController` (`ROLE_STAFF`)
- [x] **Frontend**:
  - [x] Build `/news` public announcements page + article detail `<dialog>` or route
  - [x] Build `/admin/news` editor in staff portal (publish/unpublish toggle, Arabic RTL form)
- [x] **Verification**:
  - [x] Backend: `cd backend && ./mvnw -o test -Dtest='PublicControllerTest,AdminControllerTest'`
  - [x] Frontend: `cd frontend && CI=true npx ng test --watch=false`

---

## 4. Referral Codes & Points Rewards (`V13` Migration Required)

> **Ownership**: Backend & Events (`Person 1`), Member UI (`Person 2`).

- [x] **Database (`V13__news_and_referrals.sql`)**:
  - [x] Add `referral_code VARCHAR(20) UNIQUE` to `member`
  - [x] Add `referral_redemption` table (`id`, `referrer_member_id`, `referred_member_id` UNIQUE, `points_awarded`, `created_at`)
- [x] **Backend**:
  - [x] Generate canonical referral code (`REF-XXXXXX`) on member activation
  - [x] Accept optional `referralCode` in `POST /api/public/onboarding` (ignore invalid/self-referral gracefully)
  - [x] Award points in `AtharEventListener` on `MemberJoinedEvent` when `referral_redemption` is recorded
  - [x] Expose referral stats (`referralCode`, `referredCount`, `pointsEarned`) in `/api/member/me`
- [x] **Frontend**:
  - [x] Read `?ref=` query param in `RegistrationWizardComponent`
  - [x] Add copyable referral link card on `/member` dashboard
- [x] **Verification**:
  - [x] Backend: `cd backend && ./mvnw -o test -Dtest='MembershipServiceTest,AtharEventListenerTest'`
  - [x] Frontend: `cd frontend && CI=true npx ng test --watch=false`

---

## 5. 3-Month CXA Production Migration (Requires CXA Accounts/Keys)

> Full integration matrix and env vars documented in [CXA_INTEGRATION_READINESS.md](CXA_INTEGRATION_READINESS.md).

- [ ] **Month 1 — Live Infra, Payments & AI**:
  - [ ] Provision `cxa.sa` subdomain, HTTPS/TLS, and PostgreSQL 16+ backup policy
  - [ ] Set `ATHAR_MOCK_PAYMENTS=false` + live `TAP_SECRET_KEY` + `ATHAR_PUBLIC_BASE_URL`
  - [ ] Configure SMTP/SES + SPF/DKIM/DMARC (`Care@cxa.sa` / `noreply@cxa.sa`)
  - [ ] Replace draft bylaws in `backend/src/main/resources/ai/bylaws/` with Board-approved Arabic PDFs/Markdown + set `OPENAI_API_KEY`
- [ ] **Month 2 — Identity & Accounting**:
  - [ ] Integrate Saudi SMS gateway (Unifonic/Taqnyat) to verify `member.is_mobile_verified`
  - [ ] Wire Qoyod API sync using existing `qoyod_customer_id`, `qoyod_invoice_id`, `qoyod_receipt_id` columns
- [ ] **Month 3 — Omnichannel & Wallets**:
  - [ ] Connect Meta WhatsApp Business API webhook to `/api/ai/chat`
  - [ ] Generate Apple Wallet (`.p12`) & Google Wallet membership passes from `membership_number` + `qr_token`

---

## Global Verification Gate (After Tomorrow's Sprint)

- [x] Backend full suite: `cd backend && ./mvnw -o test`
- [x] Architectural isolation: `grep -rn "sa.cx.athar.ai" backend/src/main/java/sa/cx/athar/{config,controller,dto,model,repository,service,event}` (must be empty)
- [x] Frontend tests: `cd frontend && CI=true npx ng test --watch=false`
- [x] Frontend build: `cd frontend && CI=true npx ng build`
- [x] Full single-port JAR: `bash scripts/build-all.sh`
