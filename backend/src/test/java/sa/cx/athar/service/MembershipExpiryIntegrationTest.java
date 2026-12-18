package sa.cx.athar.service;

import jakarta.persistence.OptimisticLockException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import sa.cx.athar.dto.ApplicationRowDTO;
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DataJpaTest(properties = {
        "spring.flyway.enabled=false",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.datasource.url=jdbc:h2:mem:athar_expiry_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "athar.ai.enabled=false"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({MembershipService.class, AtharEventBus.class, MembershipExpiryIntegrationTest.SelectionHookConfig.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class MembershipExpiryIntegrationTest {

    private static final AtomicReference<Runnable> AFTER_SELECT_OVERDUE = new AtomicReference<>();

    @TestConfiguration
    static class SelectionHookConfig {
        @Bean
        BeanPostProcessor memberRepoHook() {
            return new BeanPostProcessor() {
                @Override
                public Object postProcessAfterInitialization(Object bean, String beanName) {
                    if (!(bean instanceof MemberRepository target)) return bean;
                    return Proxy.newProxyInstance(
                            MemberRepository.class.getClassLoader(),
                            new Class<?>[]{MemberRepository.class},
                            (proxy, method, args) -> {
                                Object result;
                                try {
                                    result = method.invoke(target, args);
                                } catch (InvocationTargetException e) {
                                    throw e.getTargetException();
                                }
                                if ("findByStatusAndExpiresAtBefore".equals(method.getName())) {
                                    Runnable hook = AFTER_SELECT_OVERDUE.getAndSet(null);
                                    if (hook != null) hook.run();
                                }
                                return result;
                            });
                }
            };
        }
    }

    @MockitoBean
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private PaymentService paymentService;

    @MockitoBean
    private KpiService kpis;

    @MockitoBean
    private sa.cx.athar.repository.ReferralRedemptionRepository referralRedemptions;

    @Autowired
    private MemberRepository members;

    @Autowired
    private MembershipTierRepository tiers;

    @Autowired
    private OrganizationRepository organizations;

    @Autowired
    private MembershipService membershipService;

    @Autowired
    private TransactionTemplate txTemplate;

    private MembershipTier tier;

    @BeforeEach
    void setUp() {
        AFTER_SELECT_OVERDUE.set(null);
        cleanDb();
        tier = txTemplate.execute(status -> {
            MembershipTier t = new MembershipTier();
            t.setCode("GOLD");
            t.setNameAr("ذهبية");
            t.setNameEn("Gold");
            t.setAnnualFeeHalalas(30_000);
            t.setStatus(MembershipTier.Status.PUBLISHED);
            t.setVisibility(MembershipTier.Visibility.PUBLIC);
            return tiers.save(t);
        });
    }

    @AfterEach
    void tearDown() {
        AFTER_SELECT_OVERDUE.set(null);
        cleanDb();
    }

    private void cleanDb() {
        txTemplate.executeWithoutResult(status -> {
            members.deleteAllInBatch();
            organizations.deleteAllInBatch();
            tiers.deleteAllInBatch();
        });
    }

    private Member persistMember(String num, String email, Member.Status status, Instant expiresAt) {
        return txTemplate.execute(tx -> {
            Member m = new Member();
            m.setMembershipNumber(num);
            m.setFullNameAr("عضو اختبار");
            m.setEmail(email);
            m.setPasswordHash("{noop}pass");
            m.setRole(Member.Role.MEMBER);
            m.setTier(tier);
            m.setStatus(status);
            m.setExpiresAt(expiresAt);
            return members.save(m);
        });
    }

    @Test
    void findByStatusAndExpiresAtBefore_returnsOnlyOverdueActiveMember() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member overdue = persistMember("ATH-00000001", "overdue@athar.cx.sa", Member.Status.ACTIVE, now.minus(Duration.ofHours(1)));
        persistMember("ATH-00000002", "future@athar.cx.sa", Member.Status.ACTIVE, now.plus(Duration.ofDays(10)));
        persistMember("ATH-00000003", "suspended@athar.cx.sa", Member.Status.SUSPENDED, now.minus(Duration.ofDays(1)));

        List<Member> found = members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now);

        assertThat(found).extracting(Member::getId).containsExactly(overdue.getId());
    }

    @Test
    void expireOverdue_preservesConcurrentRenewalCommittedBetweenSelectionAndExpiry() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member overdue = persistMember("ATH-00000011", "renew-race@athar.cx.sa", Member.Status.ACTIVE, now.minus(Duration.ofHours(1)));
        UUID id = overdue.getId();

        AFTER_SELECT_OVERDUE.set(() -> {
            try {
                CompletableFuture.runAsync(() -> membershipService.renew(id)).get();
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        });

        membershipService.expireOverdue(now);

        Member reloaded = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reloaded.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(reloaded.getExpiresAt()).isAfter(now);
    }

    @Test
    void expireOverdue_evictsKpisAfterCommit() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member overdue = persistMember("ATH-00000021", "post-commit@athar.cx.sa", Member.Status.ACTIVE, now.minus(Duration.ofHours(1)));
        UUID id = overdue.getId();

        doAnswer(inv -> {
            Member committed = CompletableFuture.supplyAsync(
                    () -> txTemplate.execute(tx -> members.findById(id).orElseThrow())).get();
            assertThat(committed.getStatus()).isEqualTo(Member.Status.EXPIRED);
            return null;
        }).when(kpis).evict();

        membershipService.expireOverdue(now);

        verify(kpis).evict();
    }

    @Test
    void expireOverdue_expiresGracePeriodOnlyAfterGraceWindow() {
        Instant now = Instant.parse("2026-06-01T00:00:00Z");
        Member withinGrace = persistMember("ATH-00000022", "within-grace@athar.cx.sa", Member.Status.GRACE_PERIOD,
                now.minus(Duration.ofDays(10)));
        Member pastGrace = persistMember("ATH-00000023", "past-grace@athar.cx.sa", Member.Status.GRACE_PERIOD,
                now.minus(Duration.ofDays(31)));

        membershipService.expireOverdue(now);

        Member reloadedWithin = txTemplate.execute(tx -> members.findById(withinGrace.getId()).orElseThrow());
        Member reloadedPast = txTemplate.execute(tx -> members.findById(pastGrace.getId()).orElseThrow());
        assertThat(reloadedWithin.getStatus()).isEqualTo(Member.Status.GRACE_PERIOD);
        assertThat(reloadedPast.getStatus()).isEqualTo(Member.Status.EXPIRED);
        verify(kpis).evict();
    }

    @Test
    void renew_concurrentRenewalsBothExtendExpiry() throws Exception {
        Instant initialExpiry = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.MICROS);
        Member m = persistMember("ATH-00000031", "concurrent-renew@athar.cx.sa", Member.Status.ACTIVE, initialExpiry);
        UUID id = m.getId();

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        Runnable task = () -> {
            ready.countDown();
            try {
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Timed out waiting to start");
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new RuntimeException(e);
            }
            membershipService.renew(id);
        };

        ExecutorService pool = Executors.newFixedThreadPool(2, runnable -> {
            Thread thread = new Thread(runnable, "membership-renew-test");
            thread.setDaemon(true);
            return thread;
        });
        CompletableFuture<Void> f1 = null;
        CompletableFuture<Void> f2 = null;
        Throwable testFailure = null;
        try {
            f1 = CompletableFuture.runAsync(task, pool);
            f2 = CompletableFuture.runAsync(task, pool);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            CompletableFuture.allOf(f1, f2).get(10, TimeUnit.SECONDS);
        } catch (Exception | Error failure) {
            testFailure = failure;
            throw failure;
        } finally {
            start.countDown();
            if (f1 != null) f1.cancel(true);
            if (f2 != null) f2.cancel(true);
            pool.shutdownNow();
            try {
                if (!pool.awaitTermination(5, TimeUnit.SECONDS)) {
                    IllegalStateException cleanupFailure =
                            new IllegalStateException("Renewal executor did not terminate within five seconds");
                    if (testFailure != null) {
                        testFailure.addSuppressed(cleanupFailure);
                    } else {
                        throw cleanupFailure;
                    }
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                if (testFailure != null) {
                    testFailure.addSuppressed(interrupted);
                } else {
                    throw interrupted;
                }
            }
        }

        Member reloaded = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reloaded.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(reloaded.getExpiresAt()).isEqualTo(initialExpiry.plus(Duration.ofDays(730)));
    }

    @Test
    void renew_staleMemberInEnclosingTransactionThrowsVersionConflict() {
        Instant initialExpiry = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.MICROS);
        Member m = persistMember("ATH-00000041", "stale-renew@athar.cx.sa", Member.Status.ACTIVE, initialExpiry);
        UUID id = m.getId();

        assertThatThrownBy(() -> txTemplate.executeWithoutResult(tx -> {
            Member stale = members.findById(id).orElseThrow();
            assertThat(stale.getExpiresAt()).isEqualTo(initialExpiry);

            try {
                CompletableFuture.runAsync(() -> membershipService.renew(id)).get(10, TimeUnit.SECONDS);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }

            membershipService.renew(id);
        })).isInstanceOfAny(ObjectOptimisticLockingFailureException.class, OptimisticLockException.class);

        Member reloaded = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reloaded.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(reloaded.getExpiresAt()).isEqualTo(initialExpiry.plus(Duration.ofDays(365)));
    }

    @Test
    void renew_dirtyStaleMemberVersionConflictPreventsOverwritingConcurrentRenewal() {
        Instant initialExpiry = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.MICROS);
        Member m = persistMember("ATH-00000051", "dirty-stale-renew@athar.cx.sa", Member.Status.ACTIVE, initialExpiry);
        UUID id = m.getId();

        assertThatThrownBy(() -> txTemplate.executeWithoutResult(tx -> {
            Member stale = members.findById(id).orElseThrow();
            stale.setFullNameAr("اسم محدث قبل التجديد");

            try {
                CompletableFuture.runAsync(() -> membershipService.renew(id)).get(10, TimeUnit.SECONDS);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }

            membershipService.renew(id);
        })).isInstanceOfAny(ObjectOptimisticLockingFailureException.class, OptimisticLockException.class);

        Member reloaded = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reloaded.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(reloaded.getExpiresAt()).isEqualTo(initialExpiry.plus(Duration.ofDays(365)));
        assertThat(reloaded.getFullNameAr()).isEqualTo("عضو اختبار");
    }

    @Test
    void onboard_individualPaidTier_waitsForStaffApprovalBeforePayment() {
        when(passwordEncoder.encode("StrongPass2026!")).thenReturn("{bcrypt}hashed");

        OnboardingDTO req = new OnboardingDTO(
                "سارة", "العتيبي", "Sara", "Al-Otaibi",
                "1012345678", "0512345678", LocalDate.of(1994, 5, 20), Member.Gender.FEMALE,
                "review-flow@athar.cx.sa", "StrongPass2026!", true, true, false,
                Member.AccountType.INDIVIDUAL, null, "GOLD");

        OnboardingDTO.Result res = membershipService.onboard(req);
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");
        assertThat(res.checkoutUrl()).isNull();

        Member persisted = members.findByEmailIgnoreCase("review-flow@athar.cx.sa").orElseThrow();
        assertThat(persisted.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThat(members.search(Member.Role.MEMBER, java.util.EnumSet.of(Member.Status.PENDING_REVIEW),
                "%", org.springframework.data.domain.PageRequest.of(0, 20)).getContent())
                .anyMatch(m -> m.getId().equals(persisted.getId()));

        Member approved = membershipService.approve(persisted.getId());
        assertThat(approved.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);

        when(paymentService.start(any(Member.class), eq(Payment.Purpose.JOIN), anyInt(), isNull()))
                .thenReturn(new PaymentCheckoutDTO("ref-ind-after-approve", "INITIATED", "https://checkout.tap.company/pay/ind"));
        PaymentCheckoutDTO checkout = membershipService.startRenewal(persisted.getId());
        assertThat(checkout.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/ind");
    }

    @Test
    void onboard_companyAccount_persistsOrganizationAndLinksPendingReviewMember() {
        when(passwordEncoder.encode("StrongPass2026!")).thenReturn("{bcrypt}hashed");
        txTemplate.executeWithoutResult(status -> {
            MembershipTier corp = new MembershipTier();
            corp.setCode("SUPPORTER");
            corp.setNameAr("داعم");
            corp.setNameEn("Supporter");
            corp.setAnnualFeeHalalas(10_000_000);
            corp.setAudience(Member.AccountType.COMPANY);
            corp.setStatus(MembershipTier.Status.PUBLISHED);
            corp.setVisibility(MembershipTier.Visibility.PUBLIC);
            tiers.save(corp);
        });

        OnboardingDTO req = new OnboardingDTO(
                "خالد", "الحربي", "Khalid", "Alharbi",
                "1099887766", "0551234567", LocalDate.of(1989, 11, 2), Member.Gender.MALE,
                "co-502@athar.cx.sa", "StrongPass2026!", true, true, true,
                Member.AccountType.COMPANY,
                new OnboardingDTO.CompanyInfo("شركة أثر", "7009988776", "خالد الحربي", "0551234567"),
                "SUPPORTER");

        OnboardingDTO.Result res = membershipService.onboard(req);
        assertThat(res.status()).isEqualTo("PENDING_REVIEW");
        assertThat(organizations.existsByUnifiedNumber("7009988776")).isTrue();

        Member persisted = members.findByEmailIgnoreCase("co-502@athar.cx.sa").orElseThrow();
        MemberDashboardDTO dash = MemberDashboardDTO.of(persisted);
        ApplicationRowDTO row = ApplicationRowDTO.of(persisted);
        assertThat(dash.fullNameAr()).isEqualTo("خالد الحربي");
        assertThat(row.fullNameAr()).isEqualTo("خالد الحربي");
    }

    @Test
    void pendingPaymentMemberWithoutCheckoutUrl_canLoadDashboardAndStartPaymentViaRenewal() {
        Member pending = persistMember("ATH-00000099", "pending-recover@athar.cx.sa", Member.Status.PENDING_PAYMENT, null);

        Member found = members.findByEmailIgnoreCase("pending-recover@athar.cx.sa").orElseThrow();
        MemberDashboardDTO dashboard = MemberDashboardDTO.of(found);
        assertThat(dashboard.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(dashboard.tierCode()).isEqualTo("GOLD");
        assertThat(dashboard.badges()).isEmpty();

        when(paymentService.start(any(Member.class), eq(Payment.Purpose.JOIN), anyInt(), isNull()))
                .thenReturn(new PaymentCheckoutDTO("ref-recover-1", "INITIATED", "https://checkout.tap.company/pay/recover"));

        PaymentCheckoutDTO checkout = membershipService.startRenewal(pending.getId());
        assertThat(checkout.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/recover");
        assertThat(checkout.reference()).isEqualTo("ref-recover-1");

        Member reloaded = txTemplate.execute(tx -> members.findById(pending.getId()).orElseThrow());
        assertThat(reloaded.getPaymentReference()).isEqualTo("ref-recover-1");
    }

    @Test
    void pendingReviewSuspendAndReinstate_persistsApprovalGateAcrossTransactions() {
        Member applicant = persistMember("ATH-00000101", "suspend-review@athar.cx.sa", Member.Status.PENDING_REVIEW, null);
        UUID id = applicant.getId();

        txTemplate.executeWithoutResult(tx -> {
            Member m = members.findByIdForUpdate(id).orElseThrow();
            m.suspend();
        });

        Member suspended = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(suspended.getStatus()).isEqualTo(Member.Status.SUSPENDED);
        assertThat(suspended.getSuspendedFromStatus()).isEqualTo(Member.Status.PENDING_REVIEW);

        txTemplate.executeWithoutResult(tx -> {
            Member m = members.findByIdForUpdate(id).orElseThrow();
            m.reinstate(Instant.now());
        });

        Member reinstated = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reinstated.getStatus()).isEqualTo(Member.Status.PENDING_REVIEW);
        assertThat(reinstated.getSuspendedFromStatus()).isNull();
    }
}
