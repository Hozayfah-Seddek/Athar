# CXA Hackathon Problem Statement Audit & Gap Analysis

**Project**: Athar (أثر) — Saudi Customer Experience Association Platform  
**Target Date**: November 28, 2026  
**Evaluation Baseline**: Official CXA Problem Statement ("توضيح مشاكل الجمعية")  
**Verdict Scale**:  
1. `[SOLVED END-TO-END]` — Fully implemented across database, backend logic/endpoints, and frontend UI.
2. `[PARTIALLY IMPLEMENTED / ROADMAP IN PROGRESS]` — Explicitly tracked in `ROADMAP.md` / `TASKS.md` and currently assigned to a teammate submitting today.
3. `[PARTIALLY IMPLEMENTED / SCHEMA-ONLY]` — Pre-provisioned in database schema (e.g. Flyway V3 tables), but not tracked as an active task in `ROADMAP.md`.
4. `[NOT IMPLEMENTED]` — No code, schema, or roadmap coverage exists today.

---

## 1. Executive Summary: Unified Single Platform Solving Both Tracks

Per official alignment with the Hackathon Committee, **Athar solves Track 1 (AI Member Experience & Guidance) and Track 2 (Digital Operations & Core Membership Management) jointly in one unified, production-ready platform**. 

**All AI features are active and enabled by default (`ATHAR_AI_ENABLED=true`)**, fully wired to the floating `<athar-ai-widget>` and backend services. The architectural decoupling between Track 1 and Track 2 is an **enterprise fault-tolerance safeguard** (`@ConditionalOnAiEnabled`): it guarantees that if third-party LLM APIs experience external downtime or rate limits, the core association CRM (membership registration, payment webhooks, event check-in, and staff portal) never crashes.

```
                  Unified Athar Platform (Solving Both Tracks Jointly)
                            Single-Port (:8080) / Replit Ready
             ┌─────────────────────────────────────────────────────────────┐
             │                   Athar Unified Engine                      │
             ├──────────────────────────────┬──────────────────────────────┤
             │      Track 1 (ACTIVE)        │      Track 2 (ACTIVE)        │
             │   AI Member Services &       │    Digital Operations &      │
             │     Grounded Guidance        │     Core Association CRM     │
             ├──────────────────────────────┼──────────────────────────────┤
             │ • Floating `<athar-ai-widget>`│ • Membership Lifecycle & Tiers│
             │ • SkillDispatcher & Bylaw RAG│ • Tap Payment Gateway Hook   │
             │ • Zero-PII PrivacyFilter     │ • Activity Check-in (HMAC QR)│
             │ • Semantic Intent Classifier │ • Real-time KPI Snapshot     │
             │ • Public Certificate Verify  │ • Staff Operations Portal    │
             │ • Auto-triage to Support Desk│ • 30-Day Auto-Grace/Expiry   │
             └──────────────────────────────┴──────────────────────────────┘
```

---

## 2. Structured Audit & Gap-Analysis Table

*Sorted strictly by implementation readiness: `[SOLVED END-TO-END]` first, followed by `[PARTIALLY IMPLEMENTED / ROADMAP IN PROGRESS]`, and finally `[NOT IMPLEMENTED]`.*

