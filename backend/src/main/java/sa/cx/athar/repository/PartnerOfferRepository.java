package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.PartnerOffer;

import java.util.List;
import java.util.UUID;

public interface PartnerOfferRepository extends JpaRepository<PartnerOffer, UUID> {

    List<PartnerOffer> findByActiveTrueOrderByCreatedAtDesc();
}
