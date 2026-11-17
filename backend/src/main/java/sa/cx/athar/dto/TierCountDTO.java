package sa.cx.athar.dto;

/** Active members per tier, for the KPI dashboard breakdown. */
public record TierCountDTO(String tierCode, String tierNameAr, long members) {}
