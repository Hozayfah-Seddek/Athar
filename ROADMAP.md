# Athar (أثر) — 11-Day Marathon Roadmap

Master implementation and tracking roadmap for the Saudi Customer Experience Association (**جمعية تجربة العميل السعودية**) platform.

**Checkbox Legend:**
- `[x]` = Complete
- `[~]` = In progress / Partially complete
- `[ ]` = Not started

---

## Frontend Page & Route Ownership Matrix

Complete breakdown of who designs and builds every frontend page, component, and route across the platform:

| Route / Component | Page / Feature Description | Assigned Owner | Notes / Technologies | Status |
|---|---|---|---|---|
| `/` & `/tiers` | **Public Landing & Membership Tier Comparison** | **Person 2 (Lamya)** | Pricing cards, benefits matrix, SAR currency formatting | `[ ]` Not started |
| `/register` | **Multi-step Registration Onboarding Wizard** | **Person 2 (Lamya)** | Accessible forms (`<fieldset>`, `:user-invalid`), Signals | `[ ]` Not started |
| `/login` | **Member & Staff Authentication Page** | **Person 2 (Lamya)** | Spring Security Session login, CSRF priming via `/api/auth/me` | `[ ]` Not started |
| `/member` | **Member Profile Dashboard & QR Badge** | **Person 2 (Lamya)** | Profile Signal, QR badge encoding canonical ATH-########, native `<dialog>` CES pulse | `[ ]` Not started |
| Floating Widget | **Floating AI Chatbot Widget (`<athar-ai-widget>`)** | **Person 3 (Salma)** | Expandable chat panel (`shared/components/ai-widget/`), IME-safe Enter, citations | `[~]` Backend API ready |
| Card Studio | **LinkedIn Card Studio (`<linkedin-card-studio>`)** | **Person 1 (Hozayfah)** | Technical utility: Canvas SVG-to-PNG 1200x627 export engine | `[x]` Complete |
| `/admin` | **Staff Operations & Executive KPI Dashboard** | **Person 3 (Salma)** | Metric cards, active members, revenue, CES score | `[ ]` Not started |
| `/admin/applications`| **Member Applications Review & Status Triage Table**| **Person 3 (Salma)** | Paginated table, search & status filters, suspend action | `[ ]` Not started |
| `/admin/tiers` | **Membership Tier Pricing & Benefits Editor** | **Person 3 (Salma)** | Fee in SAR to halalas math, publish/archive toggle | `[ ]` Not started |
| `/admin/activities` | **Activity & Volunteer Manager + QR Check-In** | **Person 3 (Salma)** | Activity CRUD, camera/manual QR attendance scanner | `[ ]` Not started |
| `/admin/tickets` | **AI Support Ticket Triage & Resolution Table** | **Person 3 (Salma)** | Department filtering, Zero-PII question review | `[~]` Backend triage ready |
| `/admin/bylaws` | **Bylaws Knowledge Base Inspector & Reindexer** | **Person 3 (Salma)** | Vector index summary list, reindex trigger button | `[~]` Backend API ready |
| *All Pages* | **Arabic UX Copy Polish & QA Testing** | **Person 4 (Modi)** | `docs/COPY_GLOSSARY.md`, `docs/QA_REPORT.md` | `[ ]` Not started |

---

## 11-Day Marathon Timeline Overview

- [x] **Day 1–2**: Core AI Architecture & Semantic Router, Baseline Bylaws & Seed Data Draft
- [~] **Day 3–4**: Tap Payment Gateway & HMAC Webhook Security | Public Landing (`/tiers`) & Registration Wizard (`/register`)
- [ ] **Day 5–6**: Membership State Machine & Event Bus | Member Dashboard (`/member`) & Digital QR Badge
- [ ] **Day 7–8**: Staff KPI Dashboard (`/admin`) & Activities (`/admin/activities`) | Floating AI Chat Widget Polish
- [~] **Day 9**: LinkedIn Membership Card Studio (Technical SVG->PNG export) | AI Ticket Triage View (`/admin/tickets`)
- [ ] **Day 10**: Full Integration Test Suite, Single-Port Replit Bundle (`build-all.sh`), E2E QA Testing
- [ ] **Day 11**: Final Bug Fixes, Arabic Copy Polish, Production Handover

---

