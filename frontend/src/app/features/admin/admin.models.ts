/** Admin-only API shapes (mirror of the backend DTOs under sa.cx.athar.dto). */

export type MemberStatus =
  | 'PENDING_REVIEW'
  | 'PENDING_PAYMENT'
  | 'ACTIVE'
  | 'GRACE_PERIOD'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'REJECTED';
export type AccountType = 'INDIVIDUAL' | 'COMPANY';
export type TierStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TierVisibility = 'PUBLIC' | 'PRIVATE';
export type ActivityType = 'EVENT' | 'WORKSHOP' | 'VOLUNTEER';
export type Department = 'MEMBERSHIP' | 'FINANCE' | 'EVENTS' | 'LEGAL';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_MEMBER' | 'CLOSED';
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

export interface CesTouchpoint {
  touchpoint: string;
  averageScore: number;
  responses: number;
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
  pendingReview: number;
  gracePeriodMembers?: number;
  expiringSoonMembers?: number;
  zeroPointsActiveMembers?: number;
  cesByTouchpoint?: CesTouchpoint[];
}

export interface ApplicationRow {
  id: string;
  membershipNumber: string;
  fullNameAr: string;
  email: string;
  tierCode: string;
  status: MemberStatus;
  createdAt: string;
  tierNameAr: string;
  points: number;
  expiresAt: string | null;
  accountType?: AccountType;
  welcomePostStatus?: 'NOT_APPLICABLE' | 'SCHEDULED' | 'PUBLISHED';
  welcomePostScheduledFor?: string | null;
  statusReason?: string | null;
}

/**
 * Spring Data {@code PagedModel} JSON (what GET /api/admin/applications returns):
 * {@code { content: [...], page: { size, number, totalElements, totalPages } }}.
 */
export interface Page<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

export interface AdminTier {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  durationMonths: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
  cardBgImage?: string | null;
}

export interface TierUpdate {
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  durationMonths: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
  cardBgImage?: string | null;
}

export interface TierCreate {
  code: string;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  durationMonths: number;
  audience: AccountType;
  cardBgImage?: string | null;
}

export interface CxDomainInput {
  nameAr: string;
  nameEn: string | null;
  category: string;
  active: boolean;
  sortOrder: number;
}

export interface AdminActivity {
  id: string;
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
  minLevel: number;
  attendeeCount: number;
}

export interface ActivityInput {
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
  minLevel: number;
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

/**
 * Ticket created by the AI assistant on handoff (all text is Zero-PII). department and priority are
 * NOT NULL in the database; they are typed nullable because the DTO maps enums null-safely, and the
 * UI falls back to "غير محدد" / normal priority instead of crashing.
 */
export interface TicketRow {
  id: string;
  department: Department | null;
  intent: string;
  priority: TicketPriority | null;
  summaryAr: string | null;
  questionRedacted: string;
  membershipNumber: string | null;
  requesterName?: string | null;
  requesterEmail?: string | null;
  status: TicketStatus;
  staffNote: string | null;
  createdAt: string;
  updatedAt: string | null;
  assignedTo: string | null;
  memberId?: string | null;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderType: 'MEMBER' | 'STAFF';
  senderNameAr: string;
  body: string;
  createdAt: string;
}

export interface TicketUpdate {
  status?: TicketStatus;
  priority?: TicketPriority;
  staffNote?: string;
  assignedTo?: string;
}

export interface StaffMember {
  id: string;
  fullNameAr: string;
}

export interface BylawSummary {
  file: string;
  title: string;
  articles: number;
}

/** Rotating attendance code for the activity QR (GET /api/admin/activities/{id}/checkin-code). */
export interface CheckInCode {
  activityId: string;
  token: string;
  expiresAt: string | null;
  /** Milliseconds until the next code, measured on the server (immune to a wrong device clock). */
  refreshInMillis: number;
  /** Members can check themselves in only between opensAt and closesAt. */
  open: boolean;
  opensAt: string;
  closesAt: string;
}

export interface NewsArticleInput {
  slug?: string;
  titleAr: string;
  summaryAr?: string;
  bodyMd: string;
  category?: string;
  published: boolean;
}
