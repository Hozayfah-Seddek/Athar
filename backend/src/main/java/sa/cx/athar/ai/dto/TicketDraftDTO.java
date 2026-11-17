package sa.cx.athar.ai.dto;

import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.model.SupportTicket.Priority;

/**
 * The ticket the AI assistant hands to the back office when it cannot answer from verified bylaws.
 * Built by {@link sa.cx.athar.ai.guardrails.TicketDraftFactory} from the classifier output only,
 * so every field is already Zero-PII:
 *
 * <pre>
 * {
 *   "department":        "FINANCE",                      // MEMBERSHIP | FINANCE | EVENTS | LEGAL
 *   "intent":            "INFORMATIONAL",                // classifier intent
 *   "priority":          "HIGH",                         // LOW | NORMAL | HIGH (deterministic rules)
 *   "summaryAr":         "المالية: تم خصم الرسوم مرتين…", // short title for the triage table
 *   "questionRedacted":  "تم خصم الرسوم مرتين ورقمي [PHONE]",
 *   "membershipNumber":  "ATH-00001001"                  // only if the user typed one, else null
 * }
 * </pre>
 */
public record TicketDraftDTO(Department department,
                             String intent,
                             Priority priority,
                             String summaryAr,
                             String questionRedacted,
                             String membershipNumber) {}
