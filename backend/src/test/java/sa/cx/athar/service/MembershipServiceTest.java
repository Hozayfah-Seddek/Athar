package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class MembershipServiceTest {

    private MemberRepository members;
    private MembershipTierRepository tiers;
    private PasswordEncoder passwordEncoder;
    private AtharEventBus bus;
    private PaymentService payments;
    private KpiService kpis;
    private MembershipService service;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        tiers = mock(MembershipTierRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        bus = mock(AtharEventBus.class);
        payments = mock(PaymentService.class);
        kpis = mock(KpiService.class);
        service = new MembershipService(members, tiers, passwordEncoder, bus, payments, kpis);

        when(passwordEncoder.encode(any())).thenReturn("{bcrypt}hashed");
        when(members.save(any(Member.class))).thenAnswer(inv -> {
            Member m = inv.getArgument(0);
            if (m.getId() == null) m.setId(42L);
            return m;
        });
    }

    private static OnboardingDTO req(String email, String tierCode) {
        return new OnboardingDTO("حذيفة", "Hozayfah", email, "0512345678", "StrongPass123!", tierCode);
    }

    @Test
    void onboard_paidTier_delegatesToPaymentService_setsReference_returnsCheckoutUrl() {
        MembershipTier gold = Fixtures.tier("GOLD", 15000);
        when(tiers.findByCode("GOLD")).thenReturn(Optional.of(gold));
        when(members.existsByEmailIgnoreCase("Hoz@Example.com")).thenReturn(false);
        when(payments.start(any(Member.class), eq(Payment.Purpose.JOIN)))
                .thenReturn(new PaymentCheckoutDTO("pay-ref-99", "INITIATED", "https://checkout.tap.company/pay/99"));

        OnboardingDTO.Result res = service.onboard(req("Hoz@Example.com", "GOLD"));

        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        Member m = saved.getValue();
        assertThat(m.getEmail()).isEqualTo("hoz@example.com");
        assertThat(m.getPasswordHash()).isEqualTo("{bcrypt}hashed");
        assertThat(m.getMembershipNumber()).matches("^ATH-\\d{8}$");
        assertThat(m.getPaymentReference()).isEqualTo("pay-ref-99");
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);

        assertThat(res.membershipNumber()).isEqualTo(m.getMembershipNumber());
        assertThat(res.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(res.paymentReference()).isEqualTo("pay-ref-99");
        assertThat(res.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/99");
        verify(bus, never()).publish(any());
    }

    @Test
    void onboard_freeTier_activatesImmediately_withoutCallingPaymentService() {
        MembershipTier free = Fixtures.tier("FREE", 0);
        when(tiers.findByCode("FREE")).thenReturn(Optional.of(free));
        when(members.existsByEmailIgnoreCase("free@example.com")).thenReturn(false);
        Instant before = Instant.now();

        OnboardingDTO.Result res = service.onboard(req("free@example.com", "FREE"));

        verifyNoInteractions(payments);
        ArgumentCaptor<Member> saved = ArgumentCaptor.forClass(Member.class);
        verify(members).save(saved.capture());
        Member m = saved.getValue();
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(Duration.ofDays(365)), Instant.now().plus(Duration.ofDays(365)));
        assertThat(m.getPaymentReference()).isNotBlank();
        assertThat(res.status()).isEqualTo("ACTIVE");
        assertThat(res.checkoutUrl()).isNull();
        assertThat(res.paymentReference()).isEqualTo(m.getPaymentReference());

        ArgumentCaptor<MemberJoinedEvent> evt = ArgumentCaptor.forClass(MemberJoinedEvent.class);
        verify(bus).publish(evt.capture());
        assertThat(evt.getValue().memberId()).isEqualTo(42L);
        assertThat(evt.getValue().tierCode()).isEqualTo("FREE");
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
        for (Member.Status status : new Member.Status[]{Member.Status.ACTIVE, Member.Status.EXPIRED}) {
            Member m = Fixtures.member(10L, status, Fixtures.tier("GOLD", 15000));
            when(members.findByIdForUpdate(10L)).thenReturn(Optional.of(m));
            when(payments.start(m, Payment.Purpose.RENEW))
                    .thenReturn(new PaymentCheckoutDTO("ren-ref", "INITIATED", "https://checkout.tap/ren"));

            PaymentCheckoutDTO dto = service.startRenewal(10L);

            assertThat(dto.reference()).isEqualTo("ren-ref");
            assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap/ren");
        }
    }

    @Test
    void startRenewal_freeTier_renewsDirectlyWithoutPaymentService() {
        Member m = Fixtures.member(11L, Member.Status.ACTIVE, Fixtures.tier("FREE", 0));
        Instant oldExpiry = Instant.now().plus(Duration.ofDays(30));
        m.setExpiresAt(oldExpiry);
        when(members.findByIdForUpdate(11L)).thenReturn(Optional.of(m));

        PaymentCheckoutDTO dto = service.startRenewal(11L);

        verifyNoInteractions(payments);
        assertThat(dto.status()).isEqualTo("CAPTURED");
        assertThat(dto.checkoutUrl()).isNull();
        assertThat(dto.reference()).isNotBlank();
        assertThat(m.getExpiresAt()).isEqualTo(oldExpiry.plus(Duration.ofDays(365)));
        verify(bus).publish(any(MemberRenewedEvent.class));
    }

    @Test
    void startRenewal_allowsPendingPaymentMemberToResumePayment() {
        Member m = Fixtures.member(12L, Member.Status.PENDING_PAYMENT, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(12L)).thenReturn(Optional.of(m));
        when(payments.start(m, Payment.Purpose.JOIN)).thenReturn(
                new PaymentCheckoutDTO("ref-new", "INITIATED", "https://checkout.tap.company/pay/123"));

        PaymentCheckoutDTO dto = service.startRenewal(12L);

        assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/123");
        assertThat(m.getPaymentReference()).isEqualTo("ref-new");
        verify(payments).start(m, Payment.Purpose.JOIN);
    }

    @Test
    void startRenewal_rejectsSuspendedMember() {
        Member m = Fixtures.member(12L, Member.Status.SUSPENDED, Fixtures.tier("GOLD", 15000));
        when(members.findByIdForUpdate(12L)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.startRenewal(12L)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void startRenewal_unknownMemberThrowsNotFound() {
        when(members.findByIdForUpdate(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.startRenewal(999L)).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void expireOverdue_expiresOnlyActiveMembersPastExpiry() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member overdue = Fixtures.member(1L, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        overdue.setExpiresAt(now.minusSeconds(1));
        Member future = Fixtures.member(2L, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        future.setExpiresAt(now.plus(Duration.ofDays(10)));
        Member suspended = Fixtures.member(3L, Member.Status.SUSPENDED, Fixtures.tier("GOLD", 15000));
        suspended.setExpiresAt(now.minus(Duration.ofDays(1)));
        when(members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now)).thenReturn(List.of(overdue));
        when(members.findByIdForUpdate(1L)).thenReturn(Optional.of(overdue));

        service.expireOverdue(now);

        assertThat(overdue.getStatus()).isEqualTo(Member.Status.EXPIRED);
        assertThat(future.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(suspended.getStatus()).isEqualTo(Member.Status.SUSPENDED);
        verify(kpis).evict();
    }

    @Test
    void expireOverdue_skipsMemberRenewedBeforeLockAcquisition() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member selected = Fixtures.member(1L, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        selected.setExpiresAt(now.minusSeconds(1));
        Member renewed = Fixtures.member(1L, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        renewed.setExpiresAt(now.plus(Duration.ofDays(365)));
        when(members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now)).thenReturn(List.of(selected));
        when(members.findByIdForUpdate(1L)).thenReturn(Optional.of(renewed));

        service.expireOverdue(now);

        assertThat(renewed.getStatus()).isEqualTo(Member.Status.ACTIVE);
        verifyNoInteractions(kpis);
    }

    @Test
    void onboard_usesAsciiDigitsUnderArabicLocale() {
        MembershipTier free = Fixtures.tier("FREE", 0);
        when(tiers.findByCode("FREE")).thenReturn(Optional.of(free));
        when(members.existsByEmailIgnoreCase("AR@Example.com")).thenReturn(false);

        Locale prev = Locale.getDefault();
        Locale.setDefault(Locale.forLanguageTag("ar-EG"));
        try {
            OnboardingDTO.Result res = service.onboard(req("AR@Example.com", "FREE"));
            assertThat(res.membershipNumber()).matches("^ATH-[0-9]{8}$");
            assertThat(Fixtures.member(5L, Member.Status.ACTIVE, free).getMembershipNumber())
                    .isEqualTo("ATH-00000005");
        } finally {
            Locale.setDefault(prev);
        }
    }
}
