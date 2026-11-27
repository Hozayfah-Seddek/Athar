package sa.cx.athar.dto;

public record UpgradeOptionDTO(String tierCode, String tierNameAr, int targetFeeHalalas,
                               int differenceHalalas, boolean requiresLinkedin) {}