| Domain / Requirement | File Path & Codebase Evidence | Status | Technical Audit Notes | Quick-Win / Ease of Completion Note |
|---|---|---|---|---|
| **Track 1:** AI agent guiding members to verified services & actions | `sa.cx.athar.ai.*`<br>`/api/ai/chat`<br>`<athar-ai-widget>` | **[SOLVED END-TO-END]** | Routes user queries via `SkillDispatcher` to `BylawRagSkill`, `SitemapRegistry`, and `WorkflowRegistry`. | Complete. Live in floating chat widget. |
| **Track 2:** Core system handling membership lifecycle, fees, renewal, KPIs | `MembershipService.java`<br>`AdminController.java`<br>`/api/admin/kpis` | **[SOLVED END-TO-END]** | Core backend is strictly decoupled from AI beans. Real-time cached KPIs (`KpiService`) and automated scheduled renewal/expiration. | Complete. Enforced via `ArchitectureIsolationTest`. |
| **Replit Integration & Handover Documentation** | `docs/REPLIT_HANDOVER.md`<br>`docs/CXA_INTEGRATION_READINESS.md`<br>`.replit`, `scripts/build-all.sh` | **[SOLVED END-TO-END]** | One-click single-port run (`:8080`), turnkey dependency matrix for Tap/OpenAI/SMS, and pre-drafted handover email. | Complete. Zero-dev handover manual ready for staff. |
| **Tier Transparency & Comparison (Individual vs. Company Split)** | `TierComparisonComponent`<br>`/tiers`, `/api/public/tiers` | **[SOLVED END-TO-END]** | Live public tier comparison split into Individual (`AFFILIATE`, `AMBASSADOR`) and Company (`SUPPORTER`) tracks by `audience`, showing fees in SAR. | Complete. Frontend component & admin editor active. |
| **Application Submission & Review Gate** | `RegistrationWizardComponent`<br>`MembershipService.onboard`<br>`/api/public/onboarding` | **[SOLVED END-TO-END]** | 3-step wizard filters tiers by account type, validates Saudi national ID & phone, and creates applicants in `PENDING_REVIEW` before payment. | Complete. Generates canonical `ATH-########`. |
| **Staff Review / Approval Gate Before Activation** | `MembershipService.approve/reject`<br>`Member.Status` (`PENDING_REVIEW`, `REJECTED`)<br>`AdminApplicationsComponent` | **[SOLVED END-TO-END]** | Staff approve (`PENDING_REVIEW` -> `PENDING_PAYMENT`, or `ACTIVE` if 0 SAR) or reject (`REJECTED`, login disabled) before payment via Tap. | Complete. Exposed in `/admin/applications` and `/admin` KPIs. |
| **Member Expertise Profile & Directory (PDPL Toggles)** | `MemberProfile.java`<br>`/directory`, `/directory/me`<br>`/api/public/directory`, `/api/member/profile` | **[SOLVED END-TO-END]** | Maps V3 `member_profile` with explicit `show_in_directory` opt-in, bio, specialties, and speaker availability; Zero-PII public projection. | Complete. Filterable directory & member editor live. |
| **Ticket Assignee & Audit Trail** | `support_ticket.assigned_to`<br>`AdminController.staff`<br>`AdminTicketsComponent` | **[SOLVED END-TO-END]** | Staff can assign/unassign support tickets to `STAFF` members via `/admin/tickets` with role validation; `athar_ai.agent_audit_log` remains pre-provisioned in V3. | Complete. Staff owner badge & dialog selector live. |
| **Expiration, Renewal & Grace Period** | `MembershipService.expireOverdue`<br>`MemberController.renew`<br>`Member.GRACE_WINDOW` (30 days) | **[SOLVED END-TO-END]** | Cron job `@Scheduled(cron = "0 0 0 * * ?", zone = "Asia/Riyadh")` transitions expired memberships after a 30-day grace period. | Complete. Self-service renewal via `/api/member/renew`. |
| **Events, Workshops & Attendance Check-in** | `ActivityController.java`<br>`MemberCheckInComponent`<br>`AdminActivitiesComponent` | **[SOLVED END-TO-END]** | Supports `EVENT`, `WORKSHOP`, `VOLUNTEER`. Includes time-rotating QR check-in (`HMAC-SHA256`) and points accrual. | Complete. Both camera QR scanner and manual fallback. |
| **Consent Flags & Communication Preferences** | `member.newsletter_opt_in`<br>`member.agreed_privacy`<br>`member.agreed_terms` | **[SOLVED END-TO-END]** | Captured during registration, validated on the backend, and stored with the member record. | Complete. Stored in `member` table. |
| **Staff KPI Dashboard & Executive Metrics** | `AdminOverviewComponent`<br>`KpiService.java`<br>`/api/admin/kpis` | **[SOLVED END-TO-END]** | Real-time counts of active/pending/expired/suspended members, revenue in halalas, attendance stats, and department ticket load. | Complete. In-memory atomic cache with auto-eviction. |
| **Staff Member Registry & Status Operations** | `AdminApplicationsComponent`<br>`AdminTiersComponent`<br>`AdminTicketsComponent` | **[SOLVED END-TO-END]** | Search by name/email/number, suspend/reinstate actions, tier price & visibility management, and ticket triage. | Complete. Staff portal covers core lifecycle. |
| **Grounded Bylaws RAG & Ticket Escalation** | `BylawRagSkill`<br>`SemanticSearchService`<br>`HandoffTicketService` | **[SOLVED END-TO-END]** | Retrieves exact articles from markdown bylaws with source citations. Tickets auto-escalate if confidence < 0.82. | Complete. Offline fallback + vector store support. |
| **Zero-PII Gatekeeper** | `PrivacyFilter.java`<br>`NoteRedactor.java` | **[SOLVED END-TO-END]** | Automatically strips Saudi phone numbers, national IDs, emails, and IBANs before input reaches LLM, tickets, or logs. | Complete. Verified against Saudi national ID & phone regex. |
| **Verification by Membership Number (`ATH-########`)** | `MemberVerificationSkill`<br>`MemberVerificationTool` | **[SOLVED END-TO-END]** | Deterministic database lookup returning only public certificate details (tier, status, expiration date). | Complete. Zero PII returned to public inquiries. |
| **Member Profile Dashboard (`/member`)** | `MemberDashboardComponent`<br>`ROADMAP.md` (Person 2)<br>`/api/member/me` | **[PARTIALLY IMPLEMENTED / ROADMAP IN PROGRESS]** | Backend API `/api/member/me` is 100% complete. Frontend dashboard (`/member`) is tracked on `ROADMAP.md` (Person 2 submitting today). | **Very Easy / Quick**: Needs `PENDING_REVIEW` banner, `PENDING_PAYMENT` pay button (`POST /api/member/renew`), and `/directory/me` link (see `docs/HANDOFF_QUICK_WINS.md`). |
| **Member Services & Mentorship Booking** | `V3__cxa_domain_extensions.sql` (`member_service`, `mentorship_booking`) | **[PARTIALLY IMPLEMENTED / SCHEMA-ONLY]** | Schema tables provisioned in Flyway V3 migration; awaiting service/controller wiring. Not in core roadmap. | **Moderate**: Schema exists; can add simple listing & booking endpoints if prioritized. |
| **Mobile Ownership Verification Rule** | `MemberVerificationTool`<br>`member.is_mobile_verified` | **[PARTIALLY IMPLEMENTED / SCHEMA-ONLY]** | Chat assistant deliberately blocks querying by phone alone (*"phone number alone does not prove identity"*). `is_mobile_verified` flag exists in DB. | **Quick Clarification**: In pitch, highlight that personal status retrieval requires authenticated session login (`/api/member/me`), directly honoring this rule. |
| **News & Public Editorial Content** | — | **[NOT IMPLEMENTED]** | No dedicated news/article entity or view. Association guidance is currently handled via Bylaws RAG. | **Workaround**: Can serve news/announcements via markdown files indexed by the RAG assistant or a lightweight banner. |
| **Referral Tracking & Rewards** | — | **[NOT IMPLEMENTED]** | Points are awarded solely through activity attendance and CES pulse (+5 pts); no member referral code engine. | **Future Scope**: Defer to post-hackathon; gamification points already demonstrate reward mechanics. |

