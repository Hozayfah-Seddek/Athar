# Athar REST API & Event Bus Specification

All endpoints share the single origin on port `8080`. Mutating requests (`POST`, `PUT`, `DELETE`) require the `X-XSRF-TOKEN` header matching the `XSRF-TOKEN` cookie (automatically handled by Angular `HttpClient`), except `/api/public/webhooks/**`.

## 1. Public Endpoints

| Method | Path                                  | Auth                          | Request Body                                                                          | Response                                                             |
| ------ | ------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `GET`  | `/api/public/tiers`                   | Public                        | —                                                                                     | `200`: `TierDTO[]` (only `PUBLISHED` + `PUBLIC`)                     |
| `POST` | `/api/public/onboarding`              | Public                        | `OnboardingDTO`                                                                       | `201`: `{ membershipNumber, status, paymentReference, checkoutUrl }` |
| `POST` | `/api/public/ces`                     | Public                        | `CESScoreDTO` (`score` 1–7)                                                           | `204`: No Content                                                    |
| `POST` | `/api/public/webhooks/payments`       | Tap `hashstring` header       | Tap V2 Charge JSON (`id`, `amount`, `currency`, `status`, `reference`, `transaction`) | `204`: No Content                                                    |
| `GET`  | `/api/public/payments/return?tap_id=` | Public (verified via Tap API) | —                                                                                     | `302`: Redirects to `/login?payment=...` or `/member?payment=...`    |

## 2. Authentication & Session

| Method | Path               | Auth          | Notes                                                                                |
| ------ | ------------------ | ------------- | ------------------------------------------------------------------------------------ |
| `GET`  | `/api/auth/me`     | Public        | Primes `XSRF-TOKEN` cookie; returns `{ authenticated, username, roles }`             |
| `POST` | `/api/auth/login`  | Public        | `application/x-www-form-urlencoded` (`username`, `password`); returns `204` or `401` |
| `POST` | `/api/auth/logout` | Authenticated | Invalidates session; returns `204`                                                   |

## 3. Member Self-Service (`ROLE_MEMBER` or `ROLE_STAFF`)

| Method | Path                | Request Body  | Response                                                            |
| ------ | ------------------- | ------------- | ------------------------------------------------------------------- |
| `GET`  | `/api/member/me`    | —             | `200`: `MemberDashboardDTO` (scoped to logged-in user)              |
| `POST` | `/api/member/ces`   | `CESScoreDTO` | `204`: Saves pulse + awards `+5` points & `VOICE_OF_CUSTOMER` badge |
| `POST` | `/api/member/renew` | —             | `200`: `PaymentCheckoutDTO` (`{ reference, status, checkoutUrl }`)  |

## 4. Activities & Staff Operations (`ROLE_STAFF` for `/api/admin/**`)

