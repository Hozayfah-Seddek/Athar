package sa.cx.athar.ai.tools;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.MemberRepository;

import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Deterministic verification: a DB lookup, never model output. Returns only public certificate data
 * (tier, status, validity) — no name, email or phone.
 */
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class MemberVerificationTool {

    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");

    public record Verification(boolean found, String membershipNumber, String tierNameAr, String status,
                               LocalDate validUntil) {}

    private final MemberRepository members;

    @Tool(description = "Verify an Athar membership by its number (format ATH-########). Returns tier, status and validity only.")
    @Transactional(readOnly = true)
    public Verification verifyMembership(@ToolParam(description = "Membership number, e.g. ATH-00001234") String membershipNumber) {
        String n = membershipNumber.strip().toUpperCase();
        return members.findByMembershipNumber(n)
                .filter(m -> m.getRole() == Member.Role.MEMBER)
                .map(m -> new Verification(true, n, m.getTier().getNameAr(), m.getStatus().name(),
                        m.getExpiresAt() == null ? null : LocalDate.ofInstant(m.getExpiresAt(), RIYADH)))
                .orElse(new Verification(false, n, null, null, null));
    }
}