---

## 3. Top 3 Quick Wins Before November 28

1. **Staff Review & Approval Gate (Domain A)**
   - **What to do**: Add `PENDING_REVIEW` to `Member.Status`. In `MembershipService.onboard`, transition applications requiring review to `PENDING_REVIEW` before payment.
   - **Frontend**: Add "Approve" / "Reject" action buttons in `admin-applications.component.ts`.
   - **Ease of Completion**: **High (approx. 30-45 mins)** — Backend entity and admin table already handle status transitions (`suspend`/`reinstate`).

2. **Public Member Directory & PDPL Toggles (Domain B)**
   - **What to do**: Map the existing `member_profile` table (Flyway V3) to a JPA Entity and expose `GET /api/public/directory` (filtering by `show_in_directory = true`).
   - **Frontend**: Add a simple `/directory` page with specialty badges and privacy toggles in the member dashboard.
   - **Ease of Completion**: **High (approx. 45-60 mins)** — Database table, indexes, and privacy columns already exist in `V3__cxa_domain_extensions.sql`.

3. **Ticket Staff Assignee Dropdown (Domain C)**
   - **What to do**: Add an optional `assigned_to` (`UUID`) column to `support_ticket` and expose it in `TicketRowDTO`.
   - **Frontend**: Add a staff assignee dropdown in `admin-tickets.component.ts`.
   - **Ease of Completion**: **High (approx. 20-30 mins)** — `support_ticket` table and triage modal are already built and tested.

---

## 4. Pitch & Handover Talking Points

- **Architectural Resilience (Dual-Track Isolation)**: Track 1 (AI) and Track 2 (Core CRM) are cleanly decoupled. If external LLM APIs experience downtime, core member registration, payments, QR check-in, and administrative workflows continue operating without interruption.
- **Saudi PDPL Compliance & Zero-PII by Design**: Athar enforces proactive privacy redaction at the gateway layer. The public verification tool exposes only public certificate validity (`ATH-########`), preventing identity harvesting through phone numbers or national IDs.
- **Production-Ready Operations**: Built with integer halala precision (avoiding floating-point accounting drift), verified Tap Payments webhooks with HMAC-SHA256 signatures, and an automated background state machine managing 30-day grace periods and expirations.
