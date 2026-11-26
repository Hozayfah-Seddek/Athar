package sa.cx.athar.ai.guardrails;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class HandoffTicketServiceTest {

    private static final UUID TICKET_ID = UUID.fromString("00000000-0000-0000-0000-000000000101");

    @Mock
    private SupportTicketRepository tickets;
    @Mock
    private MemberRepository members;

    @InjectMocks
    private HandoffTicketService service;

    @Test
    void anonymousVisitorMustProvideNameBeforeTicketIsCreated() {
        var result = service.open(classification(), anonymousAuth(), null, null);

        assertThat(result.ticketId()).isNull();
        assertThat(result.requesterDetailsRequired()).isTrue();
        verify(tickets, never()).save(any());
    }

    @Test
    void anonymousVisitorWithNameButNoEmailStillCannotOpenTicket() {
        var result = service.open(classification(), anonymousAuth(), "نورة الزهراني", null);

        assertThat(result.ticketId()).isNull();
        assertThat(result.requesterDetailsRequired()).isTrue();
        verify(tickets, never()).save(any());
    }

    @Test
    void anonymousTicketStoresContactSeparatelyFromRedactedQuestion() {
        when(tickets.save(any(SupportTicket.class))).thenAnswer(invocation -> {
            SupportTicket ticket = invocation.getArgument(0);
            ticket.setId(TICKET_ID);
            return ticket;
        });

        var result = service.open(classification(), anonymousAuth(), "  نورة الزهراني  ", " noura@example.sa ");

        ArgumentCaptor<SupportTicket> captor = ArgumentCaptor.forClass(SupportTicket.class);
        verify(tickets).save(captor.capture());
        assertThat(result.ticketId()).isEqualTo(TICKET_ID);
        assertThat(result.requesterDetailsRequired()).isFalse();
        assertThat(captor.getValue().getRequesterName()).isEqualTo("نورة الزهراني");
        assertThat(captor.getValue().getRequesterEmail()).isEqualTo("noura@example.sa");
        assertThat(captor.getValue().getQuestionRedacted()).isEqualTo("استفسار [PHONE]");
        assertThat(captor.getValue().getQuestionRedacted()).doesNotContain("نورة الزهراني");
        assertThat(captor.getValue().getQuestionRedacted()).doesNotContain("noura@example.sa");
    }

    @Test
    void signedInVisitorCanOpenTicketWithoutEnteringName() {
        UUID memberId = UUID.fromString("00000000-0000-0000-0000-000000000042");
        Member member = new Member();
        member.setId(memberId);
        member.setMembershipNumber("ATH-00001001");
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(member));
        when(tickets.save(any(SupportTicket.class))).thenAnswer(invocation -> {
            SupportTicket ticket = invocation.getArgument(0);
            ticket.setId(TICKET_ID);
            return ticket;
        });
        var auth = new UsernamePasswordAuthenticationToken(
                "member@athar.cx.sa", "unused", List.of(new SimpleGrantedAuthority("ROLE_MEMBER")));

        var result = service.open(classification(), auth, null, null);

        assertThat(result.ticketId()).isEqualTo(TICKET_ID);
        assertThat(result.requesterDetailsRequired()).isFalse();
        verify(tickets).save(argThat(ticket ->
                ticket.getRequesterName() == null
                        && memberId.equals(ticket.getMemberId())
                        && "ATH-00001001".equals(ticket.getMembershipNumber())));
    }

    private IntentClassificationDTO classification() {
        return new IntentClassificationDTO(Intent.INFORMATIONAL, Department.MEMBERSHIP, "استفسار [PHONE]");
    }

    private AnonymousAuthenticationToken anonymousAuth() {
        return new AnonymousAuthenticationToken(
                "anonymous-key", "anonymousUser", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
    }
}