## Person 1: Hozayfah — Backend Core, Payments & Platform Architecture

> **Ownership**: `backend/src/main/java/sa/cx/athar/{config,service,event,model,repository}/`, `backend/src/main/resources/db/migration/`, `frontend/src/app/shared/components/linkedin-card-studio/`, root configs (`Dockerfile`, `docker-compose.yml`, `scripts/`, `AGENTS.md`).
> **Frontend Scope**: Purely technical/export backend utility (`linkedin-card-studio` SVG-to-PNG export engine). Zero frontend UI page design.

- [x] **Core AI Backend & Pluggable Skill System**:
  - [x] Implement extensible `Skill` interface (`getName()`, `execute()`) and `@RequiresRole` annotation
  - [x] Implement `AuthorizationChecker` for role validation (`ROLE_STAFF`, `ROLE_MEMBER`) resolving JDK proxies and target classes
  - [x] Implement `SkillDispatcher` to auto-discover Spring `Skill` beans, apply `PrivacyFilter` Zero-PII redaction, and handle fallback support tickets
  - [x] Port `MemberVerificationSkill` (deterministic certificate lookup, no LLM, Zero-PII)
  - [x] Port `StaffDraftMembershipSkill` (`ROLE_STAFF` gated tool calling with `ChatClient`)
  - [x] Port `BylawRagSkill` (vector search over markdown bylaws + 0.82 confidence threshold + citation formatter)
  - [x] Refactor `AiAssistantController` to delegate to `SkillDispatcher` with `ChatRateLimiter` quota protection
  - [x] Implement Cloud Model Semantic Router in `IntentClassifier` for dialect/slang understanding, low token cost, zero hallucinations, with seamless keyword offline fallback
  - [x] Port `SitemapRegistry` and `WorkflowRegistry` for deterministic guidance, multi-step lifecycle steps, and deep-links
  - [x] Port `ChatRateLimiter` sliding window limiter protecting AI chat endpoints
  - [x] Implement `ArchitectureIsolationTest` verifying Rule 1 (core packages never import `sa.cx.athar.ai.*` or `org.springframework.ai.*`)
  - [x] Add developer and teammate READMEs (`ai/README.md`, `skill/README.md`, `resources/ai/bylaws/README.md`)
  - [x] **Verification**: `./mvnw test` (41 tests passing including AI suite & isolation)

- [x] **Tap Payment Gateway & Webhook Security**:
  - [x] Create `V3__payment.sql` (`payment` table), `Payment` entity, and pessimistic-locked `PaymentRepository`
  - [x] Implement `TapClient` (`POST /v2/charges` + `GET /v2/charges/{id}`) and `TapProperties` fail-fast validation
  - [x] Implement `PaymentWebhookService` HMAC-SHA256 `hashstring` verification (`x_id...x_amount...x_currency...x_gateway_reference...x_payment_reference...x_status...x_created`) and redirect-return (`?tap_id=`) verification
  - [x] Implement idempotent charge application in `PaymentService` for `CAPTURED` (JOIN 365-day activation + `MemberJoinedEvent`; RENEW extension + `MemberRenewedEvent`) and amount/currency integrity checks
  - [x] Handle `FAILED` / `DECLINED` / `CANCELLED` / `ABANDONED` / `TIMEDOUT` / `RESTRICTED` / `VOID` webhook statuses gracefully (no PII in logs)
  - [x] Whitelist `/api/public/webhooks/payments` and `/api/public/payments/return` in `SecurityConfig` (CSRF exempt, signature/gateway-protected)
  - [x] Add offline mock payment toggle (`athar.payment.tap.mock-mode=true`) sharing the same `apply()` path
  - [x] **Verification**:
    - [x] Unit & MVC tests: `./mvnw -o test -Dtest='PaymentWebhookServiceTest,PaymentServiceTest,TapClientTest,TapSignatureTest,MembershipServiceTest,PaymentTest,TapPropertiesTest,PublicControllerWebhookTest'`
    - [x] Webhook curl simulation: `curl -X POST http://localhost:8080/api/public/webhooks/payments -H "hashstring: ..." -d '{"id":"chg_TS01A1234567","amount":150.00,"currency":"SAR","status":"CAPTURED","reference":{"gateway":"GW123","payment":"PAY456"},"transaction":{"created":"1763370000000"}}'`

