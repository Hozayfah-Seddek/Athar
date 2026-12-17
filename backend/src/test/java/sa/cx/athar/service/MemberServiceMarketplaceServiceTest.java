package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.dto.CreateMemberServiceRequest;
import sa.cx.athar.dto.MemberServiceDTO;
import sa.cx.athar.dto.MemberServiceRequestDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberServiceOffering;
import sa.cx.athar.model.MemberServiceRequest;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MemberServiceOfferingRepository;
import sa.cx.athar.repository.MemberServiceRequestRepository;

import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MemberServiceMarketplaceServiceTest {

    private MemberServiceOfferingRepository offerings;
    private MemberServiceRequestRepository requests;
    private MemberRepository members;
    private MemberServiceMarketplaceService service;

    private Member provider;
    private Member requester;
    private MemberServiceOffering offering;

    @BeforeEach
    void setUp() {
        offerings = mock(MemberServiceOfferingRepository.class);
        requests = mock(MemberServiceRequestRepository.class);
        members = mock(MemberRepository.class);
        service = new MemberServiceMarketplaceService(offerings, requests, members);

        MembershipTier tier = Fixtures.tier("AMBASSADOR", 75000);
        provider = Fixtures.member(1, Member.Status.ACTIVE, tier);
        requester = Fixtures.member(2, Member.Status.ACTIVE, tier);

        offering = new MemberServiceOffering();
        offering.setId(Fixtures.id(10));
        offering.setProvider(provider);
        offering.setTitle("تدقيق رحلة العميل");
        offering.setServiceType(MemberServiceOffering.ServiceType.PAID);
        offering.setDeliveryMode(MemberServiceOffering.DeliveryMode.REMOTE);
        offering.setPriceHalalas(150000);
        offering.setActive(true);

        when(members.findById(provider.getId())).thenReturn(Optional.of(provider));
        when(members.findById(requester.getId())).thenReturn(Optional.of(requester));
        when(offerings.save(any(MemberServiceOffering.class))).thenAnswer(inv -> {
            MemberServiceOffering o = inv.getArgument(0);
            if (o.getId() == null) o.setId(Fixtures.id(11));
            return o;
        });
        when(requests.save(any(MemberServiceRequest.class))).thenAnswer(inv -> {
            MemberServiceRequest r = inv.getArgument(0);
            if (r.getId() == null) r.setId(Fixtures.id(20));
            return r;
        });
    }

    @Test
    void createAndUpdate_clearsPriceForVolunteerAndEnforcesOwnership() {
        MemberServiceDTO created = service.create(provider.getId(), new CreateMemberServiceRequest(
                "خدمة تطوعية", "وصف", MemberServiceOffering.ServiceType.VOLUNTEER,
                "استشارات", MemberServiceOffering.DeliveryMode.HYBRID, 99900));
        assertThat(created.priceHalalas()).isNull();
        assertThat(created.deliveryMode()).isEqualTo("HYBRID");

        UUID foreignId = Fixtures.id(999);
        when(offerings.findByIdAndProviderId(foreignId, provider.getId())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.delete(provider.getId(), foreignId))
                .isInstanceOf(NoSuchElementException.class);

        when(offerings.findByIdAndProviderId(offering.getId(), provider.getId())).thenReturn(Optional.of(offering));
        service.delete(provider.getId(), offering.getId());
        verify(offerings).delete(offering);
    }

    @Test
    void requests_redactsPiiRejectsSelfRequestAndEnforcesStatusPermissions() {
        when(offerings.findWithProviderById(offering.getId())).thenReturn(Optional.of(offering));

        // Self-request rejected
        assertThatThrownBy(() -> service.createRequest(provider.getId(), offering.getId(),
                new MemberServiceRequestDTO.Create("اختبار")))
                .isInstanceOf(IllegalArgumentException.class);

        // Inactive offering rejected
        offering.setActive(false);
        assertThatThrownBy(() -> service.createRequest(requester.getId(), offering.getId(),
                new MemberServiceRequestDTO.Create("اختبار")))
                .isInstanceOf(NoSuchElementException.class);
        offering.setActive(true);

        // Valid request redacts phone/email
        MemberServiceRequestDTO created = service.createRequest(requester.getId(), offering.getId(),
                new MemberServiceRequestDTO.Create("تواصل معي على 0551234567 أو user@example.sa"));
        assertThat(created.message()).contains("[PHONE]").contains("[EMAIL]");
        assertThat(created.myRole()).isEqualTo("REQUESTER");

        MemberServiceRequest entity = new MemberServiceRequest();
        entity.setId(created.id());
        entity.setService(offering);
        entity.setRequester(requester);
        entity.setMessage(created.message());
        entity.setStatus(MemberServiceRequest.Status.PENDING);
        when(requests.findWithDetailsById(created.id())).thenReturn(Optional.of(entity));

        // Requester cannot accept
        assertThatThrownBy(() -> service.updateRequestStatus(
                requester.getId(), created.id(), MemberServiceRequest.Status.ACCEPTED))
                .isInstanceOf(IllegalStateException.class);

        // Stranger gets 404
        assertThatThrownBy(() -> service.updateRequestStatus(
                Fixtures.id(777), created.id(), MemberServiceRequest.Status.CANCELLED))
                .isInstanceOf(NoSuchElementException.class);

        // Provider accepts
        MemberServiceRequestDTO accepted = service.updateRequestStatus(
                provider.getId(), created.id(), MemberServiceRequest.Status.ACCEPTED);
        assertThat(accepted.status()).isEqualTo("ACCEPTED");
        assertThat(accepted.myRole()).isEqualTo("PROVIDER");
    }
}
