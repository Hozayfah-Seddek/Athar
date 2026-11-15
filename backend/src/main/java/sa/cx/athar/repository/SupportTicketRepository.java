package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.SupportTicket;

import java.util.List;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {

    long countByStatus(SupportTicket.Status status);

    List<SupportTicket> findByStatusOrderByCreatedAtDesc(SupportTicket.Status status);
}
