# Athar (أثر) — AI Assistant Rules & Team Guardrails

Every AI coding assistant operating in this repository MUST enforce the architectural, security, and team boundaries below.

## 1. Architectural Isolation Rule (CRITICAL)
- Core backend packages (`sa.cx.athar.config`, `controller`, `dto`, `model`, `repository`, `service`, `event`) MUST **NEVER** import `sa.cx.athar.ai.*` or `org.springframework.ai.*`.
- Every Spring bean under `sa.cx.athar.ai.*` MUST be annotated with `@ConditionalOnAiEnabled`.
- Disabling AI via `athar.ai.enabled=false` (`ATHAR_AI_ENABLED=false`) MUST leave the core backend compiling, booting, and passing tests without errors.
- Check isolation at any time:
  `grep -rn "sa.cx.athar.ai" backend/src/main/java/sa/cx/athar/{config,controller,dto,model,repository,service,event}` (must return empty).

## 2. Zero-PII Rule
- Raw chat input MUST pass through `PrivacyFilter.redact()` inside `IntentClassifier.classify()` before reaching any LLM prompt, logger, or database table.
- `SupportTicket.questionRedacted` MUST ONLY hold redacted text.
- `MemberVerificationTool` returns ONLY public certificate data (`membershipNumber`, `tierNameAr`, `status`, `validUntil`) — never email, phone, or personal names.

## 3. Currency & Domain Math
- Money is stored and transferred as **integer halalas** (`annualFeeHalalas`, `1 SAR = 100 halalas`). Never use floating-point currency in Java or SQL.
- On the Angular frontend, divide `annualFeeHalalas / 100` for display in SAR (`ر.س`).

## 4. Single-Origin Session Security & Single-Port Serving
- Frontend and backend share one origin on port `8080`.
- Authentication uses Spring Security HTTP session cookies + CSRF (`XSRF-TOKEN` cookie / `X-XSRF-TOKEN` header).
- NEVER store JWTs, passwords, or session secrets in `localStorage` or `sessionStorage`.

## 5. 3-Person Team Ownership Gate
Before modifying files, check `docs/TASKS.md` for teammate ownership:
- **Person 1 (Hozayfah)**: `backend/src/main/java/sa/cx/athar/{config,service,event,model,repository}`, `backend/src/main/resources/db/migration/`, `scripts/`, root configs, LinkedIn Card Studio (`frontend/src/app/shared/components/linkedin-card-studio/`), Core frontend (`frontend/src/app/core/`), Registration & Login (`frontend/src/app/features/public/{registration-wizard,login}/`), PR integration.
- **Person 2 (Salma)**: `frontend/src/app/features/admin/`, `frontend/src/app/features/public/tier-comparison/`, `frontend/src/app/features/member/`, `frontend/src/app/shared/components/ai-widget/`, `backend/src/main/java/sa/cx/athar/ai/`, `backend/src/main/java/sa/cx/athar/controller/{AdminController,ActivityController}.java`.
- **Person 3 (Modi)**: `backend/src/main/resources/ai/bylaws/`, `backend/src/main/resources/ai/prompts/`, `scripts/seed-data.sh`, Arabic copy polish, `docs/` QA checklists.
- **UI/UX across the whole frontend (Salma)**: Salma owns the look and experience of every page and shared component (templates, styles, `frontend/src/ui-kit.css`, visual rules in `frontend/src/styles.css`), including folders listed under other teammates above. Visual/UX changes there need no extra confirmation; changes to their logic, services, APIs or backend still follow the owner listed above.

If a prompt does not clarify which teammate is working or asks to modify files outside that teammate's area, ask which teammate is requesting the change and confirm before editing outside their scope.

## 6. Required Verification After Edits
- Backend changes: `cd backend && ./mvnw test` (`./mvnw -o test` offline).
- Frontend changes: `cd frontend && CI=true npx ng build`.
- Full single-port JAR verification: `bash scripts/build-all.sh` (or `docker compose up --build`).