- [x] **Membership State Machine, Event Bus & Scheduled Expiry**:
  - [x] Enforce state machine transitions in `Member.java` (`PENDING_PAYMENT` -> `ACTIVE` -> `EXPIRED` -> `SUSPENDED`)
  - [x] Wire `AtharEventBus` and domain events (`MemberJoinedEvent`, `MemberRenewedEvent`, `EventAttendedEvent`, `CesEvaluatedEvent`)
  - [x] Implement transactional gamification listener (`@EventListener`):
    - [x] Award `WELCOME` badge on first join
    - [x] Award `ACTIVE_PARTICIPANT` badge at 5+ attendances
    - [x] Award `VOLUNTEER` badge on volunteer activity
    - [x] Award `VOICE_OF_CUSTOMER` badge (+5 points) on CES survey submission
  - [x] Implement post-commit KPI cache eviction (`@TransactionalEventListener(fallbackExecution = true)`) in `KpiService`
  - [x] Implement Spring `@Scheduled` midnight cron job (`0 0 0 * * ?`, `Asia/Riyadh`) in `MembershipService` to auto-expire memberships
  - [x] **Verification**: `./mvnw test -Dtest=MemberStateMachineTest,AtharEventListenerTest,MembershipServiceTest`

- [x] **LinkedIn Membership Card Studio (Technical SVG-to-PNG Export Engine)**:
  - [x] Build Angular technical component `linkedin-card-studio` receiving member certificate data
  - [x] Render vector SVG card layout (1200x627 px) with photo background + emerald/gold fallback gradient, member name, tier badge, QR code, and `ATH-########`
  - [x] Implement client-side Canvas rasterizer (converts SVG DOM node to 1200x627 PNG blob)
  - [x] Provide download trigger (`athar-membership-card.png`) and Web Share API integration
  - [~] **Verification**: `CI=true npx ng build`, unit tests, and 1200x627 SVG+BG composite QR decode verified; live browser check still pending Chrome remote debugging (`/home/hoz/.config/google-chrome/DevToolsActivePort` not present; enable at `chrome://inspect/#remote-debugging`)

- [~] **Full Integration Test Suite & Production Packaging**:
  - [x] Write unit and slice tests (`ArchitectureIsolationTest`, `SkillDispatcherTest`, `IntentClassifierTest`, `MemberStateMachineTest`, `OwaspSecurityTest`, `MembershipExpiryIntegrationTest` — 269 tests passing across 32 test classes)
  - [x] Write `@WebMvcTest` slice tests for remaining controllers (`PublicControllerTest`, `MemberControllerTest`, `AdminControllerTest`, `ActivityControllerTest`)
  - [x] Verify `-Dathar.ai.enabled=false` conditional compilation and boot
  - [x] Verify `scripts/build-all.sh` builds Angular and packages single-port jar (verified + booted `athar-0.0.1-SNAPSHOT.jar` on `:8080` after fixing `spring.ai.openai.api-key` in `application.yml`)
  - [ ] Verify Docker Compose stack (`docker compose up --build`) (optional — Docker not installed locally; Replit deploys via `scripts/build-all.sh` JAR and local dev uses native `pg_ctl` via `scripts/run-local.sh`)
  - [x] **Verification**: Run `cd backend && ./mvnw clean test` (269 passing) and from project root `bash scripts/build-all.sh`

---

## Person 2: Lamya — Public & Member Frontend Pages (`/tiers`, `/register`, `/login`, `/member`)

> **Ownership**: `frontend/src/app/features/public/`, `frontend/src/app/features/member/`, `frontend/src/app/core/`.
> **Frontend Scope**: All public-facing and authenticated member portal pages in Angular 22 Signals, Tailwind v4 logical RTL layout, and modern web standards.

- [ ] **Page 1: Public Landing & Membership Tier Comparison (`/` and `/tiers`)**:
  - [ ] Fetch published tiers from `GET /api/public/tiers` using Angular Signals
  - [ ] Build responsive pricing cards displaying SAR fee (`annualFeeHalalas / 100`) and parsed benefit bullets
  - [ ] Build desktop feature comparison matrix comparing voting rights, event access, and discounts
  - [ ] Enforce Tailwind v4 logical utilities (`ms-*`, `me-*`, `text-start`, `text-end`) and RTL layout
  - [ ] Add direct onboarding CTA buttons linking to `/register?tier=<code\>`
  - [ ] **Verification**: `CI=true npx ng build` and mobile viewport testing (375px to 1440px)

