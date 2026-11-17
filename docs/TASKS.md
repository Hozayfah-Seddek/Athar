# Athar (أثر) Team Tasks

Task split and directory ownership across the 4 teammates. For detailed subtasks, touched files, and verification commands, see [ROADMAP.md](../ROADMAP.md).

> **AI Workflow Rule**: Whenever you prompt your AI coding assistant (Antigravity, Cursor, Claude Code, etc.), tell it which person you are (`Person 1: Hozayfah`, `Person 2: Lamya`, `Person 3: Salma`, or `Person 4: Modi`). The repo's `AGENTS.md` instructs the AI to stay inside your owned directories.

---

## Section 1 — Person 1: Hozayfah

**Owned Directories**:
- `backend/src/main/java/sa/cx/athar/{config,service,event,model,repository}/`
- `backend/src/main/resources/db/migration/`
- `frontend/src/app/shared/components/linkedin-card-studio/`
- `scripts/`, `Dockerfile`, `docker-compose.yml`, `.replit`, `replit.nix`, `AGENTS.md`

### Tasks
- [ ] Implement and verify the Tap payment gateway & webhook security
- [x] Set up and maintain the core AI backend & RAG pipeline for the team to use
- [ ] Build and polish the LinkedIn membership card studio (SVG to PNG export)
- [ ] Handle the membership state machine, event bus, and scheduled expiry
- [~] Write backend & integration tests *(41 tests passing, ArchitectureIsolationTest verified)*

**Copy-Paste AI Prompt (Person 1)**:
> "I am Person 1 (Hozayfah). Following `AGENTS.md` and `backend/AGENTS.md`, help me implement/verify [task above] inside my owned directories and verify with `./mvnw test`."

---

## Section 2 — Person 2: Lamya

**Owned Directories**:
- `frontend/src/app/features/public/` (`tier-comparison`, `registration-wizard`, `login`)
- `frontend/src/app/features/member/` (`member-dashboard`)
- `frontend/src/app/core/` (`models`, `services`, `guards`, `interceptors`)

### Tasks
- [ ] Design and build the public landing & tier comparison page
- [ ] Design and build the registration wizard and login pages
- [ ] Design and build the member profile dashboard, QR badge, and CES 1–7 survey popup

**Copy-Paste AI Prompt (Person 2)**:
> "I am Person 2 (Lamya). Read `frontend/AGENTS.md` first, then help me build/update [task above] inside my owned frontend directories using Angular 22 signals and Tailwind logical classes."

---

## Section 3 — Person 3: Salma

**Owned Directories**:
- `frontend/src/app/features/admin/` (`admin-dashboard`)
- `frontend/src/app/shared/components/ai-widget/`
- `backend/src/main/java/sa/cx/athar/ai/`
- `backend/src/main/java/sa/cx/athar/controller/{AdminController,ActivityController}.java`

### Tasks
- [ ] Build the staff/admin operations dashboard (KPIs, applications table, tier editor)
- [ ] Build event & volunteer activity management and QR attendance check-in
- [~] Build the AI support ticket triage view and bylaw reindex controls *(Backend `/api/ai/admin/bylaws`, reindex, and ticket triage ready; frontend view pending)*
- [~] Wire frontend services and route guards with backend admin & AI endpoints *(AI backend endpoints ready and secured)*
- [~] Build and polish the floating AI chatbot widget UI and chat experience *(Backend chat API with Zero-PII, rate limiter, and semantic router ready)*

**Copy-Paste AI Prompt (Person 3)**:
> "I am Person 3 (Salma). Following `AGENTS.md` and `frontend/AGENTS.md`, help me implement [task above] inside my owned admin/AI directories and keep `@ConditionalOnAiEnabled` intact."

---

## Section 4 — Person 4: Modi

**Owned Directories**:
- `backend/src/main/resources/ai/bylaws/`
- `backend/src/main/resources/ai/prompts/`
- `scripts/seed-data.sh`
- `docs/` (QA test reports & copy glossary)

### Tasks
- [~] Write and structure the association bylaws & policies in Markdown for the AI assistant *(Baseline bylaws drafted, markdown loader and parser verified)*
- [~] Tune and test AI system prompts and Arabic UX copy across the platform *(Baseline prompts and citation constraints in place)*
- [ ] Create and maintain realistic demo seed data (`scripts/seed-data.sh`)
- [~] Run end-to-end QA testing across all user/staff flows and document bugs *(AI guardrail tests verified)*

**Copy-Paste AI Prompt (Person 4)**:
> "I am Person 4 (Modi). Read `backend/src/main/resources/ai/prompts/README.md` first, then help me update the bylaw Markdown files, prompts, seed data, or QA checklist without editing Java/TypeScript code."
