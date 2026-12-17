package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.MentorshipBooking;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MentorshipBookingRepository extends JpaRepository<MentorshipBooking, UUID> {

    @EntityGraph(attributePaths = {"mentee", "mentee.tier", "mentor", "mentor.tier"})
    List<MentorshipBooking> findByMenteeIdOrMentorIdOrderByScheduledAtDesc(UUID menteeId, UUID mentorId);

    @EntityGraph(attributePaths = {"mentee", "mentee.tier", "mentor", "mentor.tier"})
    Optional<MentorshipBooking> findWithPartiesById(UUID id);
}
