package sa.cx.athar.dto;

import jakarta.validation.constraints.*;

public record OnboardingDTO(
        @NotBlank @Size(max = 160) String fullNameAr,
        @Size(max = 160) String fullNameEn,
        @NotBlank @Email @Size(max = 254) String email,
        @Pattern(regexp = "^(\\+9665|05)\\d{8}$", message = "Saudi mobile number expected") String phone,
        @NotBlank @Size(min = 10, max = 72) String password,
        @NotBlank String tierCode) {

    /** Result of onboarding: what the wizard needs for hosted checkout or immediate confirmation. */
    public record Result(String membershipNumber, String status, String paymentReference, String checkoutUrl) {
        public Result(String membershipNumber, String status, String paymentReference) {
            this(membershipNumber, status, paymentReference, null);
        }
    }
}
