/** Admin-only API shapes (mirror of the backend DTOs under sa.cx.athar.dto). */

export type MemberStatus = 'PENDING_PAYMENT' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';
export type TierStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TierVisibility = 'PUBLIC' | 'PRIVATE';
export type ActivityType = 'EVENT' | 'WORKSHOP' | 'VOLUNTEER';
export type Department = 'MEMBERSHIP' | 'FINANCE' | 'EVENTS' | 'LEGAL';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH';

export interface TierCount {
  tierCode: string;
  tierNameAr: string;
  members: number;
}

export interface DepartmentCount {
  department: Department;
  tickets: number;
}

export interface AdminKpis {
  activeMembers: number;
  pendingApplications: number;
  expiredMembers: number;
  ces30dAverage: number | null;
  ces30dResponses: number;
  openTickets: number;
  computedAt: string;
  suspendedMembers: number;
  annualRevenueHalalas: number;
  attendance30d: number;
  upcomingActivities: number;
  highPriorityTickets: number;
  activeByTier: TierCount[];
  unresolvedByDepartment: DepartmentCount[];
}

export interface ApplicationRow {
  id: number;
  membershipNumber: string;
  fullNameAr: string;
  email: string;
  tierCode: string;
  status: MemberStatus;
  createdAt: string;
  tierNameAr: string;
  points: number;
  expiresAt: string | null;
}

export interface Page<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

export interface AdminTier {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
}

export interface TierUpdate {
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
}

export interface TierCreate {
  code: string;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
}

export interface AdminActivity {
  id: number;
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
  attendeeCount: number;
}

export interface ActivityInput {
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
}

export interface Attendee {
  membershipNumber: string;
  fullNameAr: string;
  tierNameAr: string;
  attendedAt: string;
}

export interface CheckInResult {
  membershipNumber: string;
  fullNameAr: string;
  tierNameAr: string;
  alreadyCheckedIn: boolean;
  pointsAwarded: number;
  totalPoints: number;
  attendeeCount: number;
}

/** Ticket created by the AI assistant on handoff (all text is Zero-PII). */
export interface TicketRow {
  id: number;
  department: Department;
  intent: string;
  priority: TicketPriority;
  summaryAr: string | null;
  questionRedacted: string;
  membershipNumber: string | null;
  status: TicketStatus;
  staffNote: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface TicketUpdate {
  status?: TicketStatus;
  staffNote?: string;
}

export interface BylawSummary {
  file: string;
  title: string;
  articles: number;
}
