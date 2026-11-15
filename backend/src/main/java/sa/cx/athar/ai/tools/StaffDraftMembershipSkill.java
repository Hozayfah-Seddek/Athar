package sa.cx.athar.ai.tools;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.service.MembershipService;

/**
 * Staff function-calling skill: drafts a new tier as DRAFT/PRIVATE (never published by the model)
 * and hands back the admin edit URL for a human to review and publish.
 */
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class StaffDraftMembershipSkill {

    public record DraftResult(Long tierId, String code, String status, String visibility, String editUrl) {}

    private final MembershipService membership;

    @Tool(description = "Create a new membership tier in DRAFT/PRIVATE status for staff review. Returns the edit URL.")
    public DraftResult createDraftTier(
            @ToolParam(description = "Unique uppercase code, e.g. CORPORATE") String code,
            @ToolParam(description = "Arabic display name") String nameAr,
            @ToolParam(description = "English display name") String nameEn,
            @ToolParam(description = "Annual fee in SAR (whole riyals)") int annualFeeSar) {
        requireStaff(); // defence in depth: the controller already gates STAFF_COMMAND
        MembershipTier t = membership.createDraftTier(code.strip().toUpperCase(), nameAr, nameEn, annualFeeSar * 100);
        return new DraftResult(t.getId(), t.getCode(), t.getStatus().name(), t.getVisibility().name(),
                "/admin/tiers/" + t.getId());
    }

    private static void requireStaff() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean staff = auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
        if (!staff) throw new AccessDeniedException("Staff only");
    }
}
