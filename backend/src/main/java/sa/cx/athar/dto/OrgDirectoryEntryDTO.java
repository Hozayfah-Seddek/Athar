package sa.cx.athar.dto;

import java.util.UUID;

/** Zero-PII public projection of active company organizations for the Organizations Directory. */
public record OrgDirectoryEntryDTO(UUID id, String companyName, String tierCode, String tierNameAr,
                                   String descriptionAr, String websiteUrl, String productsSummaryAr) {}
