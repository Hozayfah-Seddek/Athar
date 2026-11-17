# Athar AI Skill Developer Guide (للمطورين)

This package contains the modular skill dispatch system.

## How Skills Work

1. **Implement `Skill`**:
   Every skill implements `sa.cx.athar.ai.skill.Skill`.
   ```java
   public interface Skill {
       String getName();
       ChatResponseDTO execute(IntentClassificationDTO classification, Authentication auth);
       default String getDescription() { return ""; }
   }
   ```

2. **Register with Spring**:
   Add `@Component` and `@ConditionalOnAiEnabled`. `SkillDispatcher` discovers all `Skill` beans automatically.

3. **Role-Based Access Control (`@RequiresRole`)**:
   To restrict execution to staff or admins, annotate your class:
   ```java
   @RequiresRole("ROLE_STAFF")
   ```
   If an unauthenticated user or member invokes this skill, `SkillDispatcher` blocks execution and returns an Arabic authorization denied message ("هذا الأمر متاح لموظفي الجمعية فقط.").

4. **Zero-PII Compliance**:
   The `IntentClassificationDTO` passed to `execute()` contains `redactedText()` which has already had all emails, phone numbers, Saudi IBANs, and national IDs redacted. Do not log or store unredacted inputs.

5. **Testing**:
   Unit test your skill with JUnit 5 & Mockito. See `SkillDispatcherTest.java` and `MemberVerificationSkillTest.java` for examples.
