package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.BankTransferPaymentDTO;
import sa.cx.athar.dto.BankTransferRequestDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.dto.UpgradeRequestDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Organization;
import sa.cx.athar.model.Payment;
import sa.cx.athar.model.ReferralRedemption;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.ReferralRedemptionRepository;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class MembershipServiceTest {

    private MemberRepository members;
    private MembershipTierRepository tiers;
    private OrganizationRepository organizations;
    private PasswordEncoder passwordEncoder;
    private AtharEventBus bus;
    private PaymentService payments;
    private KpiService kpis;
    private ReferralRedemptionRepository referralRedemptions;
    private MembershipService service;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        tiers = mock(MembershipTierRepository.class);
        organizations = mock(OrganizationRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        bus = mock(AtharEventBus.class);
        payments = mock(PaymentService.class);
        kpis = mock(KpiService.class);
        referralRedemptions = mock(ReferralRedemptionRepository.class);
        service = new MembershipService(members, tiers, organizations, passwordEncoder, bus, payments, kpis, referralRedemptions);

        when(passwordEncoder.encode(any())).thenReturn("{bcrypt}hashed");
        when(members.save(any(Member.class))).thenAnswer(inv -> {
            Member m = inv.getArgument(0);
            if (m.getId() == null) m.setId(Fixtures.id(42));
            return m;
        });
        when(organizations.save(any(Organization.class))).thenAnswer(inv -> {
            Organization o = inv.getArgument(0);
            if (o.getId() == null) o.setId(Fixtures.id(77));
            return o;
        });
    }

    private static OnboardingDTO req(String email, String tierCode) {
        return new OnboardingDTO(
                "حذيفة", "العربي", "Hozayfah", "Alarabi",
                "1012345678", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.MALE,
                email, "StrongPass123!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, tierCode);
    }

    @Test
    void onboard_individualPaidTier_waitsForStaffReviewWithoutStartingPayment() {
        MembershipTier gold = Fixtures.tier("GOLD", 15000);
        when(tiers.findByCode("GOLD")).thenReturn(Optional.of(gold));
        when(members.existsByEmailIgnoreCase("Hoz@Example.com")).thenReturn(false);
        when(members.existsByNationalId("1012345678")).thenReturn(false);

        OnboardingDTO.Result res = service.onboard(req("Hoz@Example.com", "GOLD"));

        verifyNoInteractions(payments);
        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        Member m = saved.getValue();
        assertThat(m.getEmail()).isEqualTo("hoz@example.com");
        assertThat(m.getPhone()).isEqualTo("+966512345678");
        assertThat(m.getFullNameAr()).isEqualTo("حذيفة العربي");
        assertThat(m.getFullNameEn()).isEqualTo("Hozayfah Alarabi");
        assertThat(m.getNationalId()).isEqualTo("1012345678");
        assertThat(m.isAgreedPrivacy()).isTrue();
        assertThat(m.isAgreedTerms()).isTrue();
        assertThat(m.getPasswordHash()).isEqualTo("{bcrypt}hashed");
        assertThat(m.getMembershipNumber()).matches("^ATH-\\d{8}$");
        assertThat(m.getPaymentReference()).isNotBlank();
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);

        assertThat(res.membershipNumber()).isEqualTo(m.getMembershipNumber());
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");
        assertThat(res.paymentReference()).isEqualTo(m.getPaymentReference());
        assertThat(res.checkoutUrl()).isNull();
    }

    @Test
    void onboard_individualFreeTier_waitsForStaffReviewUntilApproved() {
        MembershipTier free = Fixtures.tier("FREE", 0);
        when(tiers.findByCode("FREE")).thenReturn(Optional.of(free));
        when(members.existsByEmailIgnoreCase("free@example.com")).thenReturn(false);
        when(members.existsByNationalId("1012345678")).thenReturn(false);

        OnboardingDTO.Result res = service.onboard(req("free@example.com", "FREE"));

        verifyNoInteractions(payments);
        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");
        assertThat(res.checkoutUrl()).isNull();
        verifyNoInteractions(bus);
    }

    @Test
    void onboard_ambassador_requiresLinkedinUrl_andWaitsForReviewBeforeWelcomePost() {
        MembershipTier amb = Fixtures.tier("AMBASSADOR", 75000);
        when(tiers.findByCode("AMBASSADOR")).thenReturn(Optional.of(amb));

        assertThatThrownBy(() -> service.onboard(req("amb@example.com", "AMBASSADOR")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("LinkedIn");

        when(members.existsByEmailIgnoreCase("amb@example.com")).thenReturn(false);
        when(members.existsByNationalId("1012345678")).thenReturn(false);

        OnboardingDTO ambReq = new OnboardingDTO(
                "سارة", "العتيبي", "Sara", "Al-Otaibi",
                "1012345678", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.FEMALE,
                "amb@example.com", "StrongPass123!", true, true, true,
                Member.AccountType.INDIVIDUAL, null, "AMBASSADOR",
                "https://www.linkedin.com/in/sara-cx", null);
        service.onboard(ambReq);

        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        assertThat(saved.getValue().getLinkedinUrl()).isEqualTo("https://www.linkedin.com/in/sara-cx");
        assertThat(saved.getValue().getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.NOT_APPLICABLE);
        assertThat(saved.getValue().getWelcomePostScheduledFor()).isNull();

        MembershipTier freeAmb = Fixtures.tier("AMBASSADOR", 0);
        when(tiers.findByCode("AMBASSADOR")).thenReturn(Optional.of(freeAmb));
        when(members.existsByEmailIgnoreCase("ambfree@example.com")).thenReturn(false);
        when(members.existsByNationalId("1012345679")).thenReturn(false);
        OnboardingDTO freeAmbReq = new OnboardingDTO(
                "سارة", "العتيبي", "Sara", "Al-Otaibi",
                "1012345679", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.FEMALE,
                "ambfree@example.com", "StrongPass123!", true, true, true,
                Member.AccountType.INDIVIDUAL, null, "AMBASSADOR",
                "https://www.linkedin.com/in/sara-cx", null);
        service.onboard(freeAmbReq);

        ArgumentCaptor<Member> savedAll = ArgumentCaptor.forClass(Member.class);
        verify(members, org.mockito.Mockito.times(2)).save(savedAll.capture());
        Member pendingFreeAmb = savedAll.getAllValues().get(1);
        assertThat(pendingFreeAmb.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThat(pendingFreeAmb.getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.NOT_APPLICABLE);
        UUID freeAmbId = Fixtures.id(55);
        pendingFreeAmb.setId(freeAmbId);
        when(members.findByIdForUpdate(freeAmbId)).thenReturn(Optional.of(pendingFreeAmb));
        Member approved = service.approve(freeAmbId);
        assertThat(approved.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(approved.getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.SCHEDULED);
        assertThat(approved.getWelcomePostScheduledFor()).isNotNull();
    }

    @Test
    void onboard_rejectsAudienceMismatch() {
        MembershipTier supporter = Fixtures.tier("SUPPORTER", 10000000);
        supporter.setAudience(Member.AccountType.COMPANY);
        when(tiers.findByCode("SUPPORTER")).thenReturn(Optional.of(supporter));

        OnboardingDTO mismatch = req("ind@example.com", "SUPPORTER");
        assertThatThrownBy(() -> service.onboard(mismatch))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("INDIVIDUAL");

        verify(members, never()).save(any());
        verifyNoInteractions(payments);
    }

    @Test
    void approve_andReject_handlePaidAndFreeTiers() {
        UUID paidId = Fixtures.id(20);
        Member paidApplicant = Fixtures.member(20, Member.Status.PENDING_REVIEW, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(paidId)).thenReturn(Optional.of(paidApplicant));

        Member approvedPaid = service.approve(paidId);
        assertThat(approvedPaid.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        verify(bus, never()).publish(any());
        verify(kpis).evict();

        UUID freeId = Fixtures.id(21);
        Member freeApplicant = Fixtures.member(21, Member.Status.PENDING_REVIEW, Fixtures.tier("FREE", 0));
        when(members.findByIdForUpdate(freeId)).thenReturn(Optional.of(freeApplicant));

        Member approvedFree = service.approve(freeId);
        assertThat(approvedFree.getStatus()).isEqualTo(Member.Status.ACTIVE);
        ArgumentCaptor<MemberJoinedEvent> evt = ArgumentCaptor.forClass(MemberJoinedEvent.class);
        verify(bus).publish(evt.capture());
        assertThat(evt.getValue().memberId()).isEqualTo(freeId);

        UUID rejectId = Fixtures.id(22);
        Member rejectedApplicant = Fixtures.member(22, Member.Status.PENDING_REVIEW, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(rejectId)).thenReturn(Optional.of(rejectedApplicant));
        assertThat(service.reject(rejectId).getStatus()).isEqualTo(Member.Status.REJECTED);
    }

    @Test
    void onboard_admittedNationalIdPrefix_persistsSuccessfully() {
        MembershipTier free = Fixtures.tier("FREE", 0);
        when(tiers.findByCode("FREE")).thenReturn(Optional.of(free));
        when(members.existsByEmailIgnoreCase("nid5@example.com")).thenReturn(false);
        when(members.existsByNationalId("5000000009")).thenReturn(false);

        OnboardingDTO req = new OnboardingDTO(
                "سارة", "العتيبي", null, null,
                "5000000009", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.FEMALE,
                "nid5@example.com", "StrongPass123!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, "FREE");

        service.onboard(req);

        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        assertThat(saved.getValue().getNationalId()).isEqualTo("5000000009");
    }

    @Test
    void onboard_companyAccount_persistsOrganizationAndLinksMember() {
        MembershipTier supporter = Fixtures.tier("SUPPORTER", 10000000);
        supporter.setAudience(Member.AccountType.COMPANY);
        when(tiers.findByCode("SUPPORTER")).thenReturn(Optional.of(supporter));
        when(members.existsByEmailIgnoreCase("corp@example.sa")).thenReturn(false);
        when(members.existsByNationalId("1098765432")).thenReturn(false);
        when(organizations.existsByUnifiedNumber("7001234567")).thenReturn(false);

        OnboardingDTO companyReq = new OnboardingDTO(
                "نورة", "السبيعي", null, null,
                "1098765432", "+966551112233", LocalDate.of(1990, 1, 1), Member.Gender.FEMALE,
                "corp@example.sa", "StrongPass123!", true, true, true,
                Member.AccountType.COMPANY,
                new OnboardingDTO.CompanyInfo("شركة الريادة", "7001234567", "نورة السبيعي", "0559876543"),
                "SUPPORTER");

        OnboardingDTO.Result res = service.onboard(companyReq);
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");
        verifyNoInteractions(payments);

        ArgumentCaptor<Organization> orgCap = ArgumentCaptor.forClass(Organization.class);
        verify(organizations).save(orgCap.capture());
        assertThat(orgCap.getValue().getCompanyName()).isEqualTo("شركة الريادة");
        assertThat(orgCap.getValue().getUnifiedNumber()).isEqualTo("7001234567");
        assertThat(orgCap.getValue().getRepresentativeMobile()).isEqualTo("+966559876543");

        ArgumentCaptor<Member> memCap = ArgumentCaptor.forClass(Member.class);
        verify(members).save(memCap.capture());
        assertThat(memCap.getValue().getAccountType()).isEqualTo(Member.AccountType.COMPANY);
        assertThat(memCap.getValue().getOrganization()).isNotNull();
        assertThat(memCap.getValue().getOrganization().getId()).isEqualTo(Fixtures.id(77));
    }

    @Test
    void onboard_rejectsDuplicateNationalIdAndDuplicateUnifiedNumber() {
        when(tiers.findByCode("GOLD")).thenReturn(Optional.of(Fixtures.tier("GOLD", 15000)));
        when(members.existsByEmailIgnoreCase(any())).thenReturn(false);
        when(members.existsByNationalId("1012345678")).thenReturn(true);

        OnboardingDTO dupNid = req("fresh@example.com", "GOLD");
        assertThatThrownBy(() -> service.onboard(dupNid))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("National ID");

        when(members.existsByNationalId("1099999999")).thenReturn(false);
        when(organizations.existsByUnifiedNumber("7001234567")).thenReturn(true);
        MembershipTier corpTier = Fixtures.tier("CORP", 15000);
        corpTier.setAudience(Member.AccountType.COMPANY);
        when(tiers.findByCode("CORP")).thenReturn(Optional.of(corpTier));
        OnboardingDTO dupOrg = new OnboardingDTO(
                "نورة", "السبيعي", null, null,
                "1099999999", "0551112233", LocalDate.of(1990, 1, 1), null,
                "corp2@example.sa", "StrongPass123!", true, true, false,
                Member.AccountType.COMPANY,
                new OnboardingDTO.CompanyInfo("شركة", "7001234567", "نورة", "0559876543"),
                "CORP");
        assertThatThrownBy(() -> service.onboard(dupOrg))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("unified number");

        verify(members, never()).save(any());
        verifyNoInteractions(payments);
    }

    @Test
    void onboard_rejectsUnknownDraftOrPrivateTier() {
        when(tiers.findByCode("MISSING")).thenReturn(Optional.empty());
        OnboardingDTO missing = req("a@b.com", "MISSING");
        assertThatThrownBy(() -> service.onboard(missing))
                .isInstanceOf(IllegalArgumentException.class);

        MembershipTier draft = Fixtures.tier("DRAFT_T", 10000);
        draft.setStatus(MembershipTier.Status.DRAFT);
        when(tiers.findByCode("DRAFT_T")).thenReturn(Optional.of(draft));
        OnboardingDTO draftReq = req("a@b.com", "DRAFT_T");
        assertThatThrownBy(() -> service.onboard(draftReq))
                .isInstanceOf(IllegalArgumentException.class);

        MembershipTier priv = Fixtures.tier("PRIV_T", 10000);
        priv.setVisibility(MembershipTier.Visibility.PRIVATE);
        when(tiers.findByCode("PRIV_T")).thenReturn(Optional.of(priv));
        OnboardingDTO privReq = req("a@b.com", "PRIV_T");
        assertThatThrownBy(() -> service.onboard(privReq))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(members, payments);
    }

    @Test
    void onboard_rejectsDuplicateEmail() {
        when(tiers.findByCode("GOLD")).thenReturn(Optional.of(Fixtures.tier("GOLD", 15000)));
        when(members.existsByEmailIgnoreCase("dup@example.com")).thenReturn(true);

        OnboardingDTO dup = req("dup@example.com", "GOLD");
        assertThatThrownBy(() -> service.onboard(dup))
                .isInstanceOf(IllegalStateException.class);

        verify(members, never()).save(any());
        verifyNoInteractions(payments);
    }

    @Test
    void startRenewal_paidTier_forActiveOrExpired_startsRenewPayment() {
        UUID id = Fixtures.id(10);
        for (Member.Status status : new Member.Status[]{Member.Status.ACTIVE, Member.Status.EXPIRED, Member.Status.GRACE_PERIOD}) {
            Member m = Fixtures.member(10, status, Fixtures.tier("GOLD", 15000));
            when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));
            when(payments.start(m, Payment.Purpose.RENEW))
                    .thenReturn(new PaymentCheckoutDTO("ren-ref", "INITIATED", "https://checkout.tap/ren"));

            PaymentCheckoutDTO dto = service.startRenewal(id);

            assertThat(dto.reference()).isEqualTo("ren-ref");
            assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap/ren");
        }
    }

    @Test
    void startRenewal_paidTier_overdueGracePeriodMember_capturedRenewRestoresActiveAndExtendsExpiry() {
        UUID id = Fixtures.id(14);
        Member m = Fixtures.member(14, Member.Status.GRACE_PERIOD, Fixtures.tier("GOLD", 15000));
        m.setExpiresAt(Instant.now().minus(Duration.ofDays(5)));
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));

        TapClient tap = mock(TapClient.class);
        PaymentRepository inMemoryPayments = Fixtures.inMemoryPayments();
        PaymentService realPayments = new PaymentService(inMemoryPayments, members, tap,
                new TapProperties(false, "sk_test_x", "https://api.tap.company/v2", "https://athar.example", "src_all"),
                bus);
        MembershipService svcWithRealPayments = new MembershipService(
                members, tiers, organizations, passwordEncoder, bus, realPayments, kpis);

        when(tap.createCharge(any(Payment.class), eq(m))).thenReturn(new TapChargeDTO(
                "chg_grace_renew", new java.math.BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap/grace-ren", "1")));

        PaymentCheckoutDTO dto = svcWithRealPayments.startRenewal(id);
        assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap/grace-ren");
        assertThat(m.getStatus()).isEqualTo(Member.Status.GRACE_PERIOD);

        Instant before = Instant.now();
        Optional<PaymentService.Outcome> outcome = realPayments.apply(
                Fixtures.charge("chg_grace_renew", "150.00", "SAR", "CAPTURED"));

        assertThat(outcome).contains(new PaymentService.Outcome(Payment.Purpose.RENEW, Payment.Status.CAPTURED));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(Duration.ofDays(365)), Instant.now().plus(Duration.ofDays(365)));

        ArgumentCaptor<MemberRenewedEvent> evt = ArgumentCaptor.forClass(MemberRenewedEvent.class);
        verify(bus).publish(evt.capture());
        assertThat(evt.getValue().memberId()).isEqualTo(id);
        assertThat(evt.getValue().newExpiry()).isEqualTo(m.getExpiresAt());
    }

    @Test
    void startRenewal_freeTier_overdueGracePeriodMember_restoresActiveAndExtendsFromNow() {
        UUID id = Fixtures.id(15);
        Member m = Fixtures.member(15, Member.Status.GRACE_PERIOD, Fixtures.tier("FREE", 0));
        m.setExpiresAt(Instant.now().minus(Duration.ofDays(5)));
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));
        Instant before = Instant.now();

        PaymentCheckoutDTO dto = service.startRenewal(id);

        verifyNoInteractions(payments);
        assertThat(dto.status()).isEqualTo("CAPTURED");
        assertThat(dto.checkoutUrl()).isNull();
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(Duration.ofDays(365)), Instant.now().plus(Duration.ofDays(365)));
        ArgumentCaptor<MemberRenewedEvent> evt = ArgumentCaptor.forClass(MemberRenewedEvent.class);
        verify(bus).publish(evt.capture());
        assertThat(evt.getValue().memberId()).isEqualTo(id);
        assertThat(evt.getValue().newExpiry()).isEqualTo(m.getExpiresAt());
    }

    @Test
    void startRenewal_freeTier_renewsDirectlyWithoutPaymentService() {
        UUID id = Fixtures.id(11);
        Member m = Fixtures.member(11, Member.Status.ACTIVE, Fixtures.tier("FREE", 0));
        Instant oldExpiry = Instant.now().plus(Duration.ofDays(30));
        m.setExpiresAt(oldExpiry);
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));

        PaymentCheckoutDTO dto = service.startRenewal(id);

        verifyNoInteractions(payments);
        assertThat(dto.status()).isEqualTo("CAPTURED");
        assertThat(dto.checkoutUrl()).isNull();
        assertThat(dto.reference()).isNotBlank();
        assertThat(m.getExpiresAt()).isEqualTo(oldExpiry.plus(Duration.ofDays(365)));
        verify(bus).publish(any(MemberRenewedEvent.class));
    }

    @Test
    void startRenewal_allowsPendingPaymentMemberToResumePayment() {
        UUID id = Fixtures.id(12);
        Member m = Fixtures.member(12, Member.Status.PENDING_PAYMENT, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));
        when(payments.start(eq(m), eq(Payment.Purpose.JOIN), anyInt(), isNull())).thenReturn(
                new PaymentCheckoutDTO("ref-new", "INITIATED", "https://checkout.tap.company/pay/123"));

        PaymentCheckoutDTO dto = service.startRenewal(id);

        assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/123");
        assertThat(m.getPaymentReference()).isEqualTo("ref-new");
        verify(payments).start(eq(m), eq(Payment.Purpose.JOIN), anyInt(), isNull());
    }

    @Test
    void startRenewal_rejectsSuspendedMember() {
        UUID id = Fixtures.id(12);
        Member m = Fixtures.member(12, Member.Status.SUSPENDED, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.startRenewal(id)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void startRenewal_rejectsPendingReviewAndReinstatedPendingReviewForPaidAndFreeTiers() {
        UUID paidId = Fixtures.id(16);
        Member paidApplicant = Fixtures.member(16, Member.Status.PENDING_REVIEW, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(paidId)).thenReturn(Optional.of(paidApplicant));

        assertThatThrownBy(() -> service.startRenewal(paidId)).isInstanceOf(IllegalStateException.class);
        paidApplicant.suspend();
        paidApplicant.reinstate(Instant.now());
        assertThat(paidApplicant.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThatThrownBy(() -> service.startRenewal(paidId)).isInstanceOf(IllegalStateException.class);

        UUID freeId = Fixtures.id(17);
        Member freeApplicant = Fixtures.member(17, Member.Status.PENDING_REVIEW, Fixtures.tier("FREE", 0));
        when(members.findByIdForUpdate(freeId)).thenReturn(Optional.of(freeApplicant));

        assertThatThrownBy(() -> service.startRenewal(freeId)).isInstanceOf(IllegalStateException.class);
        freeApplicant.suspend();
        freeApplicant.reinstate(Instant.now());
        assertThat(freeApplicant.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThatThrownBy(() -> service.startRenewal(freeId)).isInstanceOf(IllegalStateException.class);
        assertThat(freeApplicant.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);

        verifyNoInteractions(payments);
        verify(bus, never()).publish(any());

        service.approve(paidId);
        when(payments.start(eq(paidApplicant), eq(Payment.Purpose.JOIN), anyInt(), isNull()))
                .thenReturn(new PaymentCheckoutDTO("ref-approved", "INITIATED", "https://checkout.tap/approved"));
        PaymentCheckoutDTO checkout = service.startRenewal(paidId);
        assertThat(checkout.reference()).isEqualTo("ref-approved");
        verify(payments).start(eq(paidApplicant), eq(Payment.Purpose.JOIN), anyInt(), isNull());
    }

    @Test
    void startRenewal_rejectsRejectedMember() {
        UUID id = Fixtures.id(18);
        Member m = Fixtures.member(18, Member.Status.REJECTED, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.startRenewal(id)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void startRenewal_unknownMemberThrowsNotFound() {
        UUID id = Fixtures.id(999);
        when(members.findByIdForUpdate(id)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.startRenewal(id)).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void expireOverdue_expiresOnlyActiveMembersPastExpiry() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member overdue = Fixtures.member(1, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        overdue.setExpiresAt(now.minusSeconds(1));
        Member future = Fixtures.member(2, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        future.setExpiresAt(now.plus(Duration.ofDays(10)));
        Member suspended = Fixtures.member(3, Member.Status.SUSPENDED, Fixtures.tier("GOLD", 15000));
        suspended.setExpiresAt(now.minus(Duration.ofDays(1)));
        when(members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now)).thenReturn(List.of(overdue));
        when(members.findByIdForUpdate(Fixtures.id(1))).thenReturn(Optional.of(overdue));

        service.expireOverdue(now);

        assertThat(overdue.getStatus()).isEqualTo(Member.Status.EXPIRED);
        assertThat(future.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(suspended.getStatus()).isEqualTo(Member.Status.SUSPENDED);
        verify(kpis).evict();
    }

    @Test
    void expireOverdue_skipsMemberRenewedBeforeLockAcquisition() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member selected = Fixtures.member(1, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        selected.setExpiresAt(now.minusSeconds(1));
        Member renewed = Fixtures.member(1, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        renewed.setExpiresAt(now.plus(Duration.ofDays(365)));
        when(members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now)).thenReturn(List.of(selected));
        when(members.findByIdForUpdate(Fixtures.id(1))).thenReturn(Optional.of(renewed));

        service.expireOverdue(now);

        assertThat(renewed.getStatus()).isEqualTo(Member.Status.ACTIVE);
        verifyNoInteractions(kpis);
    }

    @Test
    void expireOverdue_expiresGracePeriodMemberOnlyAfterGraceWindow() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Instant graceCutoff = now.minus(Member.GRACE_WINDOW);
        Member pastGrace = Fixtures.member(1, Member.Status.GRACE_PERIOD, Fixtures.tier("GOLD", 15000));
        pastGrace.setExpiresAt(graceCutoff.minusSeconds(1));
        Member withinGrace = Fixtures.member(2, Member.Status.GRACE_PERIOD, Fixtures.tier("GOLD", 15000));
        withinGrace.setExpiresAt(now.minus(Duration.ofDays(10)));

        when(members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now)).thenReturn(List.of());
        when(members.findByStatusAndExpiresAtBefore(Member.Status.GRACE_PERIOD, graceCutoff))
                .thenReturn(List.of(pastGrace, withinGrace));
        when(members.findByIdForUpdate(Fixtures.id(1))).thenReturn(Optional.of(pastGrace));
        when(members.findByIdForUpdate(Fixtures.id(2))).thenReturn(Optional.of(withinGrace));

        service.expireOverdue(now);

        assertThat(pastGrace.getStatus()).isEqualTo(Member.Status.EXPIRED);
        assertThat(withinGrace.getStatus()).isEqualTo(Member.Status.GRACE_PERIOD);
        verify(kpis).evict();
    }

    @Test
    void onboard_usesAsciiDigitsUnderArabicLocale() {
        MembershipTier free = Fixtures.tier("FREE", 0);
        when(tiers.findByCode("FREE")).thenReturn(Optional.of(free));
        when(members.existsByEmailIgnoreCase("AR@Example.com")).thenReturn(false);
        when(members.existsByNationalId("1012345678")).thenReturn(false);

        Locale prev = Locale.getDefault();
        Locale.setDefault(Locale.forLanguageTag("ar-EG"));
        try {
            OnboardingDTO.Result res = service.onboard(req("AR@Example.com", "FREE"));
            assertThat(res.membershipNumber()).matches("^ATH-[0-9]{8}$");
            assertThat(Fixtures.member(5, Member.Status.ACTIVE, free).getMembershipNumber())
                    .isEqualTo("ATH-00000005");
        } finally {
            Locale.setDefault(prev);
        }
    }

    @Test
    void calculateProratedFeeHalalas_computesIntegerFiscalYearProration() {
        assertThat(MembershipService.calculateProratedFeeHalalas(0, LocalDate.of(2026, 7, 1))).isZero();
        assertThat(MembershipService.calculateProratedFeeHalalas(75000, LocalDate.of(2026, 1, 1))).isEqualTo(75000);
        int midYear = MembershipService.calculateProratedFeeHalalas(75000, LocalDate.of(2026, 7, 2));
        assertThat(midYear).isBetween(36000, 39000);
        assertThat(midYear % 100).isZero();
        assertThat(MembershipService.calculateProratedFeeHalalas(25000, LocalDate.of(2026, 12, 31))).isGreaterThanOrEqualTo(100);
        // Single SAR rounding avoids double-rounding 149.59 halalas -> 150 -> 200 halalas
        assertThat(MembershipService.calculateProratedFeeHalalas(300, LocalDate.of(2026, 7, 3))).isEqualTo(100);
    }

    @Test
    void startUpgrade_chargesExactFeeDifference_andRequiresLinkedinForAmbassador() {
        UUID id = Fixtures.id(55);
        MembershipTier affiliate = Fixtures.tier("AFFILIATE", 25000);
        MembershipTier ambassador = Fixtures.tier("AMBASSADOR", 75000);
        Member m = Fixtures.member(55, Member.Status.ACTIVE, affiliate);
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));
        when(tiers.findByCode("AMBASSADOR")).thenReturn(Optional.of(ambassador));

        assertThatThrownBy(() -> service.startUpgrade(id, new UpgradeRequestDTO("AMBASSADOR", null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("LinkedIn");

        when(payments.start(m, Payment.Purpose.UPGRADE, 50000, ambassador))
                .thenReturn(new PaymentCheckoutDTO("upg-ref", "CAPTURED", null));

        PaymentCheckoutDTO res = service.startUpgrade(id,
                new UpgradeRequestDTO("AMBASSADOR", "https://www.linkedin.com/in/member55", null));

        assertThat(res.reference()).isEqualTo("upg-ref");
        assertThat(m.getLinkedinUrl()).isEqualTo("https://www.linkedin.com/in/member55");
        verify(payments).start(m, Payment.Purpose.UPGRADE, 50000, ambassador);
    }

    @Test
    void submitBankTransfer_recordsPendingTransferForPendingPaymentCompany() {
        UUID id = Fixtures.id(56);
        MembershipTier goldOrg = Fixtures.tier("GOLD_ORG", 5000000);
        goldOrg.setAudience(Member.AccountType.COMPANY);
        Member m = Fixtures.member(56, Member.Status.PENDING_PAYMENT, goldOrg);
        m.setAccountType(Member.AccountType.COMPANY);
        when(members.findByIdForUpdate(id)).thenReturn(Optional.of(m));

        BankTransferPaymentDTO expected = new BankTransferPaymentDTO(
                Fixtures.id(99), id, m.getMembershipNumber(), m.getFullNameAr(), goldOrg.getNameAr(),
                "JOIN", 2500000, "INITIATED", "SA-TRF-1", null, Instant.now());
        when(payments.submitBankTransfer(eq(m), eq(Payment.Purpose.JOIN), anyInt(), eq("SA-TRF-1"), isNull(), isNull()))
                .thenReturn(expected);

        BankTransferPaymentDTO actual = service.submitBankTransfer(id, new BankTransferRequestDTO("SA-TRF-1", null));
        assertThat(actual.bankTransferReference()).isEqualTo("SA-TRF-1");
    }

    @Test
    void onboard_generatesReferralCodeOnFreeActivation_andRecordsValidReferralGracefully() {
        MembershipTier freeTier = Fixtures.tier("AFFILIATE", 0);
        when(tiers.findByCode("AFFILIATE")).thenReturn(Optional.of(freeTier));

        Member activeReferrer = Fixtures.member(88, Member.Status.ACTIVE, freeTier);
        activeReferrer.setReferralCode("REF-NOURA1");
        Member pendingReferrer = Fixtures.member(89, Member.Status.PENDING_PAYMENT, freeTier);
        pendingReferrer.setReferralCode("REF-PEND99");

        when(members.findByReferralCodeIgnoreCase("REF-NOURA1")).thenReturn(Optional.of(activeReferrer));
        when(members.findByReferralCodeIgnoreCase("REF-PEND99")).thenReturn(Optional.of(pendingReferrer));
        when(members.findByReferralCodeIgnoreCase("UNKNOWN")).thenReturn(Optional.empty());

        OnboardingDTO validRefReq = new OnboardingDTO(
                "حذيفة", "العربي", "Hozayfah", "Alarabi",
                "1012345678", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.MALE,
                "new1@example.com", "StrongPass123!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, "AFFILIATE", null, null, "ref-noura1");

        OnboardingDTO.Result res = service.onboard(validRefReq);
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");

        ArgumentCaptor<Member> memberCaptor = ArgumentCaptor.forClass(Member.class);
        verify(members).save(memberCaptor.capture());

        ArgumentCaptor<ReferralRedemption> refCaptor = ArgumentCaptor.forClass(ReferralRedemption.class);
        verify(referralRedemptions).save(refCaptor.capture());
        assertThat(refCaptor.getValue().getReferrer()).isEqualTo(activeReferrer);
        assertThat(refCaptor.getValue().getPointsAwarded()).isZero();

        // Inactive or unknown referral codes are ignored gracefully without failing onboarding
        OnboardingDTO unknownRefReq = new OnboardingDTO(
                "حذيفة", "العربي", "Hozayfah", "Alarabi",
                "1012345678", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.MALE,
                "new2@example.com", "StrongPass123!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, "AFFILIATE", null, null, "UNKNOWN");
        OnboardingDTO inactiveRefReq = new OnboardingDTO(
                "حذيفة", "العربي", "Hozayfah", "Alarabi",
                "1012345678", "0512345678", LocalDate.of(1995, 5, 15), Member.Gender.MALE,
                "new3@example.com", "StrongPass123!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, "AFFILIATE", null, null, "REF-PEND99");

        assertThat(service.onboard(unknownRefReq).status()).isEqualTo("PENDING_REVIEW");
        assertThat(service.onboard(inactiveRefReq).status()).isEqualTo("PENDING_REVIEW");
        verify(referralRedemptions, org.mockito.Mockito.times(1)).save(any());
    }
}