- [ ] **Page 2: Registration Wizard & Session Authentication (`/register` and `/login`)**:
  - [ ] Build 3-step registration wizard with Signals (`/register`):
    - [ ] Step 1: Personal info (Name Ar/En, Email, Phone, National ID/Iqama)
    - [ ] Step 2: Selected tier review & membership type selection
    - [ ] Step 3: Payment confirmation / Tap hosted checkout redirect via `checkoutUrl` (mock auto-confirm if `null`)
  - [ ] Implement accessible forms:
    - [ ] Group choices with `<fieldset>` and `<legend>`
    - [ ] Format hints positioned above inputs
    - [ ] Style errors via `:is(:user-invalid, .user-invalid-fallback)`
    - [ ] Correct autocomplete attributes (`name`, `email`, `tel`, `new-password`)
  - [ ] Connect `POST /api/public/onboarding` to register applicant in `PENDING_PAYMENT`
  - [ ] Build Login / Logout interface (`/login`) calling `POST /api/auth/login` (session cookie + CSRF priming via `GET /api/auth/me`)
  - [ ] Implement `authGuard` and `roleGuard` for route protection
  - [ ] **Verification**: Complete registration flow and verify authenticated session cookie in browser

- [ ] **Page 3: Member Profile Dashboard, Digital QR Badge & CES Pulse (`/member`)**:
  - [ ] Fetch profile via `GET /api/member/me` into Signals
  - [ ] Display digital membership badge with active/expired status and Riyadh-formatted expiry date
  - [ ] Display gamification statistics: total points and earned badges (`WELCOME`, `VOLUNTEER`, etc.)
  - [ ] Render digital QR code encoding canonical membership number ATH-######## (shared payload format for staff event check-in and conversational AI verification)
  - [ ] Embed `<linkedin-card-studio>` button for certificate export
  - [ ] Add 1-click renewal button calling `POST /api/member/renew`
  - [ ] Implement native `<dialog #cesModal closedby="any">` for CES 1–7 pulse:
    - [ ] Rating scale from 1 (صعب جداً) to 7 (سهل جداً)
    - [ ] Submit to `POST /api/member/ces` and display `+5` points celebration toast
  - [ ] **Verification**: Log in as `member@athar.cx.sa`, check badge, trigger renewal, submit CES survey

---

## Person 3: Salma — Staff Admin Operations Frontend Pages, AI Widget & Back-Office (`/admin/**`)

> **Ownership**: `frontend/src/app/features/admin/`, `frontend/src/app/shared/components/ai-widget/`, `backend/src/main/java/sa/cx/athar/controller/{AdminController,ActivityController}.java`, `backend/src/main/java/sa/cx/athar/ai/`.
> **Frontend Scope**: All staff and operations admin dashboard pages (`/admin`, `/admin/applications`, `/admin/tiers`, `/admin/activities`, `/admin/tickets`, `/admin/bylaws`) plus the floating AI chatbot widget (`frontend/src/app/shared/components/ai-widget/`).

- [ ] **Page 1: Staff Operations & Executive KPI Dashboard (`/admin`)**:
  - [ ] Implement `GET /api/admin/kpis` backend endpoint (guarded with `ROLE_STAFF`)
  - [ ] In-memory atomic cached metrics: active/expired members, total revenue in SAR, CES average score, attendance counts
  - [ ] Build Angular Admin Dashboard view (`/admin`) with responsive KPI cards and trend indicators
  - [ ] Protect all `/admin/**` routes with `roleGuard` requiring `ROLE_STAFF`
  - [ ] **Verification**: `cd backend && ./mvnw test -Dtest=AdminControllerTest,KpiServiceTest` and test route guard in browser

