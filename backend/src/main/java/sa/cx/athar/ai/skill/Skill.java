package sa.cx.athar.ai.skill;

import org.springframework.security.core.Authentication;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;

/**
 * Pluggable capability interface for the Athar AI assistant.
 * Modeled after modular skill architecture for easy team extension.
 */
public interface Skill {

    /**
     * Unique identifier for routing (matches Intent name or custom skill key).
     */
    String getName();

    /**
     * Executes the skill logic.
     *
     * @param classification the intent classification containing redacted text and department
     * @param auth the caller's Spring Security authentication context
     * @return structured chat response DTO
     */
    ChatResponseDTO execute(IntentClassificationDTO classification, Authentication auth);

    default ChatResponseDTO execute(IntentClassificationDTO classification, Authentication auth,
                                    String requesterName) {
        return execute(classification, auth);
    }

    default ChatResponseDTO execute(IntentClassificationDTO classification, Authentication auth,
                                    String requesterName, String requesterEmail) {
        return execute(classification, auth, requesterName);
    }

    /**
     * Optional description of what this skill does.
     */
    default String getDescription() {
        return "";
    }
}
