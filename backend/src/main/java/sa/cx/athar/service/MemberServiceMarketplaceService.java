package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.CreateMemberServiceRequest;
import sa.cx.athar.dto.MemberServiceDTO;
import sa.cx.athar.dto.MemberServiceRequestDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberServiceOffering;
import sa.cx.athar.model.MemberServiceRequest;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MemberServiceOfferingRepository;
import sa.cx.athar.repository.MemberServiceRequestRepository;

import java.util.EnumSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MemberServiceMarketplaceService {

    private static final Set<Member.Status> ACTIVE_STATUSES =
            EnumSet.of(Member.Status.ACTIVE, Member.Status.GRACE_PERIOD);

    private final MemberServiceOfferingRepository offerings;
    private final MemberServiceRequestRepository requests;
    private final MemberRepository members;

    @Transactional(readOnly = true)
    public List<MemberServiceDTO> listOwned(UUID memberId) {
        return offerings.findByProviderIdOrderByCreatedAtDesc(memberId).stream()
                .map(MemberServiceDTO::of)
                .toList();
    }

    @Transactional
    public MemberServiceDTO create(UUID memberId, CreateMemberServiceRequest req) {
        Member provider = requireActive(memberId);
        MemberServiceOffering offering = new MemberServiceOffering();
        offering.setProvider(provider);
        applyFields(offering, req);
        offering.setActive(true);
        return MemberServiceDTO.of(offerings.save(offering));
    }

    @Transactional
    public MemberServiceDTO update(UUID memberId, UUID offeringId, CreateMemberServiceRequest req) {
        requireActive(memberId);
        MemberServiceOffering offering = offerings.findByIdAndProviderId(offeringId, memberId).orElseThrow();
        applyFields(offering, req);
        return MemberServiceDTO.of(offering);
    }

    @Transactional
    public void delete(UUID memberId, UUID offeringId) {
        requireActive(memberId);
        MemberServiceOffering offering = offerings.findByIdAndProviderId(offeringId, memberId).orElseThrow();
        offerings.delete(offering);
    }

    @Transactional
    public MemberServiceDTO toggle(UUID memberId, UUID offeringId) {
        requireActive(memberId);
        MemberServiceOffering offering = offerings.findByIdAndProviderId(offeringId, memberId).orElseThrow();
        offering.setActive(!offering.isActive());
        return MemberServiceDTO.of(offering);
    }

    @Transactional(readOnly = true)
    public List<MemberServiceRequestDTO> listRequests(UUID memberId) {
        return requests.findByServiceProviderIdOrRequesterIdOrderByCreatedAtDesc(memberId, memberId).stream()
                .map(r -> MemberServiceRequestDTO.of(r, memberId))
                .toList();
    }

    @Transactional
    public MemberServiceRequestDTO createRequest(UUID requesterId, UUID serviceId, MemberServiceRequestDTO.Create req) {
        Member requester = requireActive(requesterId);
        MemberServiceOffering offering = offerings.findWithProviderById(serviceId)
                .filter(o -> o.isActive() && ACTIVE_STATUSES.contains(o.getProvider().getStatus()))
                .orElseThrow(() -> new NoSuchElementException("Service offering not found"));
        if (offering.getProvider().getId().equals(requesterId)) {
            throw new IllegalArgumentException("Cannot request your own service");
        }
        MemberServiceRequest inquiry = new MemberServiceRequest();
        inquiry.setService(offering);
        inquiry.setRequester(requester);
        inquiry.setMessage(NoteRedactor.redact(req.message().strip()));
        inquiry.setStatus(MemberServiceRequest.Status.PENDING);
        return MemberServiceRequestDTO.of(requests.save(inquiry), requesterId);
    }

    @Transactional
    public MemberServiceRequestDTO updateRequestStatus(UUID actorId, UUID requestId, MemberServiceRequest.Status next) {
        MemberServiceRequest inquiry = requests.findWithDetailsById(requestId).orElseThrow();
        boolean isProvider = inquiry.getService().getProvider().getId().equals(actorId);
        boolean isRequester = inquiry.getRequester().getId().equals(actorId);
        if (!isProvider && !isRequester) {
            throw new NoSuchElementException("Service request not found");
        }
        inquiry.transitionTo(next, isProvider);
        return MemberServiceRequestDTO.of(inquiry, actorId);
    }

    private Member requireActive(UUID memberId) {
        Member m = members.findById(memberId).orElseThrow();
        if (!ACTIVE_STATUSES.contains(m.getStatus())) {
            throw new IllegalStateException("Active membership required");
        }
        return m;
    }

    private static void applyFields(MemberServiceOffering offering, CreateMemberServiceRequest req) {
        offering.setTitle(req.title().strip());
        offering.setDescription(req.description() == null || req.description().isBlank()
                ? null
                : req.description().strip());
        offering.setServiceType(req.serviceType());
        offering.setCategory(req.category() == null || req.category().isBlank()
                ? null
                : req.category().strip());
        offering.setDeliveryMode(req.deliveryMode() != null
                ? req.deliveryMode()
                : MemberServiceOffering.DeliveryMode.REMOTE);
        offering.setPriceHalalas(req.serviceType() == MemberServiceOffering.ServiceType.VOLUNTEER
                ? null
                : req.priceHalalas());
    }
}