- [ ] **Page 2: Member Applications Table & Tier Configuration Editor (`/admin/applications` & `/admin/tiers`)**:
  - [ ] Applications Table view (`/admin/applications` via `GET /api/admin/applications?page=0&size=20`):
    - [ ] Search and filter applications by status (`PENDING_PAYMENT`, `ACTIVE`, `EXPIRED`, `SUSPENDED`)
    - [ ] Member action buttons: suspend account, approve offline bank transfer
  - [ ] Tier Configuration Editor view (`/admin/tiers` via `GET /api/admin/tiers`, `PUT /api/admin/tiers/{id}`):
    - [ ] Edit fee in SAR, Arabic/English names, and benefits markdown
    - [ ] Toggle status (`DRAFT`, `PUBLISHED`, `ARCHIVED`) and visibility (`PUBLIC`, `PRIVATE`)
  - [ ] **Verification**: Edit tier fee, verify public tier comparison updates immediately; suspend member, verify login blocked

- [ ] **Page 3: Activity & Volunteer Management + QR Attendance Check-In (`/admin/activities`)**:
  - [ ] CRUD interface for association activities (`/admin/activities` via `GET /api/activities`, `POST /api/admin/activities`)
  - [ ] Fields: `titleAr`, `type` (`EVENT`, `WORKSHOP`, `VOLUNTEER`), `startsAt`, `points`
  - [ ] Rapid attendance check-in endpoint (`POST /api/admin/activities/{id}/attendance` with `membershipNumber`)
  - [ ] Idempotent check-in logic: award points once, emit `EventAttendedEvent`
  - [ ] Build camera QR scanner and manual check-in form for staff
  - [ ] **Verification**: Check in `ATH-00001001` to an activity; verify points increment in member profile

- [~] **Page 4: AI Support Ticket Triage & Bylaws Management View (`/admin/tickets` & `/admin/bylaws`)**:
  - [~] Support tickets triage:
    - [x] Backend ticket triage and fallback ticket creation (`HandoffTicketService`)
    - [ ] Support tickets table UI view (`/admin/tickets` via `GET /api/admin/tickets`):
      - [ ] Filter by department (`MEMBERSHIP`, `FINANCE`, `EVENTS`, `LEGAL`) and status (`OPEN`, `CLOSED`)
      - [ ] View redacted questions submitted via AI fallback
      - [ ] Status toggle action (resolve / close ticket)
  - [~] Bylaws Knowledge Base Management:
    - [x] Backend inspection endpoint `GET /api/ai/admin/bylaws` and article counts
    - [x] Backend 1-click reindex endpoint `POST /api/ai/admin/bylaws/reindex` with 202 status
    - [ ] Bylaws Index Manager UI view (`/admin/bylaws`):
      - [ ] Inspect indexed bylaws list and article counts
      - [ ] 1-click reindex trigger button with loading state
  - [ ] **Verification**: Submit unanswerable question to AI -> verify ticket appears on admin table; click reindex -> verify 202 response

- [~] **Component 5: Floating AI Chatbot Widget (`<athar-ai-widget>`)**:
  - [x] Backend AI Chat endpoint `POST /api/ai/chat` with Zero-PII redaction, rate limiting, and semantic routing
  - [ ] Polish floating widget pill in bottom-end corner (`fixed bottom-5 end-5 z-40`)
  - [ ] Accessible expandable panel with `aria-live="polite"`
  - [ ] Message stream UI: user bubble (`bg-emerald-50`) vs assistant bubble (`bg-slate-100`), citation chips, ticket handoff banner
  - [ ] Implement IME-safe Enter-to-submit keyboard handler (prevents premature submit during Arabic IME)
  - [ ] **Verification**: Ask bylaw question -> citations render; ask unverified question -> ticket handoff alert renders

---

## Person 4: Modi — Bylaws Knowledge Base, Prompt Engineering & Platform QA

> **Ownership**: `backend/src/main/resources/ai/{bylaws,prompts}/`, `scripts/seed-data.sh`, `docs/`.
> **Frontend Scope**: Zero code writing. Review Arabic copy, typography, and tone across all frontend views, maintain seed demo data, and run end-to-end QA.

- [~] **Association Bylaws & Policy Markdown Authoring**:
  - [x] Bylaw document loader & article parser with markdown heading conventions (`# <Title>` and `## المادة N: <العنوان>`)
  - [~] Baseline `membership-bylaw.md` (articles drafted, ready for expansion with 30-day grace period and termination)
  - [~] Baseline `volunteer-policy.md` (volunteer hours, badge thresholds drafted)
  - [ ] Author `code-of-conduct.md`: professional ethics, disciplinary actions, and complaint escalations
  - [x] **Verification**: Run `cd backend && ./mvnw test -Dtest=BylawDocumentLoaderTest` (Passes)

