package sa.cx.athar.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.dto.DepartmentCountDTO;
import sa.cx.athar.model.SupportTicket;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** department is NOT NULL in the schema (V1) and TicketDraftFactory always sets one, so filters never miss a row. */
public interface SupportTicketRepository extends JpaRepository<SupportTicket, UUID> {

    long countByStatus(SupportTicket.Status status);

    long countByStatusIn(Collection<SupportTicket.Status> statuses);

    long countByStatusInAndPriority(Collection<SupportTicket.Status> statuses, SupportTicket.Priority priority);

    List<SupportTicket> findByStatusOrderByCreatedAtDesc(SupportTicket.Status status);

    List<SupportTicket> findByMemberIdOrderByCreatedAtDesc(UUID memberId);

    Optional<SupportTicket> findByIdAndMemberId(UUID id, UUID memberId);

    /** Pass every enum value to mean "no filter" (avoids nullable parameters on PostgreSQL). */
    List<SupportTicket> findByStatusInAndDepartmentInOrderByCreatedAtDesc(
            Collection<SupportTicket.Status> statuses, Collection<SupportTicket.Department> departments);

    /** Pass every enum value to mean "no filter" (avoids nullable parameters on PostgreSQL). */
    List<SupportTicket> findByStatusInAndDepartmentInAndPriorityInOrderByCreatedAtDesc(
            Collection<SupportTicket.Status> statuses,
            Collection<SupportTicket.Department> departments,
            Collection<SupportTicket.Priority> priorities);

    /** Row lock so two staff saving the same ticket are applied one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from SupportTicket t where t.id = :id")
    Optional<SupportTicket> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            select new sa.cx.athar.dto.DepartmentCountDTO(t.department, count(t))
            from SupportTicket t where t.status in :statuses
            group by t.department""")
    List<DepartmentCountDTO> countByDepartmentForStatuses(@Param("statuses") Collection<SupportTicket.Status> statuses);
}
