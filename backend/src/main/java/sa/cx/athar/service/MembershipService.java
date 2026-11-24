package sa.cx.athar.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Organization;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class MembershipService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final OrganizationRepository organizations;
    private final PasswordEncoder passwordEncoder;
    private final AtharEventBus bus;
    private final PaymentService payments;
    private final MembershipService self;
    private final KpiService kpis;

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             OrganizationRepository organizations, PasswordEncoder passwordEncoder,
                             AtharEventBus bus, PaymentService payments,
                             @Lazy MembershipService self, KpiService kpis) {
        this.members = members;
        this.tiers = tiers;
        this.organizations = organizations;
        this.passwordEncoder = passwordEncoder;
        this.bus = bus;
        this.payments = payments;
        this.self = self;
        this.kpis = kpis;
    }

    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             OrganizationRepository organizations, PasswordEncoder passwordEncoder,
                             AtharEventBus bus, PaymentService payments, KpiService kpis) {
        this(members, tiers, organizations, passwordEncoder, bus, payments, null, kpis);
    }

    @Transactional
    public OnboardingDTO.Result onboard(OnboardingDTO req) {
        MembershipTier tier = tiers.findByCode(req.tierCode())
                .filter(t -> t.getStatus() == MembershipTier.Status.PUBLISHED
                        && t.getVisibility() == MembershipTier.Visibility.PUBLIC)
                .orElseThrow(() -> new IllegalArgumentException("Unknown tier: " + req.tierCode()));
        Member.AccountType accountType = req.resolvedAccountType();
        if (tier.getAudience() != accountType) {
            throw new IllegalArgumentException(
                    "Tier " + tier.getCode() + " is not available for " + accountType + " accounts");
        }
        if (members.existsByEmailIgnoreCase(req.email())) {
            throw new IllegalStateException("Email already registered");
        }
        String nationalId = req.nationalId().strip();
        if (members.existsByNationalId(nationalId)) {
            throw new IllegalStateException("National ID already registered");
        }

        Organization org = null;
        if (accountType == Member.AccountType.COMPANY) {
            OnboardingDTO.CompanyInfo c = req.company();
            if (c == null) {
                throw new IllegalArgumentException("Company details are required for company accounts");
            }
            String unified = c.unifiedNumber().strip();
            if (organizations.existsByUnifiedNumber(unified)) {
                throw new IllegalStateException("Organization unified number already registered");
            }
            org = new Organization();
            org.setCompanyName(c.companyName().strip());
            org.setUnifiedNumber(unified);
            org.setRepresentativeName(c.representativeName().strip());
            org.setRepresentativeMobile(OnboardingDTO.normalizeSaudiPhone(c.representativeMobile()));
            org = organizations.save(org);
        }

        Member m = new Member();
        // ponytail: random 8-digit number, unique constraint catches the rare collision; switch to a DB sequence if volume grows.
        m.setMembershipNumber(String.format(Locale.ROOT, "ATH-%08d", RANDOM.nextInt(100_000_000)));
        m.setFirstNameAr(req.firstNameAr().strip());
        m.setLastNameAr(req.lastNameAr().strip());
        m.setFullNameAr(req.resolvedFullNameAr());
        m.setFirstNameEn(blankToNull(req.firstNameEn()));
        m.setLastNameEn(blankToNull(req.lastNameEn()));
        m.setFullNameEn(req.resolvedFullNameEn());
        m.setNationalId(nationalId);
        m.setBirthDate(req.birthDate());
        m.setGender(req.gender());
        m.setEmail(req.email().strip().toLowerCase(Locale.ROOT));
        m.setPhone(OnboardingDTO.normalizeSaudiPhone(req.phone()));
        m.setPasswordHash(passwordEncoder.encode(req.password()));
        m.setTier(tier);
        m.setAccountType(accountType);
        m.setOrganization(org);
        m.setAgreedPrivacy(Boolean.TRUE.equals(req.agreedPrivacy()));
        m.setAgreedTerms(Boolean.TRUE.equals(req.agreedTerms()));
        m.setNewsletterOptIn(req.resolvedNewsletterOptIn());
        m.setQrToken(UUID.randomUUID().toString());
        String ref = UUID.randomUUID().toString();
        m.setStatus(Member.Status.PENDING_REVIEW);
        m.setPaymentReference(ref);
        members.save(m);
        evictKpisAfterCommit();
        return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), ref, null);
    }

    private static String blankToNull(String raw) {
        return (raw == null || raw.isBlank()) ? null : raw.strip();
    }

    @Transactional
    public PaymentCheckoutDTO startRenewal(UUID memberId) {
        Member m = lockAndRefresh(memberId);
        if (m.getStatus() == Member.Status.PENDING_PAYMENT) {
            if (m.getTier().getAnnualFeeHalalas() == 0) {
                Instant now = Instant.now();
                m.activate(now);
                bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
                return new PaymentCheckoutDTO(UUID.randomUUID().toString(), Payment.Status.CAPTURED.name(), null);
            }
            PaymentCheckoutDTO checkout = payments.start(m, Payment.Purpose.JOIN);
            m.setPaymentReference(checkout.reference());
            return checkout;
        }
        if (m.getStatus() != Member.Status.ACTIVE
                && m.getStatus() != Member.Status.EXPIRED
                && m.getStatus() != Member.Status.GRACE_PERIOD) {
            throw new IllegalStateException("Cannot renew member in status " + m.getStatus());
        }
        if (m.getTier().getAnnualFeeHalalas() == 0) {
            (self != null ? self : this).renew(memberId);
            return new PaymentCheckoutDTO(UUID.randomUUID().toString(), Payment.Status.CAPTURED.name(), null);
        }
        return payments.start(m, Payment.Purpose.RENEW);
    }

    @Transactional
    public void renew(UUID memberId) {
        Member m = lockAndRefresh(memberId);
        Instant now = Instant.now();
        m.renew(now);
        bus.publish(new MemberRenewedEvent(m.getId(), m.getExpiresAt(), now));
    }

    private Member lockAndRefresh(UUID memberId) {
        if (entityManager != null) {
            entityManager.flush();
        }
        Member m = members.findByIdForUpdate(memberId).orElseThrow();
        if (entityManager != null) {
            entityManager.refresh(m);
        }
        return m;
    }

    /** Staff approves a PENDING_REVIEW application: paid tiers move to PENDING_PAYMENT, 0-fee tiers activate immediately. */
    @Transactional
    public Member approve(UUID memberId) {
        Member m = lockAndRefresh(memberId);
        if (m.getRole() != Member.Role.MEMBER) {
            throw new IllegalArgumentException("Staff accounts are managed outside the applications registry");
        }
        m.approve();
        if (m.getTier().getAnnualFeeHalalas() == 0) {
            Instant now = Instant.now();
            m.activate(now);
            bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
        }
        evictKpisAfterCommit();
        return m;
    }

    /** Staff rejects a PENDING_REVIEW application (terminal; login disabled). */
    @Transactional
    public Member reject(UUID memberId) {
        Member m = lockAndRefresh(memberId);
        if (m.getRole() != Member.Role.MEMBER) {
            throw new IllegalArgumentException("Staff accounts are managed outside the applications registry");
        }
        m.reject();
        evictKpisAfterCommit();
        return m;
    }

    /** Staff-only: new tier starts hidden so it can be reviewed before publishing. */
    @Transactional
    public MembershipTier createDraftTier(String code, String nameAr, String nameEn, int annualFeeHalalas) {
        return createDraftTier(code, nameAr, nameEn, annualFeeHalalas, Member.AccountType.INDIVIDUAL);
    }

    /** Staff-only: new tier starts hidden so it can be reviewed before publishing. */
    @Transactional
    public MembershipTier createDraftTier(String code, String nameAr, String nameEn, int annualFeeHalalas,
                                          Member.AccountType audience) {
        if (tiers.existsByCode(code)) throw new IllegalStateException("Tier code exists: " + code);
        MembershipTier t = new MembershipTier();
        t.setCode(code);
        t.setNameAr(nameAr);
        t.setNameEn(nameEn);
        t.setAnnualFeeHalalas(annualFeeHalalas);
        t.setAudience(audience != null ? audience : Member.AccountType.INDIVIDUAL);
        t.setStatus(MembershipTier.Status.DRAFT);
        t.setVisibility(MembershipTier.Visibility.PRIVATE);
        return tiers.save(t);
    }

    @Scheduled(cron = "0 0 0 * * ?", zone = "Asia/Riyadh")
    @Transactional
    public void expireOverdueMemberships() {
        (self != null ? self : this).expireOverdue(Instant.now());
    }

    @Transactional
    void expireOverdue(Instant now) {
        Instant graceCutoff = now.minus(Member.GRACE_WINDOW);
        List<Member> activeCandidates = members.findByStatusAndExpiresAtBefore(Member.Status.ACTIVE, now);
        List<Member> graceCandidates = members.findByStatusAndExpiresAtBefore(Member.Status.GRACE_PERIOD, graceCutoff);
        if (activeCandidates.isEmpty() && graceCandidates.isEmpty()) return;

        Set<UUID> uniqueIds = new HashSet<>(activeCandidates.size() + graceCandidates.size());
        for (Member m : activeCandidates) {
            uniqueIds.add(m.getId());
            if (entityManager != null) {
                entityManager.detach(m);
            }
        }
        for (Member m : graceCandidates) {
            uniqueIds.add(m.getId());
            if (entityManager != null) {
                entityManager.detach(m);
            }
        }
        List<UUID> ids = new ArrayList<>(uniqueIds);
        ids.sort(Comparator.nullsLast(Comparator.naturalOrder()));

        boolean expiredAny = false;
        for (UUID id : ids) {
            Member locked = (id == null ? Optional.<Member>empty() : members.findByIdForUpdate(id)).orElse(null);
            if (locked != null && locked.getExpiresAt() != null
                    && ((locked.getStatus() == Member.Status.ACTIVE && locked.getExpiresAt().isBefore(now))
                        || (locked.getStatus() == Member.Status.GRACE_PERIOD && locked.getExpiresAt().isBefore(graceCutoff)))) {
                locked.expire();
                expiredAny = true;
            }
        }
        if (expiredAny) {
            evictKpisAfterCommit();
        }
    }

    private void evictKpisAfterCommit() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    kpis.evict();
                }
            });
        } else {
            kpis.evict();
        }
    }
}
