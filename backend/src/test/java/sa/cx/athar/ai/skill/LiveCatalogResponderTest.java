package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.PartnerOffer;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PartnerOfferRepository;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class LiveCatalogResponderTest {

    @Test
    void answersLiveTierFeesFromHalalas_andSkipsFuturePolicyQuestions() {
        MembershipTierRepository tiers = mock(MembershipTierRepository.class);
        MembershipTier affiliate = new MembershipTier();
        affiliate.setNameAr("منتسب");
        affiliate.setNameEn("Affiliate");
        affiliate.setAnnualFeeHalalas(25_000);
        affiliate.setDurationMonths(12);
        affiliate.setAudience(Member.AccountType.INDIVIDUAL);

        when(tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC))
                .thenReturn(List.of(affiliate));

        LiveCatalogResponder responder = new LiveCatalogResponder(tiers, null, null);

        Optional<ChatResponseDTO> feeRes = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "كم تكلفة العضوية؟"),
                null, true);
        assertThat(feeRes).isPresent();
        assertThat(feeRes.get().answer()).contains("منتسب").contains("250 ر.س");
        assertThat(feeRes.get().redirectPath()).isEqualTo("/tiers");

        Optional<ChatResponseDTO> futureRes = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "هل ستزيد تكلفة العضوية مستقبلاً؟"),
                null, true);
        assertThat(futureRes).isEmpty();
    }

    @Test
    void workshopCostQueryAddressesUpcomingWorkshopsRatherThanMembershipFees() {
        MembershipTierRepository tiers = mock(MembershipTierRepository.class);
        MembershipTier affiliate = new MembershipTier();
        affiliate.setNameAr("منتسب");
        affiliate.setNameEn("Affiliate");
        affiliate.setAnnualFeeHalalas(25_000);
        affiliate.setDurationMonths(12);
        affiliate.setAudience(Member.AccountType.INDIVIDUAL);
        when(tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC))
                .thenReturn(List.of(affiliate));

        ActivityRepository activities = mock(ActivityRepository.class);
        Activity workshop = new Activity();
        workshop.setTitleAr("ورشة تصميم رحلة العميل");
        workshop.setType(Activity.Type.WORKSHOP);
        workshop.setStartsAt(Instant.now().plus(2, ChronoUnit.DAYS));
        workshop.setBasePriceHalalas(15_000);
        workshop.setPoints(15);
        when(activities.findAllByOrderByStartsAtDesc()).thenReturn(List.of(workshop));

        LiveCatalogResponder responder = new LiveCatalogResponder(tiers, activities, null);

        Optional<ChatResponseDTO> res = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "ما تكلفة ورش العمل القادمة؟"),
                null, true);
        assertThat(res).isPresent();
        assertThat(res.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 ر.س");
        assertThat(res.get().answer()).doesNotContain("منتسب").doesNotContain("250 ر.س");

        Optional<ChatResponseDTO> qualifiedWorkshop = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "ما تكلفة ورش العمل القادمة لفئة السفير؟"),
                null, true);
        assertThat(qualifiedWorkshop).isPresent();
        assertThat(qualifiedWorkshop.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 ر.س");
        assertThat(qualifiedWorkshop.get().answer()).doesNotContain("منتسب").doesNotContain("250 ر.س");

        Optional<ChatResponseDTO> directTier = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "ما أسعار فئة السفير؟"),
                null, true);
        assertThat(directTier).isPresent();
        assertThat(directTier.get().answer()).contains("منتسب").contains("250 ر.س");

        Optional<ChatResponseDTO> tierWithWorkshopsAr = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "كم سعر فئة السفير التي تشمل ورش العمل؟"),
                null, true);
        assertThat(tierWithWorkshopsAr).isPresent();
        assertThat(tierWithWorkshopsAr.get().answer()).contains("منتسب").contains("250 ر.س");

        Optional<ChatResponseDTO> tierWithWorkshopsEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what is the price of the membership tier with workshops?"),
                null, false);
        assertThat(tierWithWorkshopsEn).isPresent();
        assertThat(tierWithWorkshopsEn.get().answer()).contains("Affiliate").contains("250 SAR");

        Optional<ChatResponseDTO> tierIncludingWorkshopFeesAr = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "كم سعر فئة السفير شاملة رسوم ورش العمل؟"),
                null, true);
        assertThat(tierIncludingWorkshopFeesAr).isPresent();
        assertThat(tierIncludingWorkshopFeesAr.get().answer()).contains("منتسب").contains("250 ر.س");

        Optional<ChatResponseDTO> tierIncludingWorkshopFeesEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what is the price of the membership tier including workshop fees?"),
                null, false);
        assertThat(tierIncludingWorkshopFeesEn).isPresent();
        assertThat(tierIncludingWorkshopFeesEn.get().answer()).contains("Affiliate").contains("250 SAR");

        Optional<ChatResponseDTO> pluralTierPricesEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what are the membership prices including workshop fees?"),
                null, false);
        assertThat(pluralTierPricesEn).isPresent();
        assertThat(pluralTierPricesEn.get().answer()).contains("Affiliate").contains("250 SAR");

        Optional<ChatResponseDTO> pluralTierOnlyPricesEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what are the tier prices including workshop fees?"),
                null, false);
        assertThat(pluralTierOnlyPricesEn).isPresent();
        assertThat(pluralTierOnlyPricesEn.get().answer()).contains("Affiliate").contains("250 SAR");

        Optional<ChatResponseDTO> activityOnlyPluralPricesEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "what are the prices of upcoming workshops for the ambassador tier?"),
                null, false);
        assertThat(activityOnlyPluralPricesEn).isPresent();
        assertThat(activityOnlyPluralPricesEn.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 SAR");
        assertThat(activityOnlyPluralPricesEn.get().answer()).doesNotContain("Affiliate").doesNotContain("250 SAR");

        Optional<ChatResponseDTO> orderedNonInclusionAr = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "كم سعر العضوية وما تكلفة ورش العمل القادمة؟"),
                null, true);
        assertThat(orderedNonInclusionAr).isPresent();
        assertThat(orderedNonInclusionAr.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 ر.س");
        assertThat(orderedNonInclusionAr.get().answer()).doesNotContain("منتسب").doesNotContain("250 ر.س");

        Optional<ChatResponseDTO> orderedNonInclusionEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "what is the membership price and what is the cost of upcoming workshops?"),
                null, false);
        assertThat(orderedNonInclusionEn).isPresent();
        assertThat(orderedNonInclusionEn.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 SAR");
        assertThat(orderedNonInclusionEn.get().answer()).doesNotContain("Affiliate").doesNotContain("250 SAR");

        Optional<ChatResponseDTO> coordinatedInclusionEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what is the price of the membership tier including workshop fees and event fees?"),
                null, false);
        assertThat(coordinatedInclusionEn).isPresent();
        assertThat(coordinatedInclusionEn.get().answer()).contains("Affiliate").contains("250 SAR");

        Optional<ChatResponseDTO> coordinatedInclusionAr = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "كم سعر فئة السفير شاملة رسوم ورش العمل ورسوم الفعاليات؟"),
                null, true);
        assertThat(coordinatedInclusionAr).isPresent();
        assertThat(coordinatedInclusionAr.get().answer()).contains("منتسب").contains("250 ر.س");

        Optional<ChatResponseDTO> independentAfterInclusion = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "what is the price of the membership tier including workshop fees, and what is the cost of upcoming events?"),
                null, false);
        assertThat(independentAfterInclusion).isPresent();
        assertThat(independentAfterInclusion.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 SAR");
        assertThat(independentAfterInclusion.get().answer()).doesNotContain("Affiliate").doesNotContain("250 SAR");

        Optional<ChatResponseDTO> comparisonEn = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.FINANCE, "what is the membership price compared with the workshop fees?"),
                null, false);
        assertThat(comparisonEn).isEmpty();

        Optional<ChatResponseDTO> comparisonAr = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "كم سعر العضوية مقارنة مع رسوم ورش العمل؟"),
                null, true);
        assertThat(comparisonAr).isPresent();
        assertThat(comparisonAr.get().answer()).contains("ورشة تصميم رحلة العميل").contains("150 ر.س");
        assertThat(comparisonAr.get().answer()).doesNotContain("منتسب").doesNotContain("250 ر.س");
    }

    @Test
    void answersUpcomingActivities_andMasksOfferCodesForGuests() {
        ActivityRepository activities = mock(ActivityRepository.class);
        Activity upcoming = new Activity();
        upcoming.setTitleAr("ملتقى تجربة العميل");
        upcoming.setStartsAt(Instant.now().plus(3, ChronoUnit.DAYS));
        upcoming.setPoints(20);
        when(activities.findAllByOrderByStartsAtDesc()).thenReturn(List.of(upcoming));

        PartnerOfferRepository offers = mock(PartnerOfferRepository.class);
        PartnerOffer offer = new PartnerOffer();
        offer.setPartnerNameAr("أكاديمية CX");
        offer.setTitleAr("خصم 25%");
        offer.setDiscountCode("CXA-SECRET");
        when(offers.findByActiveTrueOrderByCreatedAtDesc()).thenReturn(List.of(offer));

        LiveCatalogResponder responder = new LiveCatalogResponder(null, activities, offers);

        Optional<ChatResponseDTO> actRes = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.EVENTS, "ما هي الفعاليات القادمة؟"),
                new TestingAuthenticationToken("m@cxa.sa", null, "ROLE_MEMBER"), true);
        assertThat(actRes).isPresent();
        assertThat(actRes.get().answer()).contains("ملتقى تجربة العميل");
        assertThat(actRes.get().redirectPath()).isEqualTo("/checkin");

        Optional<ChatResponseDTO> guestOffer = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.MEMBERSHIP, "ما هي عروض الشركاء؟"),
                null, true);
        assertThat(guestOffer).isPresent();
        assertThat(guestOffer.get().answer()).contains("أكاديمية CX").doesNotContain("CXA-SECRET");
        assertThat(guestOffer.get().redirectPath()).isEqualTo("/login");

        Optional<ChatResponseDTO> memberOffer = responder.tryAnswer(
                new IntentClassificationDTO(Intent.INFORMATIONAL, Department.MEMBERSHIP, "ما هي عروض الشركاء؟"),
                new TestingAuthenticationToken("m@cxa.sa", null, "ROLE_MEMBER"), true);
        assertThat(memberOffer).isPresent();
        assertThat(memberOffer.get().answer()).contains("CXA-SECRET");
        assertThat(memberOffer.get().redirectPath()).isEqualTo("/member");
    }
}
