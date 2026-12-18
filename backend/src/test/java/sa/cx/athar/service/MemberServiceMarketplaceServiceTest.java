package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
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
        provider.setAccountType(Member.AccountType.COMPANY);
        requester = Fixtures.member(2, Member.Status.ACTIVE, tier);
        requester.setAccountType(Member.AccountType.INDIVIDUAL);

        offering = new MemberServiceOffering();
        offering.setId(Fixtures.id(10));
        offering.setProvider(provider);
        offering.setTitle("تدقيق رحلة العميل");
        offering.setServiceType(MemberServiceOffering.ServiceType.PAID);
        offering.setDeliveryMode(MemberServiceOffering.DeliveryMode.REMOTE);
        offering.setPriceHalalas(150000);
        offering.setActive(true);
        offering.setApprovalStatus(MemberServiceOffering.ApprovalStatus.APPROVED);

        when(members.findById(provider.getId())).thenReturn(Optional.of(provider));
        when(members.findById(requester.getId())).thenReturn(Optional.of(requester));
        when(offerings.save(any(MemberServiceOffering.class))).thenAnswer(inv -> {
            MemberServiceOffering o = inv.getArgument(0);
            if (o.getId() == null) o.setId(Fixtures.id(11));
            return o;
        });
        when(offerings.saveAndFlush(any(MemberServiceOffering.class))).thenAnswer(inv -> inv.getArgument(0));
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
        assertThat(created.approvalStatus()).isEqualTo("PENDING");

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

    @Test
    void orgOnlyAndStaffApprovalWorkflow() {
        CreateMemberServiceRequest req = new CreateMemberServiceRequest(
                "خدمة اختبار", "وصف", MemberServiceOffering.ServiceType.PAID,
                "استشارات", MemberServiceOffering.DeliveryMode.REMOTE, 100000);

        // Individual member cannot create service
        assertThatThrownBy(() -> service.create(requester.getId(), req))
                .isInstanceOf(AccessDeniedException.class);

        // Unapproved service cannot be requested
        offering.setApprovalStatus(MemberServiceOffering.ApprovalStatus.PENDING);
        when(offerings.findWithProviderById(offering.getId())).thenReturn(Optional.of(offering));
        assertThatThrownBy(() -> service.createRequest(requester.getId(), offering.getId(),
                new MemberServiceRequestDTO.Create("طلب")))
                .isInstanceOf(NoSuchElementException.class);

        // Stale version rejected for approve and reject
        offering.setVersion(3L);
        assertThatThrownBy(() -> service.approve(offering.getId(), 2L))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.reject(offering.getId(), "سبب", 2L))
                .isInstanceOf(IllegalStateException.class);

        // Staff approves and rejects with matching version
        MemberServiceDTO approved = service.approve(offering.getId(), 3L);
        assertThat(approved.approvalStatus()).isEqualTo("APPROVED");
        assertThat(approved.reviewedAt()).isNotNull();

        MemberServiceDTO rejected = service.reject(offering.getId(), "يرجى توضيح النطاق", 3L);
        assertThat(rejected.approvalStatus()).isEqualTo("REJECTED");
        assertThat(rejected.rejectionReason()).isEqualTo("يرجى توضيح النطاق");

        // Updating resets approval to PENDING
        when(offerings.findByIdAndProviderId(offering.getId(), provider.getId())).thenReturn(Optional.of(offering));
        MemberServiceDTO updated = service.update(provider.getId(), offering.getId(), req);
        assertThat(updated.approvalStatus()).isEqualTo("PENDING");
        assertThat(updated.rejectionReason()).isNull();
    }
}
