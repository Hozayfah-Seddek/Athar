import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Activity,
  ApplicationRow,
  BankTransferPayment,
  BankTransferRequest,
  BylawSummary,
  CESScoreRequest,
  ChatResponse,
  ChatRequest,
  CreateActivityRequest,
  CreateMemberServiceRequest,
  CreateMentorshipRequest,
  CxDomain,
  DirectoryEntry,
  KpiSnapshot,
  MemberDashboard,
  MemberProfile,
  MemberServiceItem,
  MemberServiceRequestItem,
  MemberServiceType,
  Mentor,
  MentorshipBooking,
  MentorshipStatus,
  NewsArticle,
  OnboardingRequest,
  OnboardingResult,
  OrgDirectoryEntry,
  PagedResponse,
  PartnerOffer,
  PaymentCheckout,
  ServiceRequestStatus,
  SupportTicket,
  Tier,
  TierUpdateRequest,
  UpgradeRequest,
} from '../models/athar.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  getPublicTiers(): Observable<Tier[]> {
    return this.http.get<Tier[]>('/api/public/tiers');
  }

  getPublicDomains(): Observable<CxDomain[]> {
    return this.http.get<CxDomain[]>('/api/public/domains');
  }

  getDirectory(): Observable<DirectoryEntry[]> {
    return this.http.get<DirectoryEntry[]>('/api/public/directory');
  }

  getOrganizationDirectory(): Observable<OrgDirectoryEntry[]> {
    return this.http.get<OrgDirectoryEntry[]>('/api/public/organizations');
  }

  onboard(req: OnboardingRequest): Observable<OnboardingResult> {
    return this.http.post<OnboardingResult>('/api/public/onboarding', req);
  }

  submitPublicCes(req: CESScoreRequest): Observable<void> {
    return this.http.post<void>('/api/public/ces', req);
  }

  getMemberDashboard(): Observable<MemberDashboard> {
    return this.http.get<MemberDashboard>('/api/member/me');
  }

  getMemberProfile(): Observable<MemberProfile> {
    return this.http.get<MemberProfile>('/api/member/profile');
  }

  updateMemberProfile(req: MemberProfile): Observable<MemberProfile> {
    return this.http.put<MemberProfile>('/api/member/profile', req);
  }

  submitMemberCes(req: CESScoreRequest): Observable<void> {
    return this.http.post<void>('/api/member/ces', req);
  }

  renewMembership(): Observable<PaymentCheckout> {
    return this.http.post<PaymentCheckout>('/api/member/renew', {});
  }

  upgradeMembership(req: UpgradeRequest): Observable<PaymentCheckout> {
    return this.http.post<PaymentCheckout>('/api/member/upgrade', req);
  }

  submitBankTransfer(req: BankTransferRequest): Observable<BankTransferPayment> {
    return this.http.post<BankTransferPayment>('/api/member/payments/bank-transfer', req);
  }

  getPartnerOffers(): Observable<PartnerOffer[]> {
    return this.http.get<PartnerOffer[]>('/api/member/offers');
  }

  saveWelcomeCard(png: Blob): Observable<{ imageUrl: string }> {
    return this.http.post<{ imageUrl: string }>('/api/member/welcome-card', png, {
      headers: { 'Content-Type': 'image/png' },
    });
  }

  getPublicServices(serviceType?: MemberServiceType | null): Observable<MemberServiceItem[]> {
    let params = new HttpParams();
    if (serviceType) params = params.set('serviceType', serviceType);
    return this.http.get<MemberServiceItem[]>('/api/member/services/catalog', { params });
  }

  getMyServices(): Observable<MemberServiceItem[]> {
    return this.http.get<MemberServiceItem[]>('/api/member/services');
  }

  createMyService(req: CreateMemberServiceRequest): Observable<MemberServiceItem> {
    return this.http.post<MemberServiceItem>('/api/member/services', req);
  }

  updateMyService(id: string, req: CreateMemberServiceRequest): Observable<MemberServiceItem> {
    return this.http.put<MemberServiceItem>(`/api/member/services/${id}`, req);
  }

  deleteMyService(id: string): Observable<void> {
    return this.http.delete<void>(`/api/member/services/${id}`);
  }

  toggleMyService(id: string): Observable<MemberServiceItem> {
    return this.http.patch<MemberServiceItem>(`/api/member/services/${id}/toggle`, {});
  }

  getMyServiceRequests(): Observable<MemberServiceRequestItem[]> {
    return this.http.get<MemberServiceRequestItem[]>('/api/member/service-requests');
  }

  createServiceRequest(serviceId: string, message: string): Observable<MemberServiceRequestItem> {
    return this.http.post<MemberServiceRequestItem>(`/api/member/services/${serviceId}/requests`, { message });
  }

  updateServiceRequestStatus(id: string, status: ServiceRequestStatus): Observable<MemberServiceRequestItem> {
    return this.http.patch<MemberServiceRequestItem>(`/api/member/service-requests/${id}/status`, { status });
  }

  getPublicMentors(): Observable<Mentor[]> {
    return this.http.get<Mentor[]>('/api/public/mentors');
  }

  getMyMentorships(): Observable<MentorshipBooking[]> {
    return this.http.get<MentorshipBooking[]>('/api/member/mentorships');
  }

  createMentorship(req: CreateMentorshipRequest): Observable<MentorshipBooking> {
    return this.http.post<MentorshipBooking>('/api/member/mentorships', req);
  }

  updateMentorshipStatus(id: string, status: MentorshipStatus): Observable<MentorshipBooking> {
    return this.http.patch<MentorshipBooking>(`/api/member/mentorships/${id}/status`, { status });
  }

  getPublicNews(): Observable<NewsArticle[]> {
    return this.http.get<NewsArticle[]>('/api/public/news');
  }

  getPublicNewsBySlug(slug: string): Observable<NewsArticle> {
    return this.http.get<NewsArticle>(`/api/public/news/${encodeURIComponent(slug)}`);
  }

  getActivities(): Observable<Activity[]> {
    return this.http.get<Activity[]>('/api/activities');
  }

  createActivity(req: CreateActivityRequest): Observable<Activity> {
    return this.http.post<Activity>('/api/admin/activities', req);
  }

  recordAttendance(activityId: string, membershipNumber: string): Observable<void> {
    return this.http.post<void>(`/api/admin/activities/${activityId}/attendance`, { membershipNumber });
  }

  getKpis(): Observable<KpiSnapshot> {
    return this.http.get<KpiSnapshot>('/api/admin/kpis');
  }

  getApplications(page = 0, size = 20): Observable<PagedResponse<ApplicationRow>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PagedResponse<ApplicationRow>>('/api/admin/applications', { params });
  }

  getAdminTiers(): Observable<Tier[]> {
    return this.http.get<Tier[]>('/api/admin/tiers');
  }

  getAdminTier(id: string): Observable<Tier> {
    return this.http.get<Tier>(`/api/admin/tiers/${id}`);
  }

  updateAdminTier(id: string, req: TierUpdateRequest): Observable<Tier> {
    return this.http.put<Tier>(`/api/admin/tiers/${id}`, req);
  }

  getOpenTickets(): Observable<SupportTicket[]> {
    return this.http.get<SupportTicket[]>('/api/admin/tickets');
  }

  chat(
    message: string,
    requesterName?: string,
    requesterEmail?: string,
    escalate?: boolean,
    department?: string,
  ): Observable<ChatResponse> {
    const req: ChatRequest = {
      message,
      ...(requesterName ? { requesterName } : {}),
      ...(requesterEmail ? { requesterEmail } : {}),
      ...(escalate ? { escalate: true } : {}),
      ...(department ? { department } : {}),
    };
    return this.http.post<ChatResponse>('/api/ai/chat', req);
  }

  getBylaws(): Observable<BylawSummary[]> {
    return this.http.get<BylawSummary[]>('/api/ai/admin/bylaws');
  }

  reindexBylaws(): Observable<void> {
    return this.http.post<void>('/api/ai/admin/bylaws/reindex', {});
  }
}
