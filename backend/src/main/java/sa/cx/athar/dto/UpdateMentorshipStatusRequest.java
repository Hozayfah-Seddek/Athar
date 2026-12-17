package sa.cx.athar.dto;

import jakarta.validation.constraints.NotNull;
import sa.cx.athar.model.MentorshipBooking;

public record UpdateMentorshipStatusRequest(@NotNull MentorshipBooking.Status status) {}
