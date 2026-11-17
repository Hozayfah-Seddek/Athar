package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import sa.cx.athar.dto.DepartmentCountDTO;
import sa.cx.athar.model.SupportTicket;

import java.util.Collection;
import java.util.List;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {

    long countByStatus(SupportTicket.Status status);

    long countByStatusInAndPriority(Collection<SupportTicket.Status> statuses, SupportTicket.Priority priority);

    List<SupportTicket> findByStatusOrderByCreatedAtDesc(SupportTicket.Status status);

    /** Pass every enum value to mean "no filter" (avoids nullable parameters on PostgreSQL). */
    List<SupportTicket> findByStatusInAndDepartmentInOrderByCreatedAtDesc(
            Collection<SupportTicket.Status> statuses, Collection<SupportTicket.Department> departments);

    @Query("""
            select new sa.cx.athar.dto.DepartmentCountDTO(t.department, count(t))
            from SupportTicket t where t.status in :statuses
            group by t.department""")
    List<DepartmentCountDTO> countByDepartmentForStatuses(Collection<SupportTicket.Status> statuses);
}
