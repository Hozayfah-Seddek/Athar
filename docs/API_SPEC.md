# Athar REST API & Event Bus Specification

All endpoints share the single origin on port `8080`. Mutating requests (`POST`, `PUT`, `DELETE`) require the `X-XSRF-TOKEN` header matching the `XSRF-TOKEN` cookie (automatically handled by Angular `HttpClient`), except `/api/public/webhooks/**`.

## 1. Public Endpoints

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/public/tiers` | Public | — | `200`: `TierDTO[]` (only `PUBLISHED` + `PUBLIC`) |
| `POST` | `/api/public/onboarding` | Public | `OnboardingDTO` | `201`: `{ membershipNumber, status, paymentReference, checkoutUrl }` |
| `POST` | `/api/public/ces` | Public | `CESScoreDTO` (`score` 1–7) | `204`: No Content |
| `POST` | `/api/public/webhooks/payments` | Tap `hashstring` header | Tap V2 Charge JSON (`id`, `amount`, `currency`, `status`, `reference`, `transaction`) | `204`: No Content |
| `GET` | `/api/public/payments/return?tap_id=` | Public (verified via Tap API) | — | `302`: Redirects to `/login?payment=...` or `/member?payment=...` |

## 2. Authentication & Session

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/auth/me` | Public | Primes `XSRF-TOKEN` cookie; returns `{ authenticated, username, roles }` |
| `POST` | `/api/auth/login` | Public | `application/x-www-form-urlencoded` (`username`, `password`); returns `204` or `401` |
| `POST` | `/api/auth/logout` | Authenticated | Invalidates session; returns `204` |

## 3. Member Self-Service (`ROLE_MEMBER` or `ROLE_STAFF`)

| Method | Path | Request Body | Response |
|---|---|---|---|
| `GET` | `/api/member/me` | — | `200`: `MemberDashboardDTO` (scoped to logged-in user) |
| `POST` | `/api/member/ces` | `CESScoreDTO` | `204`: Saves pulse + awards `+5` points & `VOICE_OF_CUSTOMER` badge |
| `POST` | `/api/member/renew` | — | `200`: `PaymentCheckoutDTO` (`{ reference, status, checkoutUrl }`) |

## 4. Activities & Staff Operations (`ROLE_STAFF` for `/api/admin/**`)

| Method | Path | Auth | Request / Response |
|---|---|---|---|
| `GET` | `/api/activities` | Authenticated | `200`: `ActivityDTO[]` |
| `POST` | `/api/admin/activities` | `ROLE_STAFF` | `201`: Created `ActivityDTO` |
| `POST` | `/api/admin/activities/{id}/attendance` | `ROLE_STAFF` | `{ membershipNumber }` -> `204` (idempotent check-in) |
| `GET` | `/api/admin/kpis` | `ROLE_STAFF` | `200`: `KpiSnapshotDTO` |
| `GET` | `/api/admin/applications?page=0&size=20` | `ROLE_STAFF` | `200`: `PagedModel<ApplicationRowDTO>` |
| `GET` | `/api/admin/tiers` | `ROLE_STAFF` | `200`: All tiers including `DRAFT` / `PRIVATE` |
| `GET` | `/api/admin/tiers/{id}` | `ROLE_STAFF` | `200`: `TierDTO` |
| `PUT` | `/api/admin/tiers/{id}` | `ROLE_STAFF` | `TierUpdate` -> `200`: Updated `TierDTO` |
| `GET` | `/api/admin/tickets` | `ROLE_STAFF` | `200`: Open `SupportTicket[]` |

## 5. Conversational AI (`athar.ai.enabled=true`)

| Method | Path | Auth | Request / Response |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Public (`STAFF_COMMAND` requires `ROLE_STAFF`) | `{ message }` -> `{ answer, citations, intent, department, handoffTicketId }` |
| `GET` | `/api/ai/admin/bylaws` | `ROLE_STAFF` | `200`: `BylawSummary[]` (`{ file, title, articles }`) |
| `POST` | `/api/ai/admin/bylaws/reindex` | `ROLE_STAFF` | `202`: Re-parses & re-embeds `classpath:ai/bylaws/*.md` |

## 6. Domain Event Payloads (`sa.cx.athar.event.AtharEvent`)

```java
MemberJoinedEvent(Long memberId, String tierCode, Instant occurredAt)
MemberRenewedEvent(Long memberId, Instant newExpiry, Instant occurredAt)
EventAttendedEvent(Long memberId, Long activityId, int points, boolean volunteer, Instant occurredAt)
CesEvaluatedEvent(Long evaluationId, Long memberId, int score, Instant occurredAt)
```

Error responses use RFC 9457 `ProblemDetail` via `ApiExceptionHandler` (`400`, `401`, `404`, `409`, `502`).
