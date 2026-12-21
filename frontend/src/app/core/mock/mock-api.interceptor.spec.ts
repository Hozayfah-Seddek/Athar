import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AuthMe, ChatResponse, MemberDashboard, Tier } from '../models/athar.models';
import { AdminKpis } from '../../features/admin/admin.models';
import { mockApiInterceptor, resetMockApiStore } from './mock-api.interceptor';

describe('mockApiInterceptor', () => {
  let http: HttpClient;

  beforeEach(() => {
    resetMockApiStore();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))],
    });
    http = TestBed.inject(HttpClient);
  });

  it('serves public tiers and guest auth state without a backend', async () => {
    const me = await firstValueFrom(http.get<AuthMe>('/api/auth/me'));
    expect(me.authenticated).toBe(false);

    const tiers = await firstValueFrom(http.get<Tier[]>('/api/public/tiers'));
    expect(tiers.length).toBeGreaterThanOrEqual(7);
    expect(tiers.some((t) => t.code === 'AMBASSADOR')).toBe(true);
  });

  it('supports persona impersonation, member dashboard, and staff KPIs', async () => {
    await firstValueFrom(http.post<AuthMe>('/api/public/demo/impersonate', { persona: 'ACTIVE_MEMBER' }));
    const dash = await firstValueFrom(http.get<MemberDashboard>('/api/member/me'));
    expect(dash.membershipNumber).toBe('ATH-00001001');

    await firstValueFrom(http.post<AuthMe>('/api/public/demo/impersonate', { persona: 'STAFF' }));
    const kpis = await firstValueFrom(http.get<AdminKpis>('/api/admin/kpis'));
    expect(kpis.activeMembers).toBeGreaterThan(0);
  });

  it('answers AI queries and creates support tickets on escalation', async () => {
    const reply = await firstValueFrom(
      http.post<ChatResponse>('/api/ai/chat', { message: 'ما هي رسوم عضوية السفير؟' }),
    );
    expect(reply.answer).toContain('750');
    expect(reply.redirectPath).toBe('/tiers');

    const escalated = await firstValueFrom(
      http.post<ChatResponse>('/api/ai/chat', { message: 'أحتاج مساعدة مخصصة', escalate: true, department: 'FINANCE' }),
    );
    expect(escalated.handoffTicketId).toBeTruthy();
  });
});
