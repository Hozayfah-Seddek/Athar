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
import sa.cx.athar.dto.BankTransferPaymentDTO;
import sa.cx.athar.dto.BankTransferRequestDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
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
import sa.cx.athar.repository.ReferralRedemptionRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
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
    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");

    /**
     * Prorates first-year membership fee for remaining days in the current calendar fiscal year (Q6).
     * Uses integer halalas rounded to nearest 1 SAR (100 halalas), minimum 100 halalas for paid tiers.
     */
    public static int calculateProratedFeeHalalas(int annualFeeHalalas, LocalDate joinDate) {
        if (annualFeeHalalas <= 0) return 0;
        LocalDate date = joinDate != null ? joinDate : LocalDate.now(RIYADH);
        int daysInYear = date.lengthOfYear();
        int remainingDays = daysInYear - date.getDayOfYear() + 1;
        if (remainingDays >= daysInYear) return annualFeeHalalas;
        long roundedSar = BigDecimal.valueOf(annualFeeHalalas)
                .multiply(BigDecimal.valueOf(remainingDays))
                .divide(BigDecimal.valueOf(daysInYear * 100L), 0, RoundingMode.HALF_UP)
                .longValueExact();
        long halalas = Math.max(1L, roundedSar) * 100L;
        return (int) Math.min(annualFeeHalalas, halalas);
    }

    static void scheduleAmbassadorWelcomePost(Member m) {
        if (m != null && m.getTier() != null
                && "AMBASSADOR".equalsIgnoreCase(m.getTier().getCode())
                && m.getWelcomePostStatus() != Member.WelcomePostStatus.PUBLISHED) {
            m.setWelcomePostStatus(Member.WelcomePostStatus.SCHEDULED);
            m.setWelcomePostScheduledFor(nextWelcomePostThursday(LocalDate.now(RIYADH)));
        }
    }

    private static LocalDate nextWelcomePostThursday(LocalDate from) {
        return from.with(TemporalAdjusters.next(DayOfWeek.THURSDAY));
    }

    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final OrganizationRepository organizations;
    private final PasswordEncoder passwordEncoder;
    private final AtharEventBus bus;
    private final PaymentService payments;
    private final MembershipService self;
    private final KpiService kpis;
    private final ReferralRedemptionRepository referralRedemptions;

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             OrganizationRepository organizations, PasswordEncoder passwordEncoder,
                             AtharEventBus bus, PaymentService payments,
                             @Lazy MembershipService self, KpiService kpis,
                             ReferralRedemptionRepository referralRedemptions) {
        this.members = members;
        this.tiers = tiers;
        this.organizations = organizations;
        this.passwordEncoder = passwordEncoder;
        this.bus = bus;
        this.payments = payments;
        this.self = self;
        this.kpis = kpis;
        this.referralRedemptions = referralRedemptions;
    }

    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             OrganizationRepository organizations, PasswordEncoder passwordEncoder,
                             AtharEventBus bus, PaymentService payments, KpiService kpis) {
        this(members, tiers, organizations, passwordEncoder, bus, payments, null, kpis, null);
    }

    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             OrganizationRepository organizations, PasswordEncoder passwordEncoder,
                             AtharEventBus bus, PaymentService payments, KpiService kpis,
                             ReferralRedemptionRepository referralRedemptions) {
        this(members, tiers, organizations, passwordEncoder, bus, payments, null, kpis, referralRedemptions);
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
        boolean isAmbassador = "AMBASSADOR".equalsIgnoreCase(tier.getCode());
        if (isAmbassador && (req.linkedinUrl() == null || req.linkedinUrl().isBlank())) {
            throw new IllegalArgumentException("LinkedIn profile URL is required for Ambassador membership");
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
            org.setDescriptionAr(blankToNull(c.descriptionAr()));
            org.setWebsiteUrl(blankToNull(c.websiteUrl()));
            org.setProductsSummaryAr(blankToNull(c.productsSummaryAr()));
            org.setShowInDirectory(true);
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
        m.setLinkedinUrl(blankToNull(req.linkedinUrl()));
        m.setPhotoUrl(blankToNull(req.photoUrl()));
        m.setQrToken(UUID.randomUUID().toString());
        String ref = UUID.randomUUID().toString();
        m.setPaymentReference(ref);

        // Q6: Companies go through association review first; Individuals proceed straight to payment/instant activation.
        if (accountType == Member.AccountType.COMPANY) {
            m.setStatus(Member.Status.PENDING_REVIEW);
            Member saved = members.save(m);
            recordReferralIfValid(saved, req.referralCode());
            evictKpisAfterCommit();
            return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), ref, null);
        }

        m.setStatus(Member.Status.PENDING_PAYMENT);
        if (tier.getAnnualFeeHalalas() == 0) {
            Instant now = Instant.now();
            m.activate(now);
            scheduleAmbassadorWelcomePost(m);
            Member saved = members.save(m);
            recordReferralIfValid(saved, req.referralCode());
            bus.publish(new MemberJoinedEvent(saved.getId(), tier.getCode(), now));
            evictKpisAfterCommit();
            return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), ref, null);
        }

        Member saved = members.save(m);
        recordReferralIfValid(saved, req.referralCode());
        int proratedHalalas = calculateProratedFeeHalalas(tier.getAnnualFeeHalalas(), LocalDate.now(RIYADH));
        PaymentCheckoutDTO checkout = payments.start(saved, Payment.Purpose.JOIN, proratedHalalas, null);
        m.setPaymentReference(checkout.reference());
        evictKpisAfterCommit();
        return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), checkout.reference(), checkout.checkoutUrl());
    }

    private void recordReferralIfValid(Member referred, String rawCode) {
        if (referralRedemptions == null || rawCode == null || rawCode.isBlank() || referred.getId() == null) {
            return;
        }
        String code = rawCode.strip().toUpperCase(Locale.ROOT);
        members.findByReferralCodeIgnoreCase(code)
                .filter(referrer -> referrer.getId() != null
                        && !referrer.getId().equals(referred.getId())
                        && (referrer.getStatus() == Member.Status.ACTIVE
                            || referrer.getStatus() == Member.Status.GRACE_PERIOD))
                .ifPresent(referrer -> {
                    ReferralRedemption redemption = new ReferralRedemption();
                    redemption.setReferrer(referrer);
                    redemption.setReferred(referred);
                    redemption.setPointsAwarded(0);
                    referralRedemptions.save(redemption);
                });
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
                scheduleAmbassadorWelcomePost(m);
                bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
                return new PaymentCheckoutDTO(UUID.randomUUID().toString(), Payment.Status.CAPTURED.name(), null);
            }
            int dueHalalas = calculateProratedFeeHalalas(m.getTier().getAnnualFeeHalalas(), LocalDate.now(RIYADH));
            PaymentCheckoutDTO checkout = payments.start(m, Payment.Purpose.JOIN, dueHalalas, null);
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

    /** Self-service tier upgrade (e.g. Affiliate -> Ambassador) charging only the fee difference. */
    @Transactional
    public PaymentCheckoutDTO startUpgrade(UUID memberId, UpgradeRequestDTO req) {
        Member m = lockAndRefresh(memberId);
        if (m.getStatus() != Member.Status.ACTIVE) {
            throw new IllegalStateException("Upgrade requires an ACTIVE membership");
        }
        if (m.getAccountType() != Member.AccountType.INDIVIDUAL) {
            throw new IllegalStateException("Self-service upgrade is only available for individual memberships");
        }
        MembershipTier targetTier = tiers.findByCode(req.targetTierCode().strip().toUpperCase(Locale.ROOT))
                .filter(t -> t.getStatus() == MembershipTier.Status.PUBLISHED
                        && t.getVisibility() == MembershipTier.Visibility.PUBLIC
                        && t.getAudience() == Member.AccountType.INDIVIDUAL)
                .orElseThrow(() -> new IllegalArgumentException("Unknown target tier: " + req.targetTierCode()));

        int diffHalalas = targetTier.getAnnualFeeHalalas() - m.getTier().getAnnualFeeHalalas();
        if (diffHalalas <= 0) {
            throw new IllegalArgumentException("Target tier must have a higher annual fee than the current tier");
        }
        if (req.linkedinUrl() != null && !req.linkedinUrl().isBlank()) {
            m.setLinkedinUrl(req.linkedinUrl().strip());
        }
        if (req.photoUrl() != null && !req.photoUrl().isBlank()) {
            m.setPhotoUrl(req.photoUrl().strip());
        }
        if ("AMBASSADOR".equalsIgnoreCase(targetTier.getCode())
                && (m.getLinkedinUrl() == null || m.getLinkedinUrl().isBlank())) {
            throw new IllegalArgumentException("LinkedIn profile URL is required for Ambassador membership");
        }
        PaymentCheckoutDTO checkout = payments.start(m, Payment.Purpose.UPGRADE, diffHalalas, targetTier);
        evictKpisAfterCommit();
        return checkout;
    }

    /** Records a bank transfer reference for a member awaiting payment or renewing. */
    @Transactional
    public BankTransferPaymentDTO submitBankTransfer(UUID memberId, BankTransferRequestDTO req) {
        Member m = lockAndRefresh(memberId);
        Payment.Purpose purpose;
        int amountHalalas;
        if (m.getStatus() == Member.Status.PENDING_PAYMENT) {
            purpose = Payment.Purpose.JOIN;
            amountHalalas = calculateProratedFeeHalalas(m.getTier().getAnnualFeeHalalas(), LocalDate.now(RIYADH));
        } else if (m.getStatus() == Member.Status.ACTIVE
                || m.getStatus() == Member.Status.EXPIRED
                || m.getStatus() == Member.Status.GRACE_PERIOD) {
            purpose = Payment.Purpose.RENEW;
            amountHalalas = m.getTier().getAnnualFeeHalalas();
        } else {
            throw new IllegalStateException("Bank transfer not allowed in status " + m.getStatus());
        }
        if (amountHalalas <= 0) {
            throw new IllegalArgumentException("Zero-fee tier does not require bank transfer");
        }
        return payments.submitBankTransfer(
                m, purpose, amountHalalas, req.bankTransferReference(), NoteRedactor.redact(req.note()), null);
    }

    /** Staff updates Ambassador welcome post publishing status. */
    @Transactional
    public Member updateWelcomePost(UUID memberId, Member.WelcomePostStatus status, LocalDate scheduledFor) {
        Member m = lockAndRefresh(memberId);
        m.setWelcomePostStatus(status);
        m.setWelcomePostScheduledFor(scheduledFor);
        return m;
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
            scheduleAmbassadorWelcomePost(m);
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
        return createDraftTier(code, nameAr, nameEn, annualFeeHalalas, Member.AccountType.INDIVIDUAL, 12);
    }

    /** Staff-only: new tier starts hidden so it can be reviewed before publishing. */
    @Transactional
    public MembershipTier createDraftTier(String code, String nameAr, String nameEn, int annualFeeHalalas,
                                          Member.AccountType audience) {
        return createDraftTier(code, nameAr, nameEn, annualFeeHalalas, audience, 12);
    }

    /** Staff-only: new tier starts hidden so it can be reviewed before publishing. */
    @Transactional
    public MembershipTier createDraftTier(String code, String nameAr, String nameEn, int annualFeeHalalas,
                                          Member.AccountType audience, int durationMonths) {
        if (tiers.existsByCode(code)) throw new IllegalStateException("Tier code exists: " + code);
        MembershipTier t = new MembershipTier();
        t.setCode(code);
        t.setNameAr(nameAr);
        t.setNameEn(nameEn);
        t.setAnnualFeeHalalas(annualFeeHalalas);
        t.setDurationMonths(durationMonths > 0 ? durationMonths : 12);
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
