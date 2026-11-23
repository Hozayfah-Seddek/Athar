# Athar (أثر) Team Tasks

Task split and directory ownership across the 3 teammates. For detailed subtasks, touched files, and verification commands, see [ROADMAP.md](../ROADMAP.md).

> **AI Workflow Rule**: Whenever you prompt your AI coding assistant (Antigravity, Cursor, Claude Code, etc.), tell it which person you are (`Person 1: Hozayfah`, `Person 2: Salma`, or `Person 3: Modi`). The repo's `AGENTS.md` instructs the AI to stay inside your owned directories.

---

## Section 1 — Person 1: Hozayfah

**Owned Directories**:
- `backend/src/main/java/sa/cx/athar/{config,service,event,model,repository}/`
- `backend/src/main/resources/db/migration/`
- `frontend/src/app/core/` (`models`, `services`, `guards`, `interceptors`)
- `frontend/src/app/features/public/{registration-wizard,login}/`
- `frontend/src/app/shared/components/linkedin-card-studio/`
- `scripts/`, `Dockerfile`, `docker-compose.yml`, `.replit`, `replit.nix`, `AGENTS.md`

### Tasks
- [x] Implement and verify the Tap payment gateway & webhook security
- [x] Set up and maintain the core AI backend & RAG pipeline for the team to use
- [x] Build and polish the LinkedIn membership card studio (SVG to PNG export)
- [x] Handle the membership state machine, event bus, and scheduled expiry
- [x] Build the registration onboarding wizard (`/register`) and session login (`/login`)
- [x] Write backend & integration tests *(304 tests passing, ArchitectureIsolationTest verified)*

**Copy-Paste AI Prompt (Person 1)**:
> "I am Person 1 (Hozayfah). Following `AGENTS.md` and `backend/AGENTS.md`, help me implement/verify [task above] inside my owned directories and verify with `./mvnw test`."

---

## Section 2 — Person 2: Salma

**Owned Directories**:
- `frontend/src/app/features/admin/` (`overview`, `applications`, `tiers`, `activities`, `tickets`, `bylaws`)
- `frontend/src/app/features/public/tier-comparison/`
- `frontend/src/app/features/member/` (`member-dashboard`, `checkin`)
- `frontend/src/app/shared/components/ai-widget/`
- `backend/src/main/java/sa/cx/athar/ai/`
- `backend/src/main/java/sa/cx/athar/controller/{AdminController,ActivityController}.java`

### Tasks
- [ ] Build the public landing & membership tier comparison page (`/tiers`)
- [ ] Build the member profile dashboard, digital QR badge, and CES 1–7 pulse popup (`/member`)
- [x] Build the staff/admin operations dashboard (KPIs, applications table, tier editor)
- [x] Build event & volunteer activity management and QR attendance check-in
- [x] Build the AI support ticket triage view and bylaw reindex controls
- [x] Wire frontend services and route guards with backend admin & AI endpoints
- [x] Build and polish the floating AI chatbot widget UI and chat experience

**Copy-Paste AI Prompt (Person 2)**:
> "I am Person 2 (Salma). Following `AGENTS.md` and `frontend/AGENTS.md`, help me implement [task above] inside my owned admin/AI directories and keep `@ConditionalOnAiEnabled` intact."

---

## Section 3 — Person 3: Modi

**Owned Directories**:
- `backend/src/main/resources/ai/bylaws/`
- `backend/src/main/resources/ai/prompts/`
- `scripts/seed-data.sh`
- `docs/` (QA test reports & copy glossary)

### Tasks
- [x] Write and structure the association bylaws & policies in Markdown for the AI assistant *(membership-bylaw.md, volunteer-policy.md, and updated 8-article CXA draft code-of-conduct.md indexed & verified via BylawDocumentLoaderTest; cxa.sa tier fees synced in V6__sync_cxa_tier_fees.sql)*
- [~] Tune and test AI system prompts and Arabic UX copy across the platform *(rag-system-ar.st and staff-command-ar.st tuned & verified; COPY_GLOSSARY.md and 20-question chatbot pass remaining)*
- [ ] Create and maintain realistic demo seed data (`scripts/seed-data.sh`)
- [~] Run end-to-end QA testing across all user/staff flows and document bugs *(AI guardrail tests verified)*

**Copy-Paste AI Prompt (Person 3)**:
> "I am Person 3 (Modi). Read `backend/src/main/resources/ai/prompts/README.md` first, then help me update the bylaw Markdown files, prompts, seed data, or QA checklist without editing Java/TypeScript code."
