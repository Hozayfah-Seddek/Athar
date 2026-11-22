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
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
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

    @Autowired
    private MemberRepository members;

    @Autowired
    private MembershipTierRepository tiers;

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
        Long id = overdue.getId();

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
        Long id = overdue.getId();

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
    void renew_concurrentRenewalsBothExtendExpiry() throws Exception {
        Instant initialExpiry = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.MICROS);
        Member m = persistMember("ATH-00000031", "concurrent-renew@athar.cx.sa", Member.Status.ACTIVE, initialExpiry);
        Long id = m.getId();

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

        CompletableFuture<Void> f1 = CompletableFuture.runAsync(task);
        CompletableFuture<Void> f2 = CompletableFuture.runAsync(task);
        assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
        start.countDown();
        CompletableFuture.allOf(f1, f2).get(10, TimeUnit.SECONDS);

        Member reloaded = txTemplate.execute(tx -> members.findById(id).orElseThrow());
        assertThat(reloaded.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(reloaded.getExpiresAt()).isEqualTo(initialExpiry.plus(Duration.ofDays(730)));
    }

    @Test
    void renew_staleMemberInEnclosingTransactionThrowsVersionConflict() {
        Instant initialExpiry = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.MICROS);
        Member m = persistMember("ATH-00000041", "stale-renew@athar.cx.sa", Member.Status.ACTIVE, initialExpiry);
        Long id = m.getId();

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
        Long id = m.getId();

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
    void onboard_rollsBackMemberOnPaymentGatewayFailure_allowingRetryWithSameEmail() {
        when(passwordEncoder.encode("StrongPass2026!")).thenReturn("{bcrypt}hashed");
        AtomicInteger attempts = new AtomicInteger();
        when(paymentService.start(any(Member.class), eq(Payment.Purpose.JOIN))).thenAnswer(inv -> {
            Member persisted = inv.getArgument(0);
            assertThat(persisted.getId()).isNotNull();
            if (attempts.incrementAndGet() == 1) {
                throw new PaymentGatewayException("Tap returned 502");
            }
            return new PaymentCheckoutDTO("ref-retry-1", "INITIATED", "https://checkout.tap.company/pay/retry");
        });

        OnboardingDTO req = new OnboardingDTO(
                "سارة العتيبي", "Sara Al-Otaibi", "retry-502@athar.cx.sa", "0512345678", "StrongPass2026!", "GOLD");

        assertThatThrownBy(() -> membershipService.onboard(req))
                .isInstanceOf(PaymentGatewayException.class);
        assertThat(members.existsByEmailIgnoreCase("retry-502@athar.cx.sa")).isFalse();

        OnboardingDTO.Result retryResult = membershipService.onboard(req);
        assertThat(retryResult.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(retryResult.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/retry");
        assertThat(members.existsByEmailIgnoreCase("retry-502@athar.cx.sa")).isTrue();
    }

    @Test
    void pendingPaymentMemberWithoutCheckoutUrl_canLoadDashboardAndStartPaymentViaRenewal() {
        Member pending = persistMember("ATH-00000099", "pending-recover@athar.cx.sa", Member.Status.PENDING_PAYMENT, null);

        Member found = members.findByEmailIgnoreCase("pending-recover@athar.cx.sa").orElseThrow();
        MemberDashboardDTO dashboard = MemberDashboardDTO.of(found);
        assertThat(dashboard.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(dashboard.tierCode()).isEqualTo("GOLD");
        assertThat(dashboard.badges()).isEmpty();

        when(paymentService.start(any(Member.class), eq(Payment.Purpose.JOIN)))
                .thenReturn(new PaymentCheckoutDTO("ref-recover-1", "INITIATED", "https://checkout.tap.company/pay/recover"));

        PaymentCheckoutDTO checkout = membershipService.startRenewal(pending.getId());
        assertThat(checkout.checkoutUrl()).isEqualTo("https://checkout.tap.company/pay/recover");
        assertThat(checkout.reference()).isEqualTo("ref-recover-1");

        Member reloaded = txTemplate.execute(tx -> members.findById(pending.getId()).orElseThrow());
        assertThat(reloaded.getPaymentReference()).isEqualTo("ref-recover-1");
    }
}
