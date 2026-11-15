package sa.cx.athar.ai.dto;

import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.model.SupportTicket.Department;

/** Output of IntentClassifier. redactedText is the only form of the question allowed past the classifier. */
public record IntentClassificationDTO(Intent intent, Department department, String redactedText) {}
