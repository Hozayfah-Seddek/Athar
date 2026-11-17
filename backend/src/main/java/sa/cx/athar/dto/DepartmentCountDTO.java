package sa.cx.athar.dto;

import sa.cx.athar.model.SupportTicket;

/** Unresolved tickets per department, for the KPI dashboard. */
public record DepartmentCountDTO(SupportTicket.Department department, long tickets) {}
