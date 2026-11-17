package sa.cx.athar.ai.skill;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.ai.tools.MemberVerificationTool;

import java.util.List;
import java.util.regex.Matcher;

/**
 * Deterministic skill for verifying membership certificates by membership number.
 * No LLM needed: purely database-backed and returns Zero-PII public certificate data.
 */
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class MemberVerificationSkill implements Skill {

    private final MemberVerificationTool verification;

    @Override
    public String getName() {
        return "MEMBER_VERIFICATION";
    }

    @Override
    public String getDescription() {
        return "Deterministic membership verification by ATH-######## certificate number";
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
        Matcher m = IntentClassifier.MEMBERSHIP_NUMBER.matcher(c.redactedText());
        if (!m.find()) {
            return new ChatResponseDTO("يرجى إرسال رقم العضوية بالصيغة ATH-########.",
                    List.of(), c.intent().name(), c.department().name(), null);
        }
        MemberVerificationTool.Verification v = verification.verifyMembership(m.group());
        String text = v.found()
                ? "العضوية %s: الفئة %s، الحالة %s، سارية حتى %s.".formatted(
                        v.membershipNumber(),
                        v.tierNameAr(),
                        v.status(),
                        v.validUntil() == null ? "—" : v.validUntil())
                : "لا توجد عضوية بالرقم %s.".formatted(v.membershipNumber());
        return new ChatResponseDTO(text, List.of(), c.intent().name(), c.department().name(), null);
    }
}
