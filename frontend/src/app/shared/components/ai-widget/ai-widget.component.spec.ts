import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AiWidgetComponent } from './ai-widget.component';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ChatResponse } from '../../../core/models/athar.models';
import { DemoHelperService } from '../../../core/services/demo-helper.service';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

describe('AiWidgetComponent assistant handoff', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiWidgetComponent],
      // Explicit HTTP providers: DemoHelperService injects HttpClient (no request is made in this suite).
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiService, useValue: { chat: vi.fn().mockReturnValue(of(null)) } },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  it('keeps the conversation open when a demo prompt arrives during a pending close', () => {
    vi.useFakeTimers();
    const demo = TestBed.inject(DemoHelperService);
    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { (): boolean; set: (v: boolean) => void } };
    comp.open.set(true);
    fixture.detectChanges();

    // Expanding the test helper starts the delayed close…
    demo.activeAssistant.set('demo');
    fixture.detectChanges();
    // …and a demo AI prompt arrives before that close finishes.
    demo.requestAiPrompt('ما فئات العضوية؟', false);
    fixture.detectChanges();
    vi.advanceTimersByTime(600);
    fixture.detectChanges();

    expect(comp.open()).toBe(true);
    expect(demo.activeAssistant()).toBe('ai');
  });
});

describe('AiWidgetComponent redirect confirmation', () => {
  let apiMock: { chat: ReturnType<typeof vi.fn> };
  let router: Router;

  beforeEach(async () => {
    apiMock = { chat: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [AiWidgetComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: apiMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
  });

  function makeRedirectResponse(path = '/admin', label = 'لوحة العمليات'): ChatResponse {
    return {
      answer: `يمكنك الانتقال إلى ${label}\n\nهل ترغب في الانتقال إلى «${label}» الآن؟`,
      citations: [path],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: path,
      redirectLabel: label,
    };
  }

  it('shows confirmation buttons and navigates when user clicks Yes', async () => {
    apiMock.chat.mockReturnValue(of(makeRedirectResponse('/admin', 'لوحة العمليات')));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'أين لوحة الإدارة؟';
    await comp.send();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const yesBtn = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('نعم، انتقل الآن'));
    expect(yesBtn).toBeTruthy();

    yesBtn!.click();
    fixture.detectChanges();

    expect(navSpy).toHaveBeenCalledWith('/admin');
  });

  it('auto-redirects when user types نعم without calling backend again', async () => {
    apiMock.chat.mockReturnValue(of(makeRedirectResponse('/member', 'لوحة تحكم العضو')));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'بطاقتي';
    await comp.send();
    fixture.detectChanges();

    comp.draft = 'نعم';
    await comp.send();
    fixture.detectChanges();

    expect(apiMock.chat).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith('/member');
  });

  it('dismisses redirect when user types لا without navigating', async () => {
    apiMock.chat.mockReturnValue(of(makeRedirectResponse('/tiers', 'فئات العضوية')));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'فئات العضوية';
    await comp.send();
    fixture.detectChanges();

    comp.draft = 'لا';
    await comp.send();
    fixture.detectChanges();

    expect(apiMock.chat).toHaveBeenCalledTimes(1);
    expect(navSpy).not.toHaveBeenCalled();
  });

  it('auto-redirects immediately without confirmation buttons when autoRedirect is true', async () => {
    apiMock.chat.mockReturnValue(of({ ...makeRedirectResponse('/admin/tickets', 'تذاكر الدعم'), autoRedirect: true }));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'خذني إلى تذاكر الدعم';
    await comp.send();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const yesBtn = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('نعم، انتقل الآن'));
    expect(yesBtn).toBeUndefined();
    expect(navSpy).toHaveBeenCalledWith('/admin/tickets');
  });

  it('asks before escalating to support ticket: Yes creates ticket, No ends without creating', async () => {
    const offerRes: ChatResponse = {
      answer: 'لم أجد إجابة.',
      citations: [],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      escalationOffered: true,
    };
    const createdRes: ChatResponse = {
      answer: 'تم إنشاء تذكرة الدعم بنجاح، رقم التذكرة: #t-123، ويمكنك متابعتها في صفحة التذاكر الخاصة بك.\n\nهل ترغب في الانتقال إلى «تفاصيل التذكرة» الآن؟',
      citations: [],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: 't-123',
      requesterDetailsRequired: false,
      redirectPath: '/member/tickets?ticket=t-123',
      redirectLabel: 'تفاصيل التذكرة',
      autoRedirect: false,
    };
    apiMock.chat.mockReturnValueOnce(of(offerRes)).mockReturnValueOnce(of(createdRes));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'سؤال غامض';
    await comp.send();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('لم أجد إجابة.');
    const escalateBtn = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('نعم، افتح تذكرة دعم'));
    expect(escalateBtn).toBeTruthy();

    escalateBtn!.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(apiMock.chat).toHaveBeenNthCalledWith(2, 'سؤال غامض', undefined, undefined, true, 'MEMBERSHIP');
    expect(root.textContent).toContain('#t-123');
    expect(root.textContent).toContain('صفحة التذاكر');

    const goBtn = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('نعم، انتقل الآن'));
    expect(goBtn).toBeTruthy();
    goBtn!.click();
    fixture.detectChanges();
    expect(navSpy).toHaveBeenCalledWith('/member/tickets?ticket=t-123');
  });

  it('ends escalation cleanly when user declines with No', async () => {
    apiMock.chat.mockReturnValueOnce(of({
      answer: 'لم أجد إجابة.',
      citations: [],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      escalationOffered: true,
    }));

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'سؤال غامض';
    await comp.send();
    fixture.detectChanges();

    comp.draft = 'لا';
    await comp.send();
    fixture.detectChanges();

    expect(apiMock.chat).toHaveBeenCalledTimes(1);
  });

  it('keeps escalation retryable with original question on HTTP 429 rejection', async () => {
    const offerRes: ChatResponse = {
      answer: 'لم أجد إجابة.',
      citations: [],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      escalationOffered: true,
    };
    const createdRes: ChatResponse = {
      answer: 'تم إنشاء تذكرة الدعم بنجاح، رقم التذكرة: #t-429',
      citations: [],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: 't-429',
      requesterDetailsRequired: false,
    };
    apiMock.chat
      .mockReturnValueOnce(of(offerRes))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 429, statusText: 'Too Many Requests' })))
      .mockReturnValueOnce(of(createdRes));

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'سؤال يحتاج دعم';
    await comp.send();
    fixture.detectChanges();

    // First escalation attempt fails with 429
    comp.draft = 'نعم';
    await comp.send();
    fixture.detectChanges();

    // Retry by typing نعم should retry escalation with original question (not send "نعم" as chat)
    comp.draft = 'نعم';
    await comp.send();
    fixture.detectChanges();

    expect(apiMock.chat).toHaveBeenNthCalledWith(2, 'سؤال يحتاج دعم', undefined, undefined, true, 'MEMBERSHIP');
    expect(apiMock.chat).toHaveBeenNthCalledWith(3, 'سؤال يحتاج دعم', undefined, undefined, true, 'MEMBERSHIP');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('#t-429');
  });

  it('does not leave escalation retryable on unknown-outcome 408 or 500 failure', async () => {
    for (const status of [408, 500]) {
      apiMock.chat.mockReset();
      apiMock.chat
        .mockReturnValueOnce(of({
          answer: 'لم أجد إجابة.',
          citations: [],
          intent: 'INFORMATIONAL',
          department: 'MEMBERSHIP',
          handoffTicketId: null,
          requesterDetailsRequired: false,
          escalationOffered: true,
        }))
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status, statusText: 'Error' })));

      const fixture = TestBed.createComponent(AiWidgetComponent);
      const comp = fixture.componentInstance as unknown as { open: { set: (v: boolean) => void }; draft: string; send: () => Promise<void> };
      comp.open.set(true);
      fixture.detectChanges();

      comp.draft = 'سؤال يحتاج دعم';
      await comp.send();
      fixture.detectChanges();

      comp.draft = 'نعم';
      await comp.send();
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      const retryBtn = Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes('نعم، افتح تذكرة دعم'));
      expect(retryBtn).toBeUndefined();
      expect(root.textContent).toContain('لتجنب تكرار التذكرة');
    }
  });

  it('drops stale response and auto-redirect when auth identity changes before effect flushes', async () => {
    const response$ = new Subject<ChatResponse>();
    apiMock.chat.mockReturnValue(response$.asObservable());
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const auth = TestBed.inject(AuthService);
    auth.me.set({ authenticated: true, username: 'member1@athar.cx.sa', roles: ['ROLE_MEMBER'], memberStatus: 'ACTIVE' });

    const fixture = TestBed.createComponent(AiWidgetComponent);
    const comp = fixture.componentInstance as unknown as {
      open: { set: (v: boolean) => void };
      draft: string;
      messages: () => { sender: string; text: string }[];
      send: () => Promise<void>;
    };
    comp.open.set(true);
    fixture.detectChanges();

    comp.draft = 'افتح لوحة التحكم';
    const sendPromise = comp.send();

    // Switch user BEFORE detectChanges() flushes the Angular component effect
    auth.me.set({ authenticated: true, username: 'member2@athar.cx.sa', roles: ['ROLE_MEMBER'], memberStatus: 'ACTIVE' });

    // Stale request completes while username-reset effect has not yet run
    response$.next({
      answer: 'تم فتح لوحة التحكم',
      citations: ['/admin'],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/admin',
      redirectLabel: 'لوحة العمليات',
      autoRedirect: true,
    });
    response$.complete();
    await sendPromise;

    expect(navSpy).not.toHaveBeenCalled();
    expect(comp.messages().some((m) => m.text.includes('تم فتح لوحة التحكم'))).toBe(false);

    fixture.detectChanges();
    expect(comp.messages().length).toBe(1);
    expect(comp.messages()[0].sender).toBe('assistant');
  });
});
