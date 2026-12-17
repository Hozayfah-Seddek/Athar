package sa.cx.athar.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import sa.cx.athar.model.Member;

import java.time.LocalDate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public record OnboardingDTO(
        @NotBlank @Size(max = 80) String firstNameAr,
        @NotBlank @Size(max = 80) String lastNameAr,
        @Size(max = 80) String firstNameEn,
        @Size(max = 80) String lastNameEn,
        @NotBlank @Pattern(regexp = "^[1234578]\\d{9}$", message = "Saudi National ID or Iqama expected") String nationalId,
        @NotBlank @Pattern(regexp = "^(\\+9665|05)\\d{8}$", message = "Saudi mobile number expected") String phone,
        @NotNull @Past LocalDate birthDate,
        Member.Gender gender,
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 8, max = 72)
        @Pattern(regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s]).{8,72}$",
                message = "Password must include uppercase, lowercase, number, and symbol")
        String password,
        @NotNull @AssertTrue(message = "Privacy policy consent is required") Boolean agreedPrivacy,
        @NotNull @AssertTrue(message = "Terms and conditions consent is required") Boolean agreedTerms,
        Boolean newsletterOptIn,
        Member.AccountType accountType,
        @Valid CompanyInfo company,
        @NotBlank String tierCode,
        @Size(max = 255) String linkedinUrl,
        @Size(max = 700_000) String photoUrl,
        @Size(max = 20) String referralCode) {

    private static final java.util.regex.Pattern LINKEDIN_URL_RE =
            java.util.regex.Pattern.compile("(?i)^https?://([a-z0-9-]+\\.)?linkedin\\.com/.*$");

    public OnboardingDTO(
            String firstNameAr, String lastNameAr, String firstNameEn, String lastNameEn,
            String nationalId, String phone, LocalDate birthDate, Member.Gender gender,
            String email, String password, Boolean agreedPrivacy, Boolean agreedTerms,
            Boolean newsletterOptIn, Member.AccountType accountType, CompanyInfo company, String tierCode) {
        this(firstNameAr, lastNameAr, firstNameEn, lastNameEn, nationalId, phone, birthDate, gender,
                email, password, agreedPrivacy, agreedTerms, newsletterOptIn, accountType, company, tierCode,
                null, null, null);
    }

    public OnboardingDTO(
            String firstNameAr, String lastNameAr, String firstNameEn, String lastNameEn,
            String nationalId, String phone, LocalDate birthDate, Member.Gender gender,
            String email, String password, Boolean agreedPrivacy, Boolean agreedTerms,
            Boolean newsletterOptIn, Member.AccountType accountType, CompanyInfo company, String tierCode,
            String linkedinUrl, String photoUrl) {
        this(firstNameAr, lastNameAr, firstNameEn, lastNameEn, nationalId, phone, birthDate, gender,
                email, password, agreedPrivacy, agreedTerms, newsletterOptIn, accountType, company, tierCode,
                linkedinUrl, photoUrl, null);
    }

    public boolean resolvedNewsletterOptIn() {
        return Boolean.TRUE.equals(newsletterOptIn);
    }

    public record CompanyInfo(
            @NotBlank @Size(max = 200) String companyName,
            @NotBlank @Pattern(regexp = "^\\d{10}$", message = "10-digit Unified Number expected") String unifiedNumber,
            @NotBlank @Size(max = 160) String representativeName,
            @NotBlank @Pattern(regexp = "^(\\+9665|05)\\d{8}$", message = "Saudi mobile number expected")
            String representativeMobile,
            @Size(max = 1000) String descriptionAr,
            @Size(max = 255) String websiteUrl,
            @Size(max = 1000) String productsSummaryAr) {

        public CompanyInfo(String companyName, String unifiedNumber,
                           String representativeName, String representativeMobile) {
            this(companyName, unifiedNumber, representativeName, representativeMobile, null, null, null);
        }
    }

    @AssertTrue(message = "Valid LinkedIn profile URL expected")
    public boolean isLinkedinUrlValid() {
        return linkedinUrl == null || linkedinUrl.isBlank() || LINKEDIN_URL_RE.matcher(linkedinUrl.strip()).matches();
    }

    @AssertTrue(message = "Invalid Saudi National ID checksum")
    public boolean isNationalIdValid() {
        return nationalId == null || nationalId.isBlank() || isValidSaudiNationalId(nationalId);
    }

    public static boolean isValidSaudiNationalId(String raw) {
        if (raw == null) return false;
        String id = raw.strip();
        if (id.length() != 10) return false;
        char first = id.charAt(0);
        if (first != '1' && first != '2' && first != '3' && first != '4' && first != '5' && first != '7' && first != '8') {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < 9; i++) {
            char c = id.charAt(i);
            if (c < '0' || c > '9') return false;
            int digit = c - '0';
            if (i % 2 == 0) {
                int doubled = digit * 2;
                sum += doubled > 9 ? doubled - 9 : doubled;
            } else {
                sum += digit;
            }
        }
        char last = id.charAt(9);
        if (last < '0' || last > '9') return false;
        int expectedCheckDigit = (10 - (sum % 10)) % 10;
        return (last - '0') == expectedCheckDigit;
    }

    @AssertTrue(message = "Company details are required for company accounts")
    public boolean isCompanyInfoPresent() {
        return resolvedAccountType() != Member.AccountType.COMPANY || company != null;
    }

    public Member.AccountType resolvedAccountType() {
        return accountType != null ? accountType : Member.AccountType.INDIVIDUAL;
    }

    public String resolvedFullNameAr() {
        return Stream.of(firstNameAr, lastNameAr)
                .filter(s -> s != null && !s.isBlank())
                .map(String::strip)
                .collect(Collectors.joining(" "));
    }

    public String resolvedFullNameEn() {
        String joined = Stream.of(firstNameEn, lastNameEn)
                .filter(s -> s != null && !s.isBlank())
                .map(String::strip)
                .collect(Collectors.joining(" "));
        return joined.isEmpty() ? null : joined;
    }

    public static String normalizeSaudiPhone(String raw) {
        if (raw == null) return null;
        String s = raw.strip();
        return s.startsWith("05") ? "+966" + s.substring(1) : s;
    }

    /** Result of onboarding: what the wizard needs for hosted checkout or immediate confirmation. */
    public record Result(String membershipNumber, String status, String paymentReference, String checkoutUrl) {
        public Result(String membershipNumber, String status, String paymentReference) {
            this(membershipNumber, status, paymentReference, null);
        }
    }
}
