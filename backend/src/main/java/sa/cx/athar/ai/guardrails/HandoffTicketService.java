package sa.cx.athar.ai.guardrails;

import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.dto.TicketDraftDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.util.Optional;
import java.util.UUID;

/**
 * Fallback triage: turns the classifier output into a {@link TicketDraftDTO} and stores it.
 * The question remains redacted; anonymous visitor contact details are stored separately and never sent to the AI.
 */
@Service
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class HandoffTicketService {

    private final SupportTicketRepository tickets;
    private final MemberRepository members;

    @Transactional
    public Result open(IntentClassificationDTO c, Authentication auth, String requesterName, String requesterEmail) {
        boolean signedIn = auth != null && auth.isAuthenticated()
                && !(auth instanceof AnonymousAuthenticationToken);
        String normalizedName = requesterName == null ? null : requesterName.strip();
        String normalizedEmail = requesterEmail == null ? null : requesterEmail.strip();
        if (!signedIn && (normalizedName == null || normalizedName.isBlank()
                || normalizedEmail == null || normalizedEmail.isBlank())) {
            return new Result(null, true);
        }
        Optional<Member> signedInMember = signedIn
                ? members.findByEmailIgnoreCase(auth.getName())
                : Optional.empty();
        return new Result(save(TicketDraftFactory.from(c),
                signedIn ? null : normalizedName,
                signedIn ? null : normalizedEmail,
                signedInMember.orElse(null)), false);
    }

    /** Private on purpose: every ticket must go through TicketDraftFactory, which only sees redacted text. */
    private UUID save(TicketDraftDTO draft, String requesterName, String requesterEmail, Member owner) {
        SupportTicket t = new SupportTicket();
        t.setDepartment(draft.department());
        t.setIntent(draft.intent());
        t.setPriority(draft.priority());
        t.setSummaryAr(draft.summaryAr());
        t.setQuestionRedacted(draft.questionRedacted());
        t.setMembershipNumber(draft.membershipNumber() != null
                ? draft.membershipNumber()
                : (owner != null ? owner.getMembershipNumber() : null));
        if (owner != null) {
            t.setMemberId(owner.getId());
        }
        t.setRequesterName(requesterName);
        t.setRequesterEmail(requesterEmail);
        return tickets.save(t).getId();
    }

    public record Result(UUID ticketId, boolean requesterDetailsRequired) {}
}