- [~] **AI System Prompt Tuning & Arabic UX Copy Glossary**:
  - [~] Tune `rag-system-ar.st`:
    - [x] Formal-simplified Arabic voice (فصحى مبسطة) baseline in place
    - [x] Mandatory citation format: `[المصدر: <اسم اللائحة> - <المادة>]`
    - [x] Strict prohibition against hallucinating unstated policies
    - [x] `{context}` placeholder intact (StringTemplate syntax)
  - [x] Tune `staff-command-ar.st` for high-accuracy tier parameter extraction
  - [ ] Create `docs/COPY_GLOSSARY.md` establishing standardized vocabulary across all frontend pages:
    - [ ] "عضوية منتسب", "عضوية سفير", "عضوية شريك"
    - [ ] "مؤشر جهد العميل (CES)"
    - [ ] "نقاط الأثر", "شارات العضوية"
  - [ ] **Verification**: Test 20 real-world member questions through chatbot, verify all citations are grounded and accurate

- [ ] **Comprehensive Demo Seed Data Script**:
  - [ ] Maintain `scripts/seed-data.sh` with realistic, rich test records:
    - [ ] Default membership tiers (Associate: 300 SAR, Ambassador: 1,200 SAR, Partner: 5,000 SAR)
    - [ ] Default users: Staff (`staff@athar.cx.sa`) and Member (`member@athar.cx.sa`)
    - [ ] 10+ realistic member records with varied statuses, points, and badges
    - [ ] Sample activities (CX Summit 2026, Journey Mapping Workshop, Volunteer Drive) with attendance records
    - [ ] Sample CES survey responses and open support tickets across all 4 departments
  - [ ] **Verification**: Run `bash scripts/seed-data.sh` on fresh database; verify error-free execution and populated dashboards

- [ ] **End-to-End QA Testing & Defect Tracking**:
  - [ ] Execute comprehensive exploratory testing across all user personas:
    - [ ] Public pages: tier comparison, registration wizard, mock payment
    - [ ] Member pages: login, dashboard metrics, card download, renewal, CES pulse
    - [ ] Staff pages: KPI dashboard, tier editing, activity attendance check-in, ticket triage
    - [x] AI guardrail verification: PII redaction (IBAN, phone, national ID, email), role gates, low-confidence ticket creation, rate limiting (Verified via unit test suite)
  - [ ] Document defects with reproduction steps in `docs/QA_REPORT.md`
  - [ ] Verify bug fixes and issue final delivery sign-off
  - [ ] **Verification**: Deliver signed-off `docs/QA_REPORT.md` with zero blocking bugs

---

## Master Success Criteria (11-Day Marathon)

- [x] AI Core, Cloud Semantic Router, and modular skill system compiling and passing tests (`SkillDispatcherTest`, `AuthorizationCheckerTest`).
- [x] Strict architectural isolation verified (`ArchitectureIsolationTest` passes, core packages never import AI).
- [x] Targeted PII redaction active across conversational AI inputs before reaching LLM, logs, or support tickets (masks IBAN, National ID, Phone, and Email, and short-circuits ATH-########; personal names are retained for dialogue context per AGENTS.md, verified via PrivacyFilterTest). Persisted member registration data retains required email and phone for authentication and notifications.
- [x] Rate limiting protection active on AI endpoints (`ChatRateLimiterTest`).
- [x] AI assistant responds with grounded bylaw citations and cleanly opens tickets on low confidence (`BylawRagSkillTest`).
- [ ] Tap payment webhook securely verifies HMAC signatures and idempotently activates memberships.
- [ ] Membership lifecycle state machine correctly transitions states, awards points/badges, and auto-expires memberships.
- [ ] Public pages (`/tiers`, `/register`, `/login`) built by Lamya with accessible form validation.
- [ ] Member dashboard (`/member`) built by Lamya with digital QR badge and native `<dialog>` CES pulse modal.
- [x] LinkedIn membership card studio technical export (SVG -> 1200x627 PNG) built by Hozayfah.
- [ ] Staff admin pages (`/admin/**`) built by Salma with real-time KPIs, application triage, and QR attendance check-in.
- [ ] Platform packages into a single-port Replit runnable JAR (`bash scripts/build-all.sh`) with 100% test pass rate.
