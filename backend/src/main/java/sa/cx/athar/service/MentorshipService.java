package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.CreateMentorshipRequest;
import sa.cx.athar.dto.MentorDTO;
import sa.cx.athar.dto.MentorshipBookingDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MentorshipBooking;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MentorshipBookingRepository;

import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MentorshipService {

    private static final Set<Member.Status> ACTIVE_STATUSES =
            EnumSet.of(Member.Status.ACTIVE, Member.Status.GRACE_PERIOD);

    private final MentorshipBookingRepository bookings;
    private final MemberRepository members;
    private final MemberProfileRepository profiles;

    @Transactional(readOnly = true)
    public List<MentorDTO> listPublicMentors() {
        return profiles.findPublicMentors(Member.Role.MEMBER, ACTIVE_STATUSES);
    }

    @Transactional(readOnly = true)
    public List<MentorshipBookingDTO> listForMember(UUID memberId) {
        return bookings.findByMenteeIdOrMentorIdOrderByScheduledAtDesc(memberId, memberId).stream()
                .map(b -> MentorshipBookingDTO.of(b, memberId))
                .toList();
    }

    @Transactional
    public MentorshipBookingDTO book(UUID menteeId, CreateMentorshipRequest req) {
        Member mentee = members.findById(menteeId).orElseThrow();
        if (!ACTIVE_STATUSES.contains(mentee.getStatus())) {
            throw new IllegalStateException("Active membership required to book mentorship");
        }
        if (menteeId.equals(req.mentorId())) {
            throw new IllegalArgumentException("Cannot book mentorship with yourself");
        }
        if (!req.scheduledAt().isAfter(Instant.now())) {
            throw new IllegalArgumentException("Mentorship must be scheduled in the future");
        }
        Member mentor = members.findById(req.mentorId())
                .filter(m -> m.getRole() == Member.Role.MEMBER && ACTIVE_STATUSES.contains(m.getStatus()))
                .orElseThrow(() -> new IllegalArgumentException("Selected member is not available as a mentor"));
        boolean optedIn = profiles.findById(mentor.getId())
                .filter(p -> p.isShowInDirectory() && p.isSpeakerAvailable())
                .isPresent();
        if (!optedIn) {
            throw new IllegalArgumentException("Selected member is not available as a mentor");
        }

        MentorshipBooking booking = new MentorshipBooking();
        booking.setMentee(mentee);
        booking.setMentor(mentor);
        booking.setTopic(req.topic().strip());
        booking.setScheduledAt(req.scheduledAt());
        booking.setStatus(MentorshipBooking.Status.REQUESTED);

        return MentorshipBookingDTO.of(bookings.save(booking), menteeId);
    }

    @Transactional
    public MentorshipBookingDTO updateStatus(UUID actorId, UUID bookingId, MentorshipBooking.Status nextStatus) {
        MentorshipBooking booking = bookings.findWithPartiesById(bookingId).orElseThrow();
        boolean isMentor = booking.getMentor().getId().equals(actorId);
        boolean isMentee = booking.getMentee().getId().equals(actorId);
        if (!isMentor && !isMentee) {
            throw new NoSuchElementException("Mentorship booking not found");
        }
        booking.transitionTo(nextStatus, isMentor);
        return MentorshipBookingDTO.of(booking, actorId);
    }
}