| Method   | Path                                                | Auth                 | Request / Response                                                                                                                                                                                                                                                                                                       |
| -------- | --------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/activities`                                   | Authenticated        | `200`: `ActivityDTO[]`                                                                                                                                                                                                                                                                                                   |
| `POST`   | `/api/activities/{id}/check-in`                     | Authenticated member | `{ token }` from the activity QR (the phone camera opens `/checkin?a={id}&t={token}`) -> `200`: `CheckInResultDTO` for the signed-in member; `400` expired/invalid code, non-member account or non-ACTIVE member; `409` outside the window (2 h before to 12 h after the start)                                          |
| `GET`    | `/api/admin/activities`                             | `ROLE_STAFF`         | `200`: `AdminActivityDTO[]` (adds `attendeeCount`)                                                                                                                                                                                                                                                                       |
| `POST`   | `/api/admin/activities`                             | `ROLE_STAFF`         | `ActivityDTO` -> `201`: Created `ActivityDTO`                                                                                                                                                                                                                                                                            |
| `PUT`    | `/api/admin/activities/{id}`                        | `ROLE_STAFF`         | `ActivityDTO` -> `200`: Updated `ActivityDTO`                                                                                                                                                                                                                                                                            |
| `DELETE` | `/api/admin/activities/{id}`                        | `ROLE_STAFF`         | `204`; `409` if the activity already has attendance                                                                                                                                                                                                                                                                      |
| `GET`    | `/api/admin/activities/{id}/checkin-code`           | `ROLE_STAFF`         | `200`: `CheckInCodeDTO` (`token`, `expiresAt`, `refreshInMillis`, `open`, `opensAt`, `closesAt`). The token rotates every 30 s and is accepted for ~2 min; when running more than one instance, set the same `ATHAR_CHECKIN_KEY` (base64, >= 32 bytes) on every instance; a code signed with a different key is rejected |
| `GET`    | `/api/admin/activities/{id}/attendance`             | `ROLE_STAFF`         | `200`: `AttendeeDTO[]` (`membershipNumber, fullNameAr, tierNameAr, attendedAt`)                                                                                                                                                                                                                                          |
| `POST`   | `/api/admin/activities/{id}/attendance`             | `ROLE_STAFF`         | `{ membershipNumber }` (staff fallback for a member without a phone; case/spacing tolerant) -> `200`: `CheckInResultDTO` (`alreadyCheckedIn=true` on repeat scans, points awarded once); `400` unknown or non-ACTIVE member                                                                                              |
| `GET`    | `/api/admin/kpis?fresh=false`                       | `ROLE_STAFF`         | `200`: `KpiSnapshotDTO` (adds `suspendedMembers`, `annualRevenueHalalas`, `attendance30d`, `upcomingActivities`, `highPriorityTickets`, `activeByTier[]`, `unresolvedByDepartment[]`). `fresh=true` recomputes now                                                                                                       |
| `GET`    | `/api/admin/applications?page=0&size=20&status=&q=` | `ROLE_STAFF`         | `200`: `PagedModel<ApplicationRowDTO>`; optional `status` filter and `q` search (name, email, membership number)                                                                                                                                                                                                         |
| `POST`   | `/api/admin/applications/{id}/suspend`              | `ROLE_STAFF`         | `200`: `ApplicationRowDTO` (login blocked while `SUSPENDED`)                                                                                                                                                                                                                                                             |
| `POST`   | `/api/admin/applications/{id}/reinstate`            | `ROLE_STAFF`         | `200`: back to `ACTIVE` / `EXPIRED` / `PENDING_PAYMENT` from the dates                                                                                                                                                                                                                                                   |
| `GET`    | `/api/admin/tiers`                                  | `ROLE_STAFF`         | `200`: All tiers including `DRAFT` / `PRIVATE`                                                                                                                                                                                                                                                                           |
| `POST`   | `/api/admin/tiers`                                  | `ROLE_STAFF`         | `{ code, nameAr, nameEn, annualFeeHalalas }` -> `201`: `TierDTO` created as `DRAFT` + `PRIVATE`                                                                                                                                                                                                                          |
| `GET`    | `/api/admin/tiers/{id}`                             | `ROLE_STAFF`         | `200`: `TierDTO`                                                                                                                                                                                                                                                                                                         |
| `PUT`    | `/api/admin/tiers/{id}`                             | `ROLE_STAFF`         | `TierUpdate` -> `200`: Updated `TierDTO`                                                                                                                                                                                                                                                                                 |
| `GET`    | `/api/admin/tickets?status=&department=`            | `ROLE_STAFF`         | `200`: `TicketRowDTO[]` newest first; both filters optional                                                                                                                                                                                                                                                              |
| `PATCH`  | `/api/admin/tickets/{id}`                           | `ROLE_STAFF`         | `{ status?, staffNote? }` (omitted = unchanged; `""` clears the note; phone, email, national ID and IBAN in `staffNote` are masked before saving) -> `200`: `TicketRowDTO`                                                                                                                                               |

### AI handoff ticket (`TicketDraftDTO` -> `support_ticket`)

When the assistant cannot answer from verified bylaws, `HandoffTicketService` builds this payload with
`TicketDraftFactory` (deterministic, no LLM call) and stores it. Every field is Zero-PII:

```json
{
  "department": "FINANCE",
  "intent": "INFORMATIONAL",
  "priority": "HIGH",
  "summaryAr": "المالية: تم خصم الرسوم مرتين ورقمي [PHONE]",
  "questionRedacted": "تم خصم الرسوم مرتين ورقمي [PHONE]",
  "membershipNumber": "ATH-00001001"
}
```

Priority rules: complaints, wrong charges, refunds and explicit urgency -> `HIGH`; suggestions/feedback -> `LOW`; otherwise `NORMAL`.
Staff then see it as `TicketRowDTO` (draft fields + `id, status, staffNote, createdAt, updatedAt`).

## 5. Conversational AI (`athar.ai.enabled=true`)

| Method | Path                           | Auth                                           | Request / Response                                                            |
| ------ | ------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| `POST` | `/api/ai/chat`                 | Public (`STAFF_COMMAND` requires `ROLE_STAFF`) | `{ message }` -> `{ answer, citations, intent, department, handoffTicketId }` |
| `GET`  | `/api/ai/admin/bylaws`         | `ROLE_STAFF`                                   | `200`: `BylawSummary[]` (`{ file, title, articles }`)                         |
| `POST` | `/api/ai/admin/bylaws/reindex` | `ROLE_STAFF`                                   | `202`: Re-parses & re-embeds `classpath:ai/bylaws/*.md`                       |

## 6. Domain Event Payloads (`sa.cx.athar.event.AtharEvent`)

```java
MemberJoinedEvent(Long memberId, String tierCode, Instant occurredAt)
MemberRenewedEvent(Long memberId, Instant newExpiry, Instant occurredAt)
EventAttendedEvent(Long memberId, Long activityId, int points, boolean volunteer, Instant occurredAt)
CesEvaluatedEvent(Long evaluationId, Long memberId, int score, Instant occurredAt)
```

Error responses use RFC 9457 `ProblemDetail` via `ApiExceptionHandler` (`400`, `401`, `404`, `409`, `502`).
