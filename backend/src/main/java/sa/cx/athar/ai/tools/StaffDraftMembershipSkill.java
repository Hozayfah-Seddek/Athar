package sa.cx.athar.ai.tools;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.skill.Skill;
import sa.cx.athar.ai.skill.annotation.RequiresRole;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.service.MembershipService;

import java.util.List;
import java.util.UUID;

/**
 * Staff function-calling skill: drafts a new tier as DRAFT/PRIVATE (never published by the model)
 * and hands back the admin edit URL for a human to review and publish.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
@RequiresRole("ROLE_STAFF")
public class StaffDraftMembershipSkill implements Skill {

    public record DraftResult(UUID tierId, String code, String status, String visibility, String editUrl) {}

    private final MembershipService membership;
    private final ChatClient chatClient;
    private final ModelClientProperties props;

    @Value("classpath:ai/prompts/staff-command-ar.st")
    private Resource staffPrompt;

    @org.springframework.beans.factory.annotation.Autowired
    public StaffDraftMembershipSkill(MembershipService membership,
                                    ObjectProvider<ChatClient> chatClientProvider,
                                    ModelClientProperties props) {
        this.membership = membership;
        this.chatClient = chatClientProvider != null ? chatClientProvider.getIfAvailable() : null;
        this.props = props;
    }

    public StaffDraftMembershipSkill(MembershipService membership,
                                    ChatClient chatClient,
                                    ModelClientProperties props) {
        this.membership = membership;
        this.chatClient = chatClient;
        this.props = props;
    }

    @Override
    public String getName() {
        return "STAFF_COMMAND";
    }

    @Override
    public String getDescription() {
        return "Staff tool calling for drafting membership tiers";
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
        if (props == null || props.mockMode() || chatClient == null) {
            return new ChatResponseDTO("المساعد في الوضع التجريبي؛ أوامر الموظفين تتطلب مفتاح OPENAI_API_KEY.",
                    List.of(), c.intent().name(), c.department().name(), null);
        }
        try {
            String text = chatClient.prompt()
                    .system(staffPrompt)
                    .user(c.redactedText())
                    .tools(this)
                    .call()
                    .content();
            return new ChatResponseDTO(text, List.of(), c.intent().name(), c.department().name(), null);
        } catch (RuntimeException e) {
            log.warn("Staff command failed", e);
            return new ChatResponseDTO("تعذر تنفيذ الأمر. حاول مرة أخرى أو استخدم لوحة الإدارة.",
                    List.of(), c.intent().name(), c.department().name(), null);
        }
    }

    @Tool(description = "Create a new membership tier in DRAFT/PRIVATE status for staff review. Returns the edit URL.")
    public DraftResult createDraftTier(
            @ToolParam(description = "Unique uppercase code, e.g. CORPORATE") String code,
            @ToolParam(description = "Arabic display name") String nameAr,
            @ToolParam(description = "English display name") String nameEn,
            @ToolParam(description = "Annual fee in SAR (whole riyals)") int annualFeeSar) {
        requireStaff(); // defence in depth: dispatcher and controller gate STAFF_COMMAND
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
