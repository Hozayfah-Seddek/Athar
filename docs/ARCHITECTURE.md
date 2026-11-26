# Athar (أثر) Architecture

## 1. High-Level Topology (Single-Port Replit Bundle)

```text
Browser (RTL Arabic Angular 22 SPA)
   │  Port 8080 (Same Origin: Session Cookie + XSRF-TOKEN)
   ▼
Spring Boot 4.1.2 (sa.cx.athar)
   ├── Static SPA Resolver (WebMvcConfig -> classpath:/static/)
   ├── Core Business Modules (always active)
   │     ├── controller/   PublicController, AuthController, MemberController, ActivityController, AdminController
   │     ├── service/      MembershipService, PaymentService, PaymentWebhookService, TapClient, ActivityService, CesService, KpiService
   │     ├── event/        AtharEventBus, AtharEvent, AtharEventListener
   │     └── model/repo    Member, MembershipTier, Payment, Activity, ActivityAttendance, CESEvaluation, SupportTicket
   └── Isolated AI Module (sa.cx.athar.ai — active only when athar.ai.enabled=true)
         ├── config/       SpringAiConfig, VectorStoreConfig, ModelClientProperties, @ConditionalOnAiEnabled
         ├── guardrails/   PrivacyFilter, ConfidenceEvaluator, HandoffTicketService
         ├── intent/       IntentClassifier
         ├── rag/          BylawDocumentLoader, SemanticSearchService, CitationFormatter
         ├── tools/        MemberVerificationTool, StaffDraftMembershipSkill
         └── controller/   AiAssistantController
   │
   ▼
PostgreSQL (Flyway V1..Vn)
```

## 2. Architectural Isolation Rule (`ai/` Submodule)
- **Hard Boundary**: Nothing outside `sa.cx.athar.ai.*` may import any `sa.cx.athar.ai.*` or `org.springframework.ai.*` class.
- **Conditional Boot**: Every bean in `sa.cx.athar.ai.*` carries `@ConditionalOnAiEnabled` (`athar.ai.enabled=true`). Setting `ATHAR_AI_ENABLED=false` disables the AI subsystem cleanly while onboarding, member dashboard, event attendance, CES pulses, and executive KPIs remain 100% functional.
- **Shared Core Boundary**: The AI module reads/writes through core Spring beans (`MemberRepository`, `SupportTicketRepository`, `MembershipService`) rather than duplicating tables or business state machines.

## 3. Athar Event Bus (`sa.cx.athar.event`)
Domain events are sealed records (`AtharEvent`) carrying IDs and timestamps only (never PII):
- `MemberJoinedEvent(memberId, tierCode, occurredAt)`
- `MemberRenewedEvent(memberId, newExpiry, occurredAt)`
- `EventAttendedEvent(memberId, activityId, points, volunteer, occurredAt)`
- `CesEvaluatedEvent(evaluationId, memberId, score, occurredAt)`

`AtharEventListener` splits execution into two phases:
1. **In-Transaction (`@EventListener`)**: Awards points and badges (`WELCOME`, `VOLUNTEER`, `ACTIVE_PARTICIPANT` at `>= 5` attendances, `VOICE_OF_CUSTOMER` with `+5` points) inside the publisher's transaction so gamification rolls back atomically if the main action fails.
2. **Post-Commit (`@TransactionalEventListener(fallbackExecution = true)`)**: Refreshes `KpiService`'s in-memory `AtomicReference<KpiSnapshotDTO>` after database commit so the admin dashboard never displays dirty uncommitted totals.

## 4. Security & ABAC Rules (`SecurityConfig`)
- **Authentication**: Stateful HTTP session cookie + Spring Security form login (`/api/auth/login`). Avoids storing JWTs in `localStorage`.
- **CSRF**: `csrf.spa()` emits `XSRF-TOKEN` cookie and validates `X-XSRF-TOKEN` header on mutating calls; Angular's `withXsrfConfiguration` pairs automatically. Only `/api/public/webhooks/**` ignores CSRF (verified instead via Tap `hashstring` HMAC-SHA256 in `PaymentWebhookService`).
- **Authorization Matrix**:
  - `/api/public/**`, `/api/auth/**`, `/api/ai/chat`: Open (staff AI commands inside `/api/ai/chat` re-verify `ROLE_STAFF` and `StaffDraftMembershipSkill` runs an internal `requireStaff()` guard).
  - `/api/admin/**`, `/api/ai/admin/**`: Requires `ROLE_STAFF`.
  - `/api/member/**`: Requires authentication; every handler derives the member strictly from `Authentication.getName()` (no `{memberId}` path parameter, preventing IDOR).
  - Suspended accounts (`Member.Status.SUSPENDED`) are blocked at authentication time via `UserDetailsService`.

## 5. MVP Tester Helper

The Angular `DemoHelperComponent` is a temporary scenario-testing panel backed by `DemoHelperService` and Spring's `DemoHelperController`. It is independent of the conversational AI module.

- `DemoHelperController` (`/api/public/demo/**`) is **always registered** in all profiles (`local` and `prod`) for MVP testing, with no feature flag or server-side authorization gate. `DemoHelperComponent` is likewise always active with no status check.
- The Kubernetes workload (`k8s/athar.yaml`) runs one `athar` pod/container (`SPRING_PROFILES_ACTIVE=prod`, `ATHAR_MOCK_PAYMENTS=true`, `ATHAR_MOCK_NOTIFICATIONS=true`) serving both the REST API and Angular static bundle, exposed via Traefik Ingress (`athar.hozayfah.com`) with no ingress-level authentication or IP allowlist.
- **Security warning (MVP only):** because `/api/public/demo/**` is always enabled under `/api/public/**` (`permitAll`) and `k8s/athar.yaml` adds no ingress auth or IP allowlist, any unauthenticated caller who can reach the deployment can obtain a `ROLE_STAFF` session via `POST /api/public/demo/impersonate` (using the standard `XSRF-TOKEN` cookie/header) and then access `/api/admin/**` and `/api/ai/admin/**`, as well as re-seed demo data. Do not use this build with real user or production CXA data; before a CXA production handoff, remove `DemoHelperController`/`DemoHelperComponent` completely or enforce server-side authorization on every helper action.

## 6. Conversational AI Dataflow (Zero-PII RAG + Triage)

```text
POST /api/ai/chat { message }
   │
   ▼
IntentClassifier.classify(rawText)
   ├── 1. PrivacyFilter.redact() normalises Arabic-Indic digits & masks EMAIL, IBAN, PHONE, NATIONAL_ID
   │      (preserves ATH-######## membership numbers)
   └── 2. Deterministic keyword + pattern routing -> Intent + Department (MEMBERSHIP | FINANCE | EVENTS | LEGAL)
   │
   ├─► MEMBER_VERIFICATION ──► MemberVerificationTool (DB lookup, no LLM; returns tier/status/validUntil only)
   ├─► STAFF_COMMAND       ──► Requires ROLE_STAFF -> ChatClient + StaffDraftMembershipSkill (creates DRAFT/PRIVATE tier)
   └─► INFORMATIONAL       ──► Mock mode? ──► Yes ──► HandoffTicketService (stores questionRedacted only)
                                 │ No
                                 ▼
                       SemanticSearchService.search() (SimpleVectorStore over ai/bylaws/*.md)
                                 │
                       ConfidenceEvaluator.isConfident() (>= 0.82 cosine)?
                         ├── Yes ─► ChatClient + rag-system-ar.st + CitationFormatter ([المصدر: ...])
                         └── No  ─► HandoffTicketService -> SupportTicket + department route
```
