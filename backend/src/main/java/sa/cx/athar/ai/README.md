# Athar AI Core & Skill System (دليل الفريق)

Welcome to the AI core module for Athar (`sa.cx.athar.ai`).
The system is built on Spring Boot 4.1.2 + Spring AI 2.0.2 with a modular skill architecture supporting Zero-PII filtering, role-based tool execution, and grounded RAG over association bylaws.

---

## 1. Architecture & Request Pipeline

Every user message sent to the AI assistant flows through the following pipeline:

```
User Message (POST /api/ai/chat)
       │
       ▼
1. PrivacyFilter.redact()
   - Normalises Arabic-Indic digits (٠-٩).
   - Masks Saudi IBAN ([IBAN]), National ID / Iqama ([NATIONAL_ID]), Phone ([PHONE]), and Email ([EMAIL]).
   - Preserves membership certificate numbers (ATH-########). Names are kept for dialogue context as specified in AGENTS.md Rule 2.
       │
       ▼
2. IntentClassifier.classify() — Fast-Path & Cloud Semantic Router
   - Fast-Path: Any query matching ATH-######## is short-circuited locally to MEMBER_VERIFICATION.
     The protected identifier is NEVER sent to the cloud model; it is resolved locally via MemberVerificationTool.
   - Semantic Router: For general queries, a lightweight Cloud LLM acts strictly as a semantic router:
     accepts any Arabic dialect (Najdi, Hijazi, Gulf, Egyptian, colloquial phrasing) or English.
   - Extracts intent (MEMBER_VERIFICATION, STAFF_COMMAND, INFORMATIONAL) and department (MEMBERSHIP, FINANCE, EVENTS, LEGAL) as raw JSON.
   - Zero hallucination & minimal cost: the model never generates ungrounded facts, only routing decisions.
   - Seamless offline fallback: falls back to deterministic keyword routing in mock mode or during network outages.
       │
       ▼
3. SkillDispatcher.dispatch()
   - Resolves target Skill by intent name.
   - Verifies permissions via @RequiresRole (inspected on both class and execute() method level) and AuthorizationChecker.
   - Executes the skill:
       ├─► MEMBER_VERIFICATION ─► MemberVerificationSkill (deterministic DB lookup)
       ├─► STAFF_COMMAND       ─► StaffDraftMembershipSkill (ROLE_STAFF only, tool calling)
       └─► INFORMATIONAL       ─► BylawRagSkill (Vector store search + confidence check)
       │
       ▼
4. Fallback / Handoff
   - If confidence < 0.82 or mock mode: creates SupportTicket via HandoffTicketService.
   - Returns grounded answer with citations or staff handoff message.
```

---

## 2. Guide for Teammates

### Person 2: Lamya (Public & Member Frontend Experience)
- **Chat Endpoint**: `POST /api/ai/chat` (publicly accessible, uses session cookie & CSRF).
- **Request Body**:
  ```json
  { "message": "ما هي شروط العضوية؟" }
  ```
- **Response Format**:
  ```json
  {
    "answer": "شروط القبول تتطلب تعبئة نموذج الانتساب والموافقة على ميثاق السلوك...",
    "citations": ["[المصدر: لائحة العضويات - المادة 3: شروط القبول]"],
    "intent": "INFORMATIONAL",
    "department": "MEMBERSHIP",
    "handoffTicketId": null
  }
  ```
- **Handoff Scenario**: When the assistant cannot find verified bylaws (or in mock mode without `OPENAI_API_KEY`), `handoffTicketId` contains the created ticket ID (e.g. `12`), and `answer` contains:
  > "لم أجد إجابة موثقة في لوائح الجمعية. تم تحويل سؤالك إلى الفريق المختص وسيتواصل معك قريباً."
- **Member Verification**:
  Users can type `ATH-00001001` or "تحقق من عضوية ATH-00001001" to verify status, tier name, and expiry date.

---

### Person 3: Salma (Admin Operations, AI Widget & AI Extension)
- **Shared Component**: Owns `frontend/src/app/shared/components/ai-widget/` (floating chatbot widget).
- **Adding New Skills**:
  To add a new routable capability (e.g. activity status check, ticket inquiry), complete two steps:
  1. **Register the Intent**:
     - Add the enum value to `sa.cx.athar.ai.intent.Intent` (e.g. `ACTIVITY_LOOKUP`).
     - Add the classification rule in `IntentClassifier`: add description to `ROUTER_SYSTEM_PROMPT` for the cloud model, and matching keywords to `classifyByKeywords()` for offline fallback.
  2. **Implement the `Skill` interface**:
     ```java
     @Component
     @ConditionalOnAiEnabled
     @RequiresRole("ROLE_STAFF") // Optional: restrict to staff (supported on class or execute method)
     public class ActivityLookupSkill implements Skill {
         @Override
         public String getName() { return "ACTIVITY_LOOKUP"; }

         @Override
         public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
             // Business logic here
             return new ChatResponseDTO("...", List.of(), getName(), "EVENTS", null);
         }
     }
     ```
  `SkillDispatcher` will automatically discover and register your bean on application boot.
- **Admin Bylaw Endpoints**:
  - `GET /api/ai/admin/bylaws`: Returns indexed markdown bylaws and article counts (`ROLE_STAFF` required).
  - `POST /api/ai/admin/bylaws/reindex`: Re-reads markdown files and updates the vector store (`ROLE_STAFF` required).
- **Triage Dashboard**:
  Staff tickets created by AI fallback are stored in `SupportTicket` table with `questionRedacted`, `department`, and `intent`.

---

### Person 4: Modi (Bylaws, Prompts & Copy)
- **Association Bylaws Directory**: `backend/src/main/resources/ai/bylaws/`
  - Add markdown files for bylaws, e.g. `membership-bylaw.md`, `volunteer-policy.md`.
  - Format requirement:
    - `# <Title>` (Top level header for document title).
    - `## المادة N: <Heading>` (Each article header must start with `## المادة`).
- **Prompt Templates**: `backend/src/main/resources/ai/prompts/`
  - `rag-system-ar.st`: System prompt for RAG grounded answers. Uses `{context}` placeholder.
  - `staff-command-ar.st`: System prompt for staff AI commands.
  - **Note**: Files use StringTemplate format. Never use bare `{` or `}` braces except for declared variables like `{context}`.
- **Cosine Confidence Threshold**:
  Configured in `application.yml` under `athar.ai.confidence-threshold` (default `0.82`).

---

## 3. Critical Rules & Guardrails
1. **Architectural Isolation**: Core backend packages (`config`, `controller`, `dto`, `model`, `repository`, `service`, `event`) must **never** import `sa.cx.athar.ai.*` or `org.springframework.ai.*`.
2. **Conditional Boot**: Every bean in `sa.cx.athar.ai.*` must be annotated with `@ConditionalOnAiEnabled`.
3. **Zero-PII**: No raw input ever reaches LLM or database. All inputs pass through `PrivacyFilter.redact()`.
