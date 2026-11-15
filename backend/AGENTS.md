# Backend Rules — Spring Boot 4.1.2 + Java 25 + Spring AI 2.0.2

Inherits all rules from `../AGENTS.md`.

## Stack & Version Rules
- **Java 25 LTS**: Use records for DTOs and events, sealed interfaces for `AtharEvent`, switch expressions, and text blocks where helpful.
- **Spring Boot 4.1.2 Modular Starters**:
  - Web MVC is `spring-boot-starter-webmvc` (NOT `spring-boot-starter-web`).
  - Flyway auto-configuration is `spring-boot-starter-flyway` alongside `flyway-database-postgresql`.
- **Jackson 3 ONLY**: Spring Boot 4 & Spring AI 2 use Jackson 3 (`tools.jackson.databind.json.JsonMapper`). Do NOT import `com.fasterxml.jackson.*`.
- **Spring AI 2.0.2**:
  - ChatClient, `SimpleVectorStore`, `@Tool`, and `@ToolParam` reside ONLY inside `sa.cx.athar.ai.*`.
  - Prompt files in `src/main/resources/ai/prompts/*.st` use StringTemplate: never put unescaped `{` or `}` except declared placeholders like `{context}`.

## Persistence & Flyway Rules
- `spring.jpa.hibernate.ddl-auto` is `validate`. Hibernate MUST NEVER mutate schema.
- NEVER edit `V1__init_schema.sql` or `V2__seed_tiers.sql` once shared. Add `V3__description.sql`, `V4__...`, etc. for schema or seed additions.
- Keep `spring.jpa.open-in-view: false`. Use `@EntityGraph` or DTO projections inside `@Transactional` services to avoid lazy-loading errors in controllers.

## Events & Concurrency
- `AtharEvent` records carry immutable IDs only — never entity references or PII.
- Gamification (`points`, `badges`) runs inside the publisher's transaction via `@EventListener`; KPI cache refreshes run post-commit via `@TransactionalEventListener(fallbackExecution = true)`.
