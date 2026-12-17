package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.dto.CreateMentorshipRequest;
import sa.cx.athar.dto.MentorshipBookingDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberProfile;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.MentorshipBooking;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MentorshipBookingRepository;

import java.time.Instant;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MentorshipServiceTest {

    private MentorshipBookingRepository bookings;
    private MemberRepository members;
    private MemberProfileRepository profiles;
    private MentorshipService service;

    private Member mentee;
    private Member mentor;
    private MemberProfile mentorProfile;

    @BeforeEach
    void setUp() {
        bookings = mock(MentorshipBookingRepository.class);
        members = mock(MemberRepository.class);
        profiles = mock(MemberProfileRepository.class);
        service = new MentorshipService(bookings, members, profiles);

        MembershipTier tier = Fixtures.tier("AMBASSADOR", 75000);
        mentee = Fixtures.member(1, Member.Status.ACTIVE, tier);
        mentor = Fixtures.member(2, Member.Status.ACTIVE, tier);
        mentor.setFullNameAr("نورة الشهري");

        mentorProfile = new MemberProfile();
        mentorProfile.setMemberId(mentor.getId());
        mentorProfile.setShowInDirectory(true);
        mentorProfile.setSpeakerAvailable(true);

        when(members.findById(mentee.getId())).thenReturn(Optional.of(mentee));
        when(members.findById(mentor.getId())).thenReturn(Optional.of(mentor));
        when(profiles.findById(mentor.getId())).thenReturn(Optional.of(mentorProfile));
        when(bookings.save(any(MentorshipBooking.class))).thenAnswer(inv -> {
            MentorshipBooking b = inv.getArgument(0);
            if (b.getId() == null) b.setId(Fixtures.id(99));
            return b;
        });
    }

    @Test
    void book_rejectsSelfBookingPastDatesInactiveMenteeAndNonMentors() {
        Instant future = Instant.now().plusSeconds(3600);

        assertThatThrownBy(() -> service.book(mentee.getId(),
                new CreateMentorshipRequest(mentee.getId(), "جلسة", future)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("yourself");

        assertThatThrownBy(() -> service.book(mentee.getId(),
                new CreateMentorshipRequest(mentor.getId(), "جلسة", Instant.now().minusSeconds(60))))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("future");

        mentee.setStatus(Member.Status.PENDING_PAYMENT);
        assertThatThrownBy(() -> service.book(mentee.getId(),
                new CreateMentorshipRequest(mentor.getId(), "جلسة", future)))
                .isInstanceOf(IllegalStateException.class);
        mentee.setStatus(Member.Status.ACTIVE);

        mentorProfile.setSpeakerAvailable(false);
        assertThatThrownBy(() -> service.book(mentee.getId(),
                new CreateMentorshipRequest(mentor.getId(), "جلسة", future)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void book_andStateMachine_enforceMentorAndMenteePermissions() {
        Instant future = Instant.now().plusSeconds(7200);
        MentorshipBookingDTO created = service.book(mentee.getId(),
                new CreateMentorshipRequest(mentor.getId(), "بناء رحلة العميل", future));
        assertThat(created.status()).isEqualTo("REQUESTED");
        assertThat(created.myRole()).isEqualTo("MENTEE");

        MentorshipBooking entity = new MentorshipBooking();
        entity.setId(created.id());
        entity.setMentee(mentee);
        entity.setMentor(mentor);
        entity.setTopic("بناء رحلة العميل");
        entity.setScheduledAt(future);
        entity.setStatus(MentorshipBooking.Status.REQUESTED);
        when(bookings.findWithPartiesById(created.id())).thenReturn(Optional.of(entity));

        // Mentee cannot confirm
        assertThatThrownBy(() -> service.updateStatus(mentee.getId(), created.id(), MentorshipBooking.Status.CONFIRMED))
                .isInstanceOf(IllegalStateException.class);

        // Stranger gets 404
        UUID strangerId = Fixtures.id(555);
        assertThatThrownBy(() -> service.updateStatus(strangerId, created.id(), MentorshipBooking.Status.CANCELLED))
                .isInstanceOf(NoSuchElementException.class);

        // Mentor confirms and completes
        MentorshipBookingDTO confirmed = service.updateStatus(mentor.getId(), created.id(), MentorshipBooking.Status.CONFIRMED);
        assertThat(confirmed.status()).isEqualTo("CONFIRMED");
        assertThat(confirmed.myRole()).isEqualTo("MENTOR");

        MentorshipBookingDTO completed = service.updateStatus(mentor.getId(), created.id(), MentorshipBooking.Status.COMPLETED);
        assertThat(completed.status()).isEqualTo("COMPLETED");

        // Terminal state cannot transition again
        assertThatThrownBy(() -> service.updateStatus(mentee.getId(), created.id(), MentorshipBooking.Status.CANCELLED))
                .isInstanceOf(IllegalStateException.class);
    }
}
