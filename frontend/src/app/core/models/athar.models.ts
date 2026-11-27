export type TierCode = 'AFFILIATE' | 'AMBASSADOR' | 'SUPPORTER' | string;
export type TierStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TierVisibility = 'PUBLIC' | 'PRIVATE';
export type AccountType = 'INDIVIDUAL' | 'COMPANY';
export type Gender = 'MALE' | 'FEMALE';

export interface Tier {
  id: string;
  code: TierCode;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
}

export interface TierUpdateRequest {
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
}

export interface DirectoryEntry {
  fullNameAr: string;
  fullNameEn: string | null;
  tierNameAr: string;
  bioAr: string | null;
  specialties: string[];
  speakerAvailable: boolean;
}

export interface MemberProfile {
  bioAr: string;
  specialties: string[];
  showInDirectory: boolean;
  speakerAvailable: boolean;
}

export interface CompanyOnboardingInfo {
  companyName: string;
  unifiedNumber: string;
  representativeName: string;
  representativeMobile: string;
}

export interface OnboardingRequest {
  firstNameAr: string;
  lastNameAr: string;
  firstNameEn?: string;
  lastNameEn?: string;
  nationalId: string;
  phone: string;
  birthDate: string;
  gender?: Gender | null;
  email: string;
  password: string;
  agreedPrivacy: boolean;
  agreedTerms: boolean;
  newsletterOptIn: boolean;
  accountType: AccountType;
  company?: CompanyOnboardingInfo;
  tierCode: string;
}

export interface OnboardingResult {
  membershipNumber: string;
  status: string;
  paymentReference: string;
  checkoutUrl?: string | null;
}

export interface PaymentCheckout {
  reference: string;
  status: string;
  checkoutUrl: string | null;
}

export interface MemberDashboard {
  membershipNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  tierCode: string;
  tierNameAr: string;
  status: string;
  points: number;
  badges: string[];
  joinedAt: string | null;
  expiresAt: string | null;
  eventsAttended?: number;
  workshopsAttended?: number;
  volunteerCount?: number;
  cesResponses?: number;
}

export interface CESScoreRequest {
  touchpoint: string;
  score: number;
  comment?: string;
}

export type ActivityType = 'EVENT' | 'WORKSHOP' | 'VOLUNTEER';

export interface Activity {
  id: string;
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
}

export interface CreateActivityRequest {
  titleAr: string;
  type: ActivityType;
  startsAt: string;
  points: number;
}

export interface ApplicationRow {
  id: string;
  membershipNumber: string;
  fullNameAr: string;
  email: string;
  tierCode: string;
  status: string;
  createdAt: string;
}

export interface PagedResponse<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

export interface KpiSnapshot {
  activeMembers: number;
  pendingApplications: number;
  expiredMembers: number;
  ces30dAverage: number | null;
  ces30dResponses: number;
  openTickets: number;
  computedAt: string;
}

export interface ChatRequest {
  message: string;
  requesterName?: string;
  requesterEmail?: string;
  escalate?: boolean;
}

export interface ChatResponse {
  answer: string;
  citations: string[];
  intent: string;
  department: string;
  handoffTicketId: string | null;
  requesterDetailsRequired: boolean;
  redirectPath?: string | null;
  redirectLabel?: string | null;
  autoRedirect?: boolean;
  escalationOffered?: boolean;
}

export interface AuthMe {
  authenticated: boolean;
  username: string | null;
  roles: string[];
}

export interface SupportTicket {
  id: string;
  department: 'MEMBERSHIP' | 'FINANCE' | 'EVENTS' | 'LEGAL';
  intent: string;
  questionRedacted: string;
  requesterName?: string | null;
  requesterEmail?: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
  createdAt: string;
}

export interface BylawSummary {
  file: string;
  title: string;
  articles: number;
}
