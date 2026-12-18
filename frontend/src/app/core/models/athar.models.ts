export type TierCode = 'AFFILIATE' | 'PRACTITIONER' | 'AMBASSADOR' | 'STARTUP_ORG' | 'GOLD_ORG' | 'DIAMOND_ORG' | 'SUPPORTER' | string;
export type TierStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TierVisibility = 'PUBLIC' | 'PRIVATE';
export type AccountType = 'INDIVIDUAL' | 'COMPANY';
export type Gender = 'MALE' | 'FEMALE';
export type AgentRole = 'MEMBERSHIP_AGENT' | 'SUPPORT_AGENT' | 'INSIGHTS_AGENT';

export interface Tier {
  id: string;
  code: TierCode;
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  durationMonths?: number;
  proratedFeeHalalas?: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
  cardBgImage?: string | null;
}

export interface TierUpdateRequest {
  nameAr: string;
  nameEn: string;
  annualFeeHalalas: number;
  durationMonths?: number;
  benefitsAr: string | null;
  status: TierStatus;
  visibility: TierVisibility;
  audience: AccountType;
  cardBgImage?: string | null;
}

export interface CxDomain {
  id: string;
  nameAr: string;
  nameEn: string | null;
  category: string;
  active: boolean;
  sortOrder: number;
}

export interface OrgDirectoryEntry {
  id: string;
  companyName: string;
  tierCode: string;
  tierNameAr: string;
  descriptionAr: string | null;
  websiteUrl: string | null;
  productsSummaryAr: string | null;
}

export interface PartnerOffer {
  id: string;
  partnerNameAr: string;
  titleAr: string;
  descriptionAr: string | null;
  discountCode: string | null;
  minTierCode: string | null;
  expiresAt: string | null;
}

export interface UpgradeOption {
  tierCode: string;
  tierNameAr: string;
  targetFeeHalalas: number;
  differenceHalalas: number;
  requiresLinkedin: boolean;
}

export interface UpgradeRequest {
  targetTierCode: string;
  linkedinUrl?: string;
  photoUrl?: string;
}

export interface BankTransferRequest {
  bankTransferReference: string;
  note?: string;
}

export interface BankTransferPayment {
  id: string;
  memberId: string;
  membershipNumber: string;
  fullNameAr: string;
  tierNameAr: string;
  purpose: string;
  amountHalalas: number;
  status: string;
  bankTransferReference: string | null;
  bankTransferNote: string | null;
  createdAt: string;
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
  descriptionAr?: string;
  websiteUrl?: string;
  productsSummaryAr?: string;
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
  linkedinUrl?: string;
  photoUrl?: string;
  referralCode?: string;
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
  accountType?: AccountType;
  annualFeeHalalas?: number;
  linkedinUrl?: string | null;
  welcomePostStatus?: 'NOT_APPLICABLE' | 'SCHEDULED' | 'PUBLISHED';
  welcomePostScheduledFor?: string | null;
  tierCardBgImage?: string | null;
  pendingBankTransferRef?: string | null;
  upgradeOptions?: UpgradeOption[];
  referralCode?: string | null;
  referredCount?: number;
  referralPointsEarned?: number;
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
  minLevel?: number;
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
  department?: string;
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
  agentRole?: AgentRole | string | null;
}

export interface AuthMe {
  authenticated: boolean;
  username: string | null;
  roles: string[];
  memberStatus?: string | null;
  accountType?: AccountType | null;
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

export type MemberServiceType = 'PAID' | 'VOLUNTEER';
export type ServiceDeliveryMode = 'REMOTE' | 'IN_PERSON' | 'HYBRID';
export type ServiceApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ServiceRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

export interface MemberServiceItem {
  id: string;
  providerNameAr: string;
  providerNameEn: string | null;
  providerOrganizationName?: string | null;
  providerTierNameAr: string;
  providerLinkedinUrl: string | null;
  title: string;
  description: string | null;
  serviceType: MemberServiceType;
  category: string | null;
  deliveryMode: ServiceDeliveryMode;
  priceHalalas: number | null;
  active: boolean;
  approvalStatus?: ServiceApprovalStatus;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  createdAt: string | null;
  version?: number;
}

export interface CreateMemberServiceRequest {
  title: string;
  description?: string;
  serviceType: MemberServiceType;
  category?: string;
  deliveryMode: ServiceDeliveryMode;
  priceHalalas?: number | null;
}

export interface MemberServiceRequestItem {
  id: string;
  serviceId: string;
  serviceTitle: string;
  serviceType: MemberServiceType;
  providerNameAr: string;
  providerLinkedinUrl: string | null;
  requesterNameAr: string;
  requesterTierNameAr: string;
  requesterLinkedinUrl: string | null;
  message: string;
  status: ServiceRequestStatus;
  myRole: 'PROVIDER' | 'REQUESTER';
  createdAt: string | null;
}

export interface Mentor {
  memberId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  tierNameAr: string;
  bioAr: string | null;
  specialties: string[];
}

export type MentorshipStatus = 'REQUESTED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface MentorshipBooking {
  id: string;
  menteeId: string;
  menteeNameAr: string;
  mentorId: string;
  mentorNameAr: string;
  mentorTierNameAr: string;
  topic: string;
  scheduledAt: string;
  status: MentorshipStatus;
  myRole: 'MENTOR' | 'MENTEE';
  createdAt: string | null;
}

export interface CreateMentorshipRequest {
  mentorId: string;
  topic: string;
  scheduledAt: string;
}

export interface NewsArticle {
  id: string;
  slug: string;
  titleAr: string;
  summaryAr: string | null;
  bodyMd: string;
  category: string;
  published: boolean;
  publishedAt: string | null;
  authorNameAr: string;
  createdAt: string | null;
}
