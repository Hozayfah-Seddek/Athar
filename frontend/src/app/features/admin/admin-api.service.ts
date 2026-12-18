import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BankTransferPayment, CxDomain, MemberServiceItem, NewsArticle, ServiceApprovalStatus } from '../../core/models/athar.models';
import {
  ActivityInput,
  AdminActivity,
  AdminKpis,
  AdminTier,
  ApplicationRow,
  Attendee,
  BylawSummary,
  CheckInCode,
  CheckInResult,
  CxDomainInput,
  Department,
  MemberStatus,
  NewsArticleInput,
  Page,
  StaffMember,
  TicketMessage,
  TicketPriority,
  TicketRow,
  TicketStatus,
  TicketUpdate,
  TierCreate,
  TierUpdate,
} from './admin.models';

/** All staff endpoints (/api/admin/** and /api/ai/admin/**). Session cookie + XSRF are added by HttpClient. */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);

  kpis(fresh = false): Promise<AdminKpis> {
    const params = new HttpParams().set('fresh', fresh);
    return firstValueFrom(this.http.get<AdminKpis>('/api/admin/kpis', { params }));
  }

  applications(opts: { page: number; size: number; status: MemberStatus | null; q: string }): Promise<Page<ApplicationRow>> {
    let params = new HttpParams().set('page', opts.page).set('size', opts.size);
    if (opts.status) params = params.set('status', opts.status);
    if (opts.q.trim()) params = params.set('q', opts.q.trim());
    return firstValueFrom(this.http.get<Page<ApplicationRow>>('/api/admin/applications', { params }));
  }

  applicationAction(id: string, action: 'approve' | 'reject' | 'suspend' | 'reinstate', reason?: string): Promise<ApplicationRow> {
    const trimmed = reason?.trim();
    return firstValueFrom(this.http.post<ApplicationRow>(`/api/admin/applications/${id}/${action}`, trimmed ? { reason: trimmed } : {}));
  }

  updateWelcomePost(id: string, status: 'NOT_APPLICABLE' | 'SCHEDULED' | 'PUBLISHED'): Promise<ApplicationRow> {
    return firstValueFrom(this.http.patch<ApplicationRow>(`/api/admin/applications/${id}/welcome-post`, { status }));
  }

  publishWelcomePost(id: string): Promise<{ member: ApplicationRow; mocked: boolean; postIds: string[]; hasCardImage: boolean }> {
    return firstValueFrom(
      this.http.post<{ member: ApplicationRow; mocked: boolean; postIds: string[]; hasCardImage: boolean }>(
        `/api/admin/applications/${id}/welcome-post/publish`,
        {},
      ),
    );
  }

  bankTransfers(): Promise<BankTransferPayment[]> {
    return firstValueFrom(this.http.get<BankTransferPayment[]>('/api/admin/payments/bank-transfers'));
  }

  confirmBankTransfer(id: string): Promise<BankTransferPayment> {
    return firstValueFrom(this.http.post<BankTransferPayment>(`/api/admin/payments/${id}/confirm`, {}));
  }

  rejectBankTransfer(id: string): Promise<BankTransferPayment> {
    return firstValueFrom(this.http.post<BankTransferPayment>(`/api/admin/payments/${id}/reject`, {}));
  }

  domains(): Promise<CxDomain[]> {
    return firstValueFrom(this.http.get<CxDomain[]>('/api/admin/domains'));
  }

  createDomain(req: CxDomainInput): Promise<CxDomain> {
    return firstValueFrom(this.http.post<CxDomain>('/api/admin/domains', req));
  }

  updateDomain(id: string, req: CxDomainInput): Promise<CxDomain> {
    return firstValueFrom(this.http.put<CxDomain>(`/api/admin/domains/${id}`, req));
  }

  deleteDomain(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/admin/domains/${id}`));
  }

  staff(): Promise<StaffMember[]> {
    return firstValueFrom(this.http.get<StaffMember[]>('/api/admin/staff'));
  }

  tiers(): Promise<AdminTier[]> {
    return firstValueFrom(this.http.get<AdminTier[]>('/api/admin/tiers'));
  }

  createTier(req: TierCreate): Promise<AdminTier> {
    return firstValueFrom(this.http.post<AdminTier>('/api/admin/tiers', req));
  }

  updateTier(id: string, req: TierUpdate): Promise<AdminTier> {
    return firstValueFrom(this.http.put<AdminTier>(`/api/admin/tiers/${id}`, req));
  }

  activities(): Promise<AdminActivity[]> {
    return firstValueFrom(this.http.get<AdminActivity[]>('/api/admin/activities'));
  }

  createActivity(req: ActivityInput): Promise<unknown> {
    return firstValueFrom(this.http.post('/api/admin/activities', req));
  }

  updateActivity(id: string, req: ActivityInput): Promise<unknown> {
    return firstValueFrom(this.http.put(`/api/admin/activities/${id}`, req));
  }

  deleteActivity(id: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(`/api/admin/activities/${id}`));
  }

  attendees(activityId: string): Promise<Attendee[]> {
    return firstValueFrom(this.http.get<Attendee[]>(`/api/admin/activities/${activityId}/attendance`));
  }

  checkInCode(activityId: string): Promise<CheckInCode> {
    return firstValueFrom(this.http.get<CheckInCode>(`/api/admin/activities/${activityId}/checkin-code`));
  }

  checkIn(activityId: string, membershipNumber: string): Promise<CheckInResult> {
    return firstValueFrom(
      this.http.post<CheckInResult>(`/api/admin/activities/${activityId}/attendance`, { membershipNumber }),
    );
  }

  tickets(filters: { status: TicketStatus | null; department: Department | null; priority?: TicketPriority | null }): Promise<TicketRow[]> {
    let params = new HttpParams();
    if (filters.status) params = params.set('status', filters.status);
    if (filters.department) params = params.set('department', filters.department);
    if (filters.priority) params = params.set('priority', filters.priority);
    return firstValueFrom(this.http.get<TicketRow[]>('/api/admin/tickets', { params }));
  }

  updateTicket(id: string, req: TicketUpdate): Promise<TicketRow> {
    return firstValueFrom(this.http.patch<TicketRow>(`/api/admin/tickets/${id}`, req));
  }

  ticketMessages(id: string): Promise<TicketMessage[]> {
    return firstValueFrom(this.http.get<TicketMessage[]>(`/api/admin/tickets/${id}/messages`));
  }

  replyToTicket(id: string, body: string): Promise<TicketMessage> {
    return firstValueFrom(this.http.post<TicketMessage>(`/api/admin/tickets/${id}/messages`, { body }));
  }

  bylaws(): Promise<BylawSummary[]> {
    return firstValueFrom(this.http.get<BylawSummary[]>('/api/ai/admin/bylaws'));
  }

  bylawContent(file: string): Promise<{ file: string; title: string; content: string }> {
    return firstValueFrom(
      this.http.get<{ file: string; title: string; content: string }>(
        `/api/ai/admin/bylaws/${encodeURIComponent(file)}`,
      ),
    );
  }

  updateBylaw(file: string, content: string): Promise<BylawSummary & { indexed: boolean; persisted: boolean }> {
    return firstValueFrom(
      this.http.put<BylawSummary & { indexed: boolean; persisted: boolean }>(
        `/api/ai/admin/bylaws/${encodeURIComponent(file)}`,
        { content },
      ),
    );
  }

  reindexBylaws(): Promise<{ indexed: boolean }> {
    return firstValueFrom(this.http.post<{ indexed: boolean }>('/api/ai/admin/bylaws/reindex', {}));
  }

  news(): Promise<NewsArticle[]> {
    return firstValueFrom(this.http.get<NewsArticle[]>('/api/admin/news'));
  }

  createNews(req: NewsArticleInput): Promise<NewsArticle> {
    return firstValueFrom(this.http.post<NewsArticle>('/api/admin/news', req));
  }

  updateNews(id: string, req: NewsArticleInput): Promise<NewsArticle> {
    return firstValueFrom(this.http.put<NewsArticle>(`/api/admin/news/${id}`, req));
  }

  deleteNews(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/admin/news/${id}`));
  }

  services(status: ServiceApprovalStatus | null = null): Promise<MemberServiceItem[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    return firstValueFrom(this.http.get<MemberServiceItem[]>('/api/admin/services', { params }));
  }

  approveService(id: string, version?: number): Promise<MemberServiceItem> {
    return firstValueFrom(
      this.http.post<MemberServiceItem>(
        `/api/admin/services/${id}/approve`,
        version != null ? { version } : {},
      ),
    );
  }

  rejectService(id: string, reason?: string, version?: number): Promise<MemberServiceItem> {
    const body: { reason?: string; version?: number } = {};
    if (reason) body.reason = reason;
    if (version != null) body.version = version;
    return firstValueFrom(this.http.post<MemberServiceItem>(`/api/admin/services/${id}/reject`, body));
  }
}

const HTTP_STATUS_MESSAGES: Record<number, string> = {
  0: 'تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.',
  401: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
  403: 'هذا الإجراء متاح لموظفي الجمعية فقط.',
  404: 'العنصر غير موجود، ربما حُذف. حدّث الصفحة.',
};

const DETAIL_STATUS_PREFIX: Record<number, { prefix: string; fallback: string }> = {
  400: { prefix: 'بيانات غير صالحة: ', fallback: 'تحقق من البيانات المدخلة.' },
  409: { prefix: 'لا يمكن تنفيذ الإجراء: ', fallback: 'لا يمكن تنفيذ الإجراء في الحالة الحالية.' },
};

/** Arabic message for a failed staff request (uses the RFC 9457 `detail` when the backend sends one). */
export function errorMessage(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) {
    return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  }
  const fixed = HTTP_STATUS_MESSAGES[err.status];
  if (fixed) return fixed;

  const detailRule = DETAIL_STATUS_PREFIX[err.status];
  if (detailRule) {
    const detail = (err.error as { detail?: string } | null)?.detail;
    return detail ? `${detailRule.prefix}${detail}` : detailRule.fallback;
  }
  return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
