import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import {
  Activity,
  AuthMe,
  BankTransferPayment,
  BankTransferRequest,
  CESScoreRequest,
  ChatRequest,
  ChatResponse,
  CreateMemberServiceRequest,
  CreateMentorshipRequest,
  CxDomain,
  DirectoryEntry,
  MemberDashboard,
  MemberProfile,
  MemberServiceItem,
  MemberServiceRequestItem,
  Mentor,
  MentorshipBooking,
  NewsArticle,
  OnboardingRequest,
  OnboardingResult,
  OrgDirectoryEntry,
  PaymentCheckout,
  ServiceRequestStatus,
  UpgradeOption,
  UpgradeRequest,
} from '../models/athar.models';
import {
  ActivityInput,
  AdminActivity,
  AdminKpis,
  AdminTier,
  ApplicationRow,
  BylawSummary,
  CheckInCode,
  CheckInResult,
  CxDomainInput,
  Department,
  MemberStatus,
  NewsArticleInput,
  Page,
  TicketMessage,
  TicketRow,
  TicketStatus,
  TicketUpdate,
  TierCreate,
  TierUpdate,
} from '../../features/admin/admin.models';
import { createInitialMockState, MockMemberRecord, MockStoreState } from './mock-seed';

const PERSONA_EMAILS: Record<string, string> = {
  STAFF: 'staff@athar.cx.sa',
  ACTIVE_MEMBER: 'member@athar.cx.sa',
  PENDING_PAYMENT: 'fahad@athar.cx.sa',
  GRACE_PERIOD: 'abdullah@athar.cx.sa',
  COMPANY_MEMBER: 'company.demo@athar.cx.sa',
};

let store: MockStoreState = createInitialMockState();
let idCounter = 100;

function nextId(prefix: string): string {
  return `${prefix}-${++idCounter}`;
}

export function resetMockApiStore(): void {
  store = createInitialMockState();
  idCounter = 100;
}

function ok<T>(body: T, status = 200): Observable<HttpEvent<unknown>> {
  return of(new HttpResponse({ status, body }));
}

function fail(status: number, detail: string): Observable<HttpEvent<unknown>> {
  return throwError(() => new HttpErrorResponse({ status, error: { detail } }));
}

function currentMember(): MockMemberRecord | null {
  if (!store.currentUserEmail) return null;
  const email = store.currentUserEmail.toLowerCase();
  return store.members.find((m) => m.email.toLowerCase() === email) ?? null;
}

function toAuthMe(member: MockMemberRecord | null): AuthMe {
  if (!member) {
    return { authenticated: false, username: null, roles: [], memberStatus: null, accountType: null };
  }
  return {
    authenticated: true,
    username: member.email,
    roles: [...member.roles],
    memberStatus: member.status,
    accountType: member.accountType ?? 'INDIVIDUAL',
  };
}

function computeBadges(m: MockMemberRecord): string[] {
  const badges: string[] = [];
  if (m.points >= 50) badges.push('مبادر أثر');
  if (m.points >= 120) badges.push('رائد تجربة العميل');
  if (m.volunteerCount >= 1) badges.push('متطوع فاعل');
  if (m.tierCode === 'AMBASSADOR') badges.push('سفير الجمعية');
  return badges;
}

function buildDashboard(m: MockMemberRecord): MemberDashboard {
  const tier = store.tiers.find((t) => t.code === m.tierCode);
  const fee = tier?.annualFeeHalalas ?? 25000;
  const audience = m.accountType ?? 'INDIVIDUAL';
  const upgradeOptions: UpgradeOption[] = store.tiers
    .filter((t) => t.status === 'PUBLISHED' && t.audience === audience && t.annualFeeHalalas > fee)
    .map((t) => ({
      tierCode: t.code,
      tierNameAr: t.nameAr,
      targetFeeHalalas: t.annualFeeHalalas,
      differenceHalalas: t.annualFeeHalalas - fee,
      requiresLinkedin: t.code === 'AMBASSADOR',
    }));

  return {
    membershipNumber: m.membershipNumber,
    fullNameAr: m.fullNameAr,
    fullNameEn: m.fullNameEn,
    tierCode: m.tierCode,
    tierNameAr: m.tierNameAr,
    status: m.status,
    points: m.points,
    badges: computeBadges(m),
    joinedAt: m.joinedAt,
    expiresAt: m.expiresAt,
    eventsAttended: m.eventsAttended,
    workshopsAttended: m.workshopsAttended,
    volunteerCount: m.volunteerCount,
    cesResponses: m.cesResponses,
    accountType: audience,
    annualFeeHalalas: fee,
    linkedinUrl: m.linkedinUrl,
    welcomePostStatus: m.welcomePostStatus,
    welcomePostScheduledFor: m.welcomePostScheduledFor,
    tierCardBgImage: tier?.cardBgImage ?? null,
    pendingBankTransferRef: m.pendingBankTransferRef,
    upgradeOptions,
    referralCode: m.referralCode,
    referredCount: m.referredCount,
    referralPointsEarned: m.referralPointsEarned,
  };
}

function toApplicationRow(m: MockMemberRecord): ApplicationRow {
  return {
    id: m.id,
    membershipNumber: m.membershipNumber,
    fullNameAr: m.fullNameAr,
    email: m.email,
    tierCode: m.tierCode,
    status: m.status,
    createdAt: m.createdAt,
    tierNameAr: m.tierNameAr,
    points: m.points,
    expiresAt: m.expiresAt,
    accountType: m.accountType,
    welcomePostStatus: m.welcomePostStatus,
    welcomePostScheduledFor: m.welcomePostScheduledFor,
    statusReason: m.statusReason,
  };
}

function redactPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/\bSA\d{22}\b/gi, '[IBAN]')
    .replace(/(?:\+966|00966|05)\d{8}\b/g, '[PHONE]')
    .replace(/\b[12]\d{9}\b/g, '[NATIONAL_ID]');
}

function handleAiChat(body: ChatRequest): ChatResponse {
  const raw = (body.message ?? '').trim();
  const redacted = redactPii(raw);
  const member = currentMember();

  // Explicit escalation -> create a real support ticket in the demo store
  if (body.escalate) {
    const dept = (body.department as Department) || 'MEMBERSHIP';
    const ticket: TicketRow = {
      id: nextId('tkt'),
      department: dept,
      intent: 'INFORMATIONAL',
      priority: 'NORMAL',
      summaryAr: redacted.slice(0, 60) || 'استفسار محال من المساعد الذكي',
      questionRedacted: redacted,
      membershipNumber: member?.membershipNumber ?? null,
      requesterName: body.requesterName ?? member?.fullNameAr ?? 'زائر',
      requesterEmail: body.requesterEmail ?? member?.email ?? null,
      status: 'OPEN',
      staffNote: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      assignedTo: null,
      memberId: member?.id ?? null,
    };
    store.tickets.unshift(ticket);
    store.ticketMessages[ticket.id] = [];
    return {
      answer: `تم إنشاء تذكرة دعم برقم ${ticket.id} وإحالتها إلى الفريق المختص (وضع العرض التفاعلي). يمكنك متابعتها من صفحة التذاكر.`,
      citations: [],
      intent: 'ESCALATION',
      department: dept,
      handoffTicketId: ticket.id,
      requesterDetailsRequired: false,
      agentRole: 'SUPPORT_AGENT',
    };
  }

  // Member verification lookup by ATH-XXXXXXXX
  const athMatch = raw.match(/ATH-\d{4,10}/i);
  if (athMatch) {
    const code = athMatch[0].toUpperCase();
    const found = store.members.find((m) => m.membershipNumber.toUpperCase() === code);
    if (found) {
      return {
        answer: `نتيجة التحقق من العضوية (${found.membershipNumber}):\n• الفئة: ${found.tierNameAr}\n• الحالة: ${found.status}\n• تاريخ الانتهاء: ${found.expiresAt ? found.expiresAt.slice(0, 10) : 'غير محدد'}\n(لا يتم عرض أي بيانات شخصية التزاماً بسياسة Zero-PII).`,
        citations: ['التحقق الفوري من سجل العضويات'],
        intent: 'MEMBER_VERIFICATION',
        department: 'MEMBERSHIP',
        handoffTicketId: null,
        requesterDetailsRequired: false,
        agentRole: 'MEMBERSHIP_AGENT',
      };
    }
    return {
      answer: `لم يتم العثور على عضوية مسجلة بالرقم ${code}. تأكد من صحة الرقم وحاول مرة أخرى.`,
      citations: [],
      intent: 'MEMBER_VERIFICATION',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      agentRole: 'MEMBERSHIP_AGENT',
    };
  }

  // Keyword matching over CXA bylaws & navigation
  if (/رسوم|سعر|أسعار|باقة|باقات|فئة|فئات|منتسب|ممارس|سفير|داعم|منشآت/.test(raw)) {
    return {
      answer:
        'فئات العضوية السنوية في جمعية تجربة العميل السعودية:\n• الأفراد: منتسب (250 ر.س)، ممارس (500 ر.س)، سفير (750 ر.س)، داعم (100,000 ر.س).\n• المنشآت: ناشئة (5,000 ر.س)، ذهبية (15,000 ر.س)، ماسية (30,000 ر.س).\nيمكنك مقارنة المزايا كاملة والتسجيل مباشرة من صفحة الفئات.',
      citations: ['لائحة العضويات والرسوم — المادة 1 و2'],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/tiers',
      redirectLabel: 'استعراض مقارنة الفئات',
      agentRole: 'MEMBERSHIP_AGENT',
    };
  }

  if (/ترقية|تجديد|سماح|فرق/.test(raw)) {
    return {
      answer:
        'يمكن للعضو الفاعل الترقية إلى فئة أعلى بدفع فرق الرسوم فقط من لوحة العضو. كما تُمنح فترة سماح لمدة 30 يوماً بعد انتهاء الاشتراك لإتمام التجديد دون فقدان النقاط.',
      citations: ['لائحة العضويات والرسوم — المادة 3'],
      intent: 'INFORMATIONAL',
      department: 'FINANCE',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/member/dashboard',
      redirectLabel: 'فتح لوحة العضو',
      agentRole: 'MEMBERSHIP_AGENT',
    };
  }

  if (/فعالي|ورشة|حضور|نقاط|تطوع|QR|شهادة/i.test(raw)) {
    return {
      answer:
        'تُحتسب نقاط الأثر تلقائياً عند تسجيل الحضور برمز QR:\n• حضور فعالية: 25 نقطة\n• ورشة عمل: 40 نقطة\n• مبادرة تطوعية معتمدة: 50 نقطة\n• إحالة عضو جديد: 20 نقطة.',
      citations: ['سياسة التطوع ونقاط الأثر'],
      intent: 'INFORMATIONAL',
      department: 'EVENTS',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/activities',
      redirectLabel: 'تصفح الأنشطة والفعاليات',
      agentRole: 'INSIGHTS_AGENT',
    };
  }

  if (/إرشاد|مرشد|خدمات|استشار/.test(raw)) {
    return {
      answer:
        'تتيح منصة أثر للأعضاء حجز جلسات إرشاد فردية (1-on-1) مع مرشدين معتمدين، كما تتيح طلب خدمات استشارية وتطوعية من المنشآت الأعضاء المعتمدة.',
      citations: ['الأسئلة الشائعة للجمعية'],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/services',
      redirectLabel: 'بوابة خدمات المنشآت',
      agentRole: 'MEMBERSHIP_AGENT',
    };
  }

  if (/تسجيل|انضم|اشتراك|بطاقة|لينكدإن|LinkedIn/i.test(raw)) {
    return {
      answer:
        'للانضمام إلى الجمعية، أكمل خطوات التسجيل في صفحة الانضمام وسيتم إصدار بطاقتك الرقمية فور التفعيل مع إمكانية تصميم بطاقة LinkedIn ومشاركتها مباشرة.',
      citations: ['الأسئلة الشائعة للجمعية'],
      intent: 'INFORMATIONAL',
      department: 'MEMBERSHIP',
      handoffTicketId: null,
      requesterDetailsRequired: false,
      redirectPath: '/register',
      redirectLabel: 'بدء التسجيل الآن',
      agentRole: 'MEMBERSHIP_AGENT',
    };
  }

  return {
    answer:
      'أهلاً بك في مساعد أثر (وضع العرض التفاعلي بدون خادم). يمكنك سؤالي عن فئات العضوية والرسوم، الترقية والتجديد، الفعاليات ونقاط الأثر، أو التحقق من رقم عضوية مثل ATH-00001001 — أو إحالة استفسارك كـ تذكرة دعم.',
    citations: ['الأسئلة الشائعة للجمعية'],
    intent: 'INFORMATIONAL',
    department: 'MEMBERSHIP',
    handoffTicketId: null,
    requesterDetailsRequired: !member,
    escalationOffered: true,
    agentRole: 'SUPPORT_AGENT',
  };
}

function buildKpis(): AdminKpis {
  const active = store.members.filter((m) => m.status === 'ACTIVE');
  const pendingReview = store.members.filter((m) => m.status === 'PENDING_REVIEW').length;
  const pendingPayment = store.members.filter((m) => m.status === 'PENDING_PAYMENT').length;
  const expired = store.members.filter((m) => m.status === 'EXPIRED').length;
  const suspended = store.members.filter((m) => m.status === 'SUSPENDED').length;
  const grace = store.members.filter((m) => m.status === 'GRACE_PERIOD').length;
  const openTickets = store.tickets.filter((t) => t.status !== 'CLOSED');
  const highPriority = openTickets.filter((t) => t.priority === 'HIGH').length;

  const activeByTier = store.tiers
    .map((t) => ({
      tierCode: t.code,
      tierNameAr: t.nameAr,
      members: active.filter((m) => m.tierCode === t.code).length,
    }))
    .filter((x) => x.members > 0);

  const departments: Department[] = ['MEMBERSHIP', 'FINANCE', 'EVENTS', 'LEGAL'];
  const unresolvedByDepartment = departments
    .map((d) => ({
      department: d,
      tickets: openTickets.filter((t) => t.department === d).length,
    }))
    .filter((x) => x.tickets > 0);

  const annualRevenueHalalas = active.reduce((sum, m) => {
    const t = store.tiers.find((tier) => tier.code === m.tierCode);
    return sum + (t?.annualFeeHalalas ?? 0);
  }, 0);

  const totalCesResponses = store.cesTouchpoints.reduce((s, c) => s + c.responses, 0);
  const weightedCes = store.cesTouchpoints.reduce((s, c) => s + c.averageScore * c.responses, 0);

  return {
    activeMembers: active.length,
    pendingApplications: pendingReview + pendingPayment,
    expiredMembers: expired,
    ces30dAverage: totalCesResponses ? Number((weightedCes / totalCesResponses).toFixed(2)) : null,
    ces30dResponses: totalCesResponses,
    openTickets: openTickets.length,
    computedAt: new Date().toISOString(),
    suspendedMembers: suspended,
    annualRevenueHalalas,
    attendance30d: store.activities.reduce((s, a) => s + a.attendees.length, 0),
    upcomingActivities: store.activities.length,
    highPriorityTickets: highPriority,
    activeByTier,
    unresolvedByDepartment,
    pendingReview,
    gracePeriodMembers: grace,
    expiringSoonMembers: 1,
    zeroPointsActiveMembers: active.filter((m) => m.points === 0).length,
    cesByTouchpoint: [...store.cesTouchpoints],
  };
}

function handleApiRequest(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const method = req.method.toUpperCase();
  const path = req.url.split('?')[0];

  // ---------------- AUTH ----------------
  if (method === 'GET' && path === '/api/auth/me') {
    return ok(toAuthMe(currentMember()));
  }

  if (method === 'POST' && path === '/api/auth/login') {
    let username = '';
    if (typeof req.body === 'string') {
      const params = new URLSearchParams(req.body);
      username = (params.get('username') ?? '').trim().toLowerCase();
    } else if (req.body && typeof req.body === 'object') {
      username = String((req.body as Record<string, unknown>)['username'] ?? '').trim().toLowerCase();
    }
    const member = store.members.find((m) => m.email.toLowerCase() === username);
    if (!member) {
      return fail(401, 'بيانات الدخول غير صحيحة. جرّب member@athar.cx.sa أو staff@athar.cx.sa.');
    }
    if (member.status === 'SUSPENDED') {
      return fail(403, 'هذا الحساب موقوف حالياً.');
    }
    store.currentUserEmail = member.email;
    return ok(null, 200);
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    store.currentUserEmail = null;
    return ok(null, 204);
  }

  // ---------------- DEMO HELPER ----------------
  if (method === 'GET' && path === '/api/public/demo/status') {
    return ok({ enabled: true });
  }

  if (method === 'POST' && path === '/api/public/demo/seed') {
    const email = store.currentUserEmail;
    resetMockApiStore();
    store.currentUserEmail = email;
    return ok({
      membersCount: store.members.length,
      activitiesCount: store.activities.length,
      liveActivityId: store.activities[0]?.id ?? 'act-live',
    });
  }

  if (method === 'POST' && path === '/api/public/demo/impersonate') {
    const persona = String((req.body as { persona?: string } | null)?.persona ?? 'GUEST').toUpperCase();
    if (persona === 'GUEST') {
      store.currentUserEmail = null;
      return ok(toAuthMe(null));
    }
    const email = PERSONA_EMAILS[persona];
    if (!email) return fail(400, `شخصية غير معروفة: ${persona}`);
    store.currentUserEmail = email;
    return ok(toAuthMe(currentMember()));
  }

  if (method === 'POST' && path === '/api/public/demo/checkin-link') {
    const live = store.activities[0];
    const member = currentMember();
    if (live && member) {
      live.attendees = live.attendees.filter((a) => a.membershipNumber !== member.membershipNumber);
    }
    return ok({
      activityId: live.id,
      token: live.checkinToken,
      titleAr: live.titleAr,
    });
  }

  // ---------------- PUBLIC ----------------
  if (method === 'GET' && path === '/api/public/tiers') {
    return ok(store.tiers.filter((t) => t.status === 'PUBLISHED' && t.visibility === 'PUBLIC'));
  }

  if (method === 'GET' && path === '/api/public/domains') {
    return ok(store.domains.filter((d) => d.active));
  }

  if (method === 'GET' && path === '/api/public/directory') {
    const entries: DirectoryEntry[] = store.members
      .filter((m) => m.status === 'ACTIVE' && m.profile.showInDirectory)
      .map((m) => ({
        fullNameAr: m.fullNameAr,
        fullNameEn: m.fullNameEn,
        tierNameAr: m.tierNameAr,
        bioAr: m.profile.bioAr,
        specialties: m.profile.specialties,
        speakerAvailable: m.profile.speakerAvailable,
      }));
    return ok(entries);
  }

  if (method === 'GET' && path === '/api/public/organizations') {
    const orgs: OrgDirectoryEntry[] = store.members
      .filter((m) => m.status === 'ACTIVE' && m.organization)
      .map((m) => m.organization!);
    return ok(orgs);
  }

  if (method === 'POST' && path === '/api/public/onboarding') {
    const body = req.body as OnboardingRequest;
    const tier = store.tiers.find((t) => t.code === body.tierCode) ?? store.tiers[0];
    const num = `ATH-${String(20260000 + store.members.length + 1).slice(-8)}`;
    const isCompany = body.accountType === 'COMPANY';
    const fullNameAr = isCompany
      ? body.company?.companyName?.trim() || `${body.firstNameAr} ${body.lastNameAr}`
      : `${body.firstNameAr} ${body.lastNameAr}`.trim();
    const newMember: MockMemberRecord = {
      id: nextId('mem'),
      membershipNumber: num,
      fullNameAr,
      fullNameEn: `${body.firstNameEn ?? ''} ${body.lastNameEn ?? ''}`.trim() || fullNameAr,
      email: body.email.trim().toLowerCase(),
      tierCode: tier.code,
      tierNameAr: tier.nameAr,
      status: 'ACTIVE',
      points: 20,
      createdAt: new Date().toISOString(),
      joinedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      accountType: body.accountType,
      welcomePostStatus: tier.code === 'AMBASSADOR' || isCompany ? 'SCHEDULED' : 'NOT_APPLICABLE',
      welcomePostScheduledFor: null,
      statusReason: null,
      roles: ['ROLE_MEMBER'],
      linkedinUrl: body.linkedinUrl ?? null,
      referralCode: `ATH-${num.slice(-5)}`,
      referredCount: 0,
      referralPointsEarned: 0,
      eventsAttended: 0,
      workshopsAttended: 0,
      volunteerCount: 0,
      cesResponses: 0,
      pendingBankTransferRef: null,
      organizationName: isCompany ? fullNameAr : null,
      organization: isCompany
        ? {
            id: nextId('org'),
            companyName: fullNameAr,
            tierCode: tier.code,
            tierNameAr: tier.nameAr,
            descriptionAr: body.company?.descriptionAr ?? null,
            websiteUrl: body.company?.websiteUrl ?? null,
            productsSummaryAr: body.company?.productsSummaryAr ?? null,
          }
        : null,
      profile: {
        bioAr: '',
        specialties: [],
        showInDirectory: false,
        speakerAvailable: false,
      },
    };
    store.members.unshift(newMember);
    store.currentUserEmail = newMember.email;
    const res: OnboardingResult = {
      membershipNumber: num,
      status: 'ACTIVE',
      paymentReference: `DEMO-PAY-${num}`,
      checkoutUrl: null,
    };
    return ok(res, 201);
  }

  if (method === 'POST' && (path === '/api/public/ces' || path === '/api/member/ces')) {
    const body = req.body as CESScoreRequest;
    const existing = store.cesTouchpoints.find((c) => c.touchpoint === body.touchpoint);
    if (existing) {
      const total = existing.averageScore * existing.responses + body.score;
      existing.responses += 1;
      existing.averageScore = Number((total / existing.responses).toFixed(2));
    } else {
      store.cesTouchpoints.push({ touchpoint: body.touchpoint, averageScore: body.score, responses: 1 });
    }
    const m = currentMember();
    if (m) m.cesResponses += 1;
    return ok(null, 204);
  }

  if (method === 'GET' && path === '/api/public/mentors') {
    const mentors: Mentor[] = store.members
      .filter((m) => m.status === 'ACTIVE' && m.profile.speakerAvailable)
      .map((m) => ({
        memberId: m.id,
        fullNameAr: m.fullNameAr,
        fullNameEn: m.fullNameEn,
        tierNameAr: m.tierNameAr,
        bioAr: m.profile.bioAr,
        specialties: m.profile.specialties,
      }));
    return ok(mentors);
  }

  if (method === 'GET' && path === '/api/public/news') {
    return ok(store.news.filter((n) => n.published));
  }

  const publicNewsSlug = path.match(/^\/api\/public\/news\/([^/]+)$/);
  if (method === 'GET' && publicNewsSlug) {
    const slug = decodeURIComponent(publicNewsSlug[1]);
    const article = store.news.find((n) => n.slug === slug && n.published);
    return article ? ok(article) : fail(404, 'المقال غير موجود.');
  }

  // ---------------- ACTIVITIES ----------------
  if (method === 'GET' && path === '/api/activities') {
    const list: Activity[] = store.activities.map(({ id, titleAr, type, startsAt, points, minLevel }) => ({
      id,
      titleAr,
      type,
      startsAt,
      points,
      minLevel,
    }));
    return ok(list);
  }

  const checkInMatch = path.match(/^\/api\/activities\/([^/]+)\/check-in$/);
  if (method === 'POST' && checkInMatch) {
    const m = currentMember();
    if (!m) return fail(401, 'سجّل الدخول أولاً لتسجيل الحضور.');
    const act = store.activities.find((a) => a.id === checkInMatch[1]);
    if (!act) return fail(404, 'النشاط غير موجود.');
    const already = act.attendees.some((a) => a.membershipNumber === m.membershipNumber);
    if (!already) {
      act.attendees.unshift({
        membershipNumber: m.membershipNumber,
        fullNameAr: m.fullNameAr,
        tierNameAr: m.tierNameAr,
        attendedAt: new Date().toISOString(),
      });
      m.points += act.points;
      if (act.type === 'EVENT') m.eventsAttended += 1;
      else if (act.type === 'WORKSHOP') m.workshopsAttended += 1;
      else m.volunteerCount += 1;
    }
    const res: CheckInResult = {
      membershipNumber: m.membershipNumber,
      fullNameAr: m.fullNameAr,
      tierNameAr: m.tierNameAr,
      alreadyCheckedIn: already,
      pointsAwarded: already ? 0 : act.points,
      totalPoints: m.points,
      attendeeCount: act.attendees.length,
    };
    return ok(res);
  }

  // ---------------- MEMBER ----------------
  if (path.startsWith('/api/member/')) {
    const m = currentMember();
    if (!m) return fail(401, 'يجب تسجيل الدخول للوصول إلى بوابة العضو.');

    if (method === 'GET' && path === '/api/member/me') {
      return ok(buildDashboard(m));
    }

    if (method === 'GET' && path === '/api/member/profile') {
      return ok({ ...m.profile });
    }

    if (method === 'PUT' && path === '/api/member/profile') {
      const body = req.body as MemberProfile;
      m.profile = { ...body };
      return ok({ ...m.profile });
    }

    if (method === 'POST' && path === '/api/member/renew') {
      m.status = 'ACTIVE';
      m.expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
      const res: PaymentCheckout = {
        reference: `DEMO-RENEW-${Date.now()}`,
        status: 'PAID',
        checkoutUrl: null,
      };
      return ok(res);
    }

    if (method === 'POST' && path === '/api/member/upgrade') {
      const body = req.body as UpgradeRequest;
      const target = store.tiers.find((t) => t.code === body.targetTierCode);
      if (!target) return fail(404, 'الفئة المستهدفة غير موجودة.');
      m.tierCode = target.code;
      m.tierNameAr = target.nameAr;
      m.status = 'ACTIVE';
      if (body.linkedinUrl) m.linkedinUrl = body.linkedinUrl;
      const res: PaymentCheckout = {
        reference: `DEMO-UPG-${Date.now()}`,
        status: 'PAID',
        checkoutUrl: null,
      };
      return ok(res);
    }

    if (method === 'POST' && path === '/api/member/payments/bank-transfer') {
      const body = req.body as BankTransferRequest;
      const tier = store.tiers.find((t) => t.code === m.tierCode);
      const bt: BankTransferPayment = {
        id: nextId('bt'),
        memberId: m.id,
        membershipNumber: m.membershipNumber,
        fullNameAr: m.fullNameAr,
        tierNameAr: m.tierNameAr,
        purpose: 'ONBOARDING',
        amountHalalas: tier?.annualFeeHalalas ?? 25000,
        status: 'PENDING_BANK_TRANSFER',
        bankTransferReference: body.bankTransferReference,
        bankTransferNote: body.note ?? null,
        createdAt: new Date().toISOString(),
      };
      m.pendingBankTransferRef = body.bankTransferReference;
      store.bankTransfers.unshift(bt);
      return ok(bt, 201);
    }

    if (method === 'GET' && path === '/api/member/offers') {
      return ok(store.offers);
    }

    if (method === 'POST' && path === '/api/member/welcome-card') {
      return ok({ imageUrl: '' });
    }

    if (method === 'GET' && path === '/api/member/services/catalog') {
      const serviceType = req.params.get('serviceType');
      const items = store.services.filter(
        (s) => s.active && s.approvalStatus === 'APPROVED' && (!serviceType || s.serviceType === serviceType),
      );
      return ok(items);
    }

    if (method === 'GET' && path === '/api/member/services') {
      return ok(store.services.filter((s) => s.providerNameAr === m.fullNameAr || m.accountType === 'COMPANY'));
    }

    if (method === 'POST' && path === '/api/member/services') {
      const body = req.body as CreateMemberServiceRequest;
      const item: MemberServiceItem = {
        id: nextId('srv'),
        providerNameAr: m.fullNameAr,
        providerNameEn: m.fullNameEn,
        providerOrganizationName: m.organizationName ?? m.fullNameAr,
        providerTierNameAr: m.tierNameAr,
        providerLinkedinUrl: m.linkedinUrl,
        title: body.title,
        description: body.description ?? null,
        serviceType: body.serviceType,
        category: body.category ?? null,
        deliveryMode: body.deliveryMode,
        priceHalalas: body.priceHalalas ?? null,
        active: true,
        approvalStatus: 'PENDING',
        rejectionReason: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
        version: 1,
      };
      store.services.unshift(item);
      return ok(item, 201);
    }

    const mySrvMatch = path.match(/^\/api\/member\/services\/([^/]+)$/);
    if (mySrvMatch) {
      const idx = store.services.findIndex((s) => s.id === mySrvMatch[1]);
      if (idx < 0) return fail(404, 'الخدمة غير موجودة.');
      if (method === 'PUT') {
        const body = req.body as CreateMemberServiceRequest;
        store.services[idx] = {
          ...store.services[idx],
          ...body,
          description: body.description ?? null,
          category: body.category ?? null,
          priceHalalas: body.priceHalalas ?? null,
          version: (store.services[idx].version ?? 1) + 1,
        };
        return ok(store.services[idx]);
      }
      if (method === 'DELETE') {
        store.services.splice(idx, 1);
        return ok(null, 204);
      }
    }

    const toggleSrvMatch = path.match(/^\/api\/member\/services\/([^/]+)\/toggle$/);
    if (method === 'PATCH' && toggleSrvMatch) {
      const srv = store.services.find((s) => s.id === toggleSrvMatch[1]);
      if (!srv) return fail(404, 'الخدمة غير موجودة.');
      srv.active = !srv.active;
      return ok(srv);
    }

    const reqSrvMatch = path.match(/^\/api\/member\/services\/([^/]+)\/requests$/);
    if (method === 'POST' && reqSrvMatch) {
      const srv = store.services.find((s) => s.id === reqSrvMatch[1]);
      if (!srv) return fail(404, 'الخدمة غير موجودة.');
      const message = String((req.body as { message?: string } | null)?.message ?? '');
      const item: MemberServiceRequestItem = {
        id: nextId('sreq'),
        serviceId: srv.id,
        serviceTitle: srv.title,
        serviceType: srv.serviceType,
        providerNameAr: srv.providerNameAr,
        providerLinkedinUrl: srv.providerLinkedinUrl,
        requesterNameAr: m.fullNameAr,
        requesterTierNameAr: m.tierNameAr,
        requesterLinkedinUrl: m.linkedinUrl,
        message,
        status: 'PENDING',
        myRole: 'REQUESTER',
        createdAt: new Date().toISOString(),
      };
      store.serviceRequests.unshift(item);
      return ok(item, 201);
    }

    if (method === 'GET' && path === '/api/member/service-requests') {
      return ok(
        store.serviceRequests.map((r) => ({
          ...r,
          myRole: r.providerNameAr === m.fullNameAr ? 'PROVIDER' : 'REQUESTER',
        })),
      );
    }

    const reqStatusMatch = path.match(/^\/api\/member\/service-requests\/([^/]+)\/status$/);
    if (method === 'PATCH' && reqStatusMatch) {
      const item = store.serviceRequests.find((r) => r.id === reqStatusMatch[1]);
      if (!item) return fail(404, 'الطلب غير موجود.');
      item.status = (req.body as { status: ServiceRequestStatus }).status;
      return ok(item);
    }

    if (method === 'GET' && path === '/api/member/mentorships') {
      return ok(
        store.mentorships
          .filter((b) => b.menteeId === m.id || b.mentorId === m.id)
          .map((b) => ({ ...b, myRole: b.mentorId === m.id ? 'MENTOR' : 'MENTEE' })),
      );
    }

    if (method === 'POST' && path === '/api/member/mentorships') {
      const body = req.body as CreateMentorshipRequest;
      const mentor = store.members.find((x) => x.id === body.mentorId);
      if (!mentor) return fail(404, 'المرشد غير موجود.');
      const booking: MentorshipBooking = {
        id: nextId('ment'),
        menteeId: m.id,
        menteeNameAr: m.fullNameAr,
        mentorId: mentor.id,
        mentorNameAr: mentor.fullNameAr,
        mentorTierNameAr: mentor.tierNameAr,
        topic: body.topic,
        scheduledAt: body.scheduledAt,
        status: 'REQUESTED',
        myRole: 'MENTEE',
        createdAt: new Date().toISOString(),
      };
      store.mentorships.unshift(booking);
      return ok(booking, 201);
    }

    const mentStatusMatch = path.match(/^\/api\/member\/mentorships\/([^/]+)\/status$/);
    if (method === 'PATCH' && mentStatusMatch) {
      const booking = store.mentorships.find((b) => b.id === mentStatusMatch[1]);
      if (!booking) return fail(404, 'جلسة الإرشاد غير موجودة.');
      booking.status = (req.body as { status: MentorshipBooking['status'] }).status;
      return ok(booking);
    }

    if (method === 'GET' && path === '/api/member/tickets') {
      return ok(store.tickets.filter((t) => t.memberId === m.id));
    }

    if (method === 'POST' && path === '/api/member/tickets') {
      const body = req.body as { department?: Department; summaryAr?: string; message?: string; description?: string };
      const text = redactPii(body.message ?? body.description ?? body.summaryAr ?? '');
      const ticket: TicketRow = {
        id: nextId('tkt'),
        department: body.department ?? 'MEMBERSHIP',
        intent: 'INFORMATIONAL',
        priority: 'NORMAL',
        summaryAr: body.summaryAr ?? text.slice(0, 60),
        questionRedacted: text,
        membershipNumber: m.membershipNumber,
        requesterName: m.fullNameAr,
        requesterEmail: m.email,
        status: 'OPEN',
        staffNote: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        assignedTo: null,
        memberId: m.id,
      };
      store.tickets.unshift(ticket);
      store.ticketMessages[ticket.id] = [
        {
          id: nextId('tmsg'),
          ticketId: ticket.id,
          senderType: 'MEMBER',
          senderNameAr: m.fullNameAr,
          body: text,
          createdAt: new Date().toISOString(),
        },
      ];
      return ok(ticket, 201);
    }

    const memberTicketMsgs = path.match(/^\/api\/member\/tickets\/([^/]+)\/messages$/);
    if (memberTicketMsgs) {
      const tid = memberTicketMsgs[1];
      if (method === 'GET') return ok(store.ticketMessages[tid] ?? []);
      if (method === 'POST') {
        const msg: TicketMessage = {
          id: nextId('tmsg'),
          ticketId: tid,
          senderType: 'MEMBER',
          senderNameAr: m.fullNameAr,
          body: String((req.body as { body?: string } | null)?.body ?? ''),
          createdAt: new Date().toISOString(),
        };
        store.ticketMessages[tid] = [...(store.ticketMessages[tid] ?? []), msg];
        return ok(msg, 201);
      }
    }

    const memberTicketClose = path.match(/^\/api\/member\/tickets\/([^/]+)\/close$/);
    if (method === 'POST' && memberTicketClose) {
      const t = store.tickets.find((x) => x.id === memberTicketClose[1]);
      if (!t) return fail(404, 'التذكرة غير موجودة.');
      t.status = 'CLOSED';
      t.updatedAt = new Date().toISOString();
      return ok(t);
    }
  }

  // ---------------- AI ----------------
  if (method === 'POST' && path === '/api/ai/chat') {
    return ok(handleAiChat((req.body as ChatRequest) ?? { message: '' }));
  }

  if (path.startsWith('/api/ai/admin/')) {
    const m = currentMember();
    if (!m?.roles.includes('ROLE_STAFF')) return fail(403, 'هذا الإجراء متاح لموظفي الجمعية فقط.');

    if (method === 'GET' && path === '/api/ai/admin/bylaws') {
      const summaries: BylawSummary[] = store.bylaws.map(({ file, title, articles }) => ({ file, title, articles }));
      return ok(summaries);
    }

    if (method === 'POST' && path === '/api/ai/admin/bylaws/reindex') {
      return ok({ indexed: true });
    }

    const bylawMatch = path.match(/^\/api\/ai\/admin\/bylaws\/([^/]+)$/);
    if (bylawMatch) {
      const file = decodeURIComponent(bylawMatch[1]);
      const found = store.bylaws.find((b) => b.file === file);
      if (!found) return fail(404, 'الملف غير موجود.');
      if (method === 'GET') return ok({ file: found.file, title: found.title, content: found.content });
      if (method === 'PUT') {
        found.content = String((req.body as { content?: string } | null)?.content ?? found.content);
        return ok({ file: found.file, title: found.title, articles: found.articles, indexed: true, persisted: true });
      }
    }
  }

  // ---------------- ADMIN ----------------
  if (path.startsWith('/api/admin/')) {
    const m = currentMember();
    if (!m?.roles.includes('ROLE_STAFF')) return fail(403, 'هذا الإجراء متاح لموظفي الجمعية فقط.');

    if (method === 'GET' && path === '/api/admin/kpis') {
      return ok(buildKpis());
    }

    if (method === 'GET' && path === '/api/admin/applications') {
      const page = Number(req.params.get('page') ?? 0);
      const size = Number(req.params.get('size') ?? 20);
      const status = req.params.get('status') as MemberStatus | null;
      const q = (req.params.get('q') ?? '').trim().toLowerCase();
      const filtered = store.members.filter((x) => {
        if (status && x.status !== status) return false;
        if (q) {
          return (
            x.fullNameAr.toLowerCase().includes(q) ||
            x.email.toLowerCase().includes(q) ||
            x.membershipNumber.toLowerCase().includes(q)
          );
        }
        return true;
      });
      const start = page * size;
      const content = filtered.slice(start, start + size).map(toApplicationRow);
      const res: Page<ApplicationRow> = {
        content,
        page: {
          size,
          number: page,
          totalElements: filtered.length,
          totalPages: Math.max(1, Math.ceil(filtered.length / size)),
        },
      };
      return ok(res);
    }

    const appAction = path.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject|suspend|reinstate)$/);
    if (method === 'POST' && appAction) {
      const target = store.members.find((x) => x.id === appAction[1]);
      if (!target) return fail(404, 'الطلب غير موجود.');
      const action = appAction[2];
      const reason = (req.body as { reason?: string } | null)?.reason ?? null;
      if (action === 'approve' || action === 'reinstate') {
        target.status = 'ACTIVE';
        target.joinedAt ??= new Date().toISOString();
        target.expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
      } else if (action === 'reject') {
        target.status = 'REJECTED';
      } else if (action === 'suspend') {
        target.status = 'SUSPENDED';
      }
      target.statusReason = reason;
      return ok(toApplicationRow(target));
    }

    const welcomePatch = path.match(/^\/api\/admin\/applications\/([^/]+)\/welcome-post$/);
    if (method === 'PATCH' && welcomePatch) {
      const target = store.members.find((x) => x.id === welcomePatch[1]);
      if (!target) return fail(404, 'العضو غير موجود.');
      target.welcomePostStatus = (req.body as { status: MockMemberRecord['welcomePostStatus'] }).status;
      return ok(toApplicationRow(target));
    }

    const welcomePub = path.match(/^\/api\/admin\/applications\/([^/]+)\/welcome-post\/publish$/);
    if (method === 'POST' && welcomePub) {
      const target = store.members.find((x) => x.id === welcomePub[1]);
      if (!target) return fail(404, 'العضو غير موجود.');
      target.welcomePostStatus = 'PUBLISHED';
      return ok({ member: toApplicationRow(target), mocked: true, postIds: ['demo-post-1'], hasCardImage: true });
    }

    if (method === 'GET' && path === '/api/admin/payments/bank-transfers') {
      return ok(store.bankTransfers);
    }

    const btAction = path.match(/^\/api\/admin\/payments\/([^/]+)\/(confirm|reject)$/);
    if (method === 'POST' && btAction) {
      const bt = store.bankTransfers.find((b) => b.id === btAction[1]);
      if (!bt) return fail(404, 'التحويل البنكي غير موجود.');
      const member = store.members.find((x) => x.id === bt.memberId);
      if (btAction[2] === 'confirm') {
        bt.status = 'CONFIRMED';
        if (member) {
          member.status = 'ACTIVE';
          member.pendingBankTransferRef = null;
          member.expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
        }
      } else {
        bt.status = 'REJECTED';
        if (member) member.pendingBankTransferRef = null;
      }
      return ok(bt);
    }

    if (method === 'GET' && path === '/api/admin/domains') return ok(store.domains);
    if (method === 'POST' && path === '/api/admin/domains') {
      const body = req.body as CxDomainInput;
      const dom: CxDomain = { id: nextId('dom'), ...body };
      store.domains.push(dom);
      return ok(dom, 201);
    }
    const domMatch = path.match(/^\/api\/admin\/domains\/([^/]+)$/);
    if (domMatch) {
      const idx = store.domains.findIndex((d) => d.id === domMatch[1]);
      if (idx < 0) return fail(404, 'المجال غير موجود.');
      if (method === 'PUT') {
        store.domains[idx] = { ...store.domains[idx], ...(req.body as CxDomainInput) };
        return ok(store.domains[idx]);
      }
      if (method === 'DELETE') {
        store.domains.splice(idx, 1);
        return ok(null, 204);
      }
    }

    if (method === 'GET' && path === '/api/admin/staff') return ok(store.staff);

    if (method === 'GET' && path === '/api/admin/tiers') return ok(store.tiers);
    if (method === 'POST' && path === '/api/admin/tiers') {
      const body = req.body as TierCreate;
      const tier: AdminTier = {
        id: nextId('tier'),
        ...body,
        benefitsAr: null,
        status: 'DRAFT',
        visibility: 'PRIVATE',
      };
      store.tiers.push(tier);
      return ok(tier, 201);
    }
    const tierMatch = path.match(/^\/api\/admin\/tiers\/([^/]+)$/);
    if (tierMatch) {
      const idx = store.tiers.findIndex((t) => t.id === tierMatch[1]);
      if (idx < 0) return fail(404, 'الفئة غير موجودة.');
      if (method === 'GET') return ok(store.tiers[idx]);
      if (method === 'PUT') {
        store.tiers[idx] = { ...store.tiers[idx], ...(req.body as TierUpdate) };
        return ok(store.tiers[idx]);
      }
    }

    if (method === 'GET' && path === '/api/admin/activities') {
      const list: AdminActivity[] = store.activities.map((a) => ({
        id: a.id,
        titleAr: a.titleAr,
        type: a.type,
        startsAt: a.startsAt,
        points: a.points,
        minLevel: a.minLevel,
        attendeeCount: a.attendees.length,
      }));
      return ok(list);
    }
    if (method === 'POST' && path === '/api/admin/activities') {
      const body = req.body as ActivityInput;
      const act = {
        id: nextId('act'),
        ...body,
        minLevel: body.minLevel ?? 1,
        checkinToken: `DEMO-QR-${Date.now()}`,
        attendees: [],
      };
      store.activities.unshift(act);
      return ok(act, 201);
    }
    const actMatch = path.match(/^\/api\/admin\/activities\/([^/]+)$/);
    if (actMatch) {
      const idx = store.activities.findIndex((a) => a.id === actMatch[1]);
      if (idx < 0) return fail(404, 'النشاط غير موجود.');
      if (method === 'PUT') {
        store.activities[idx] = { ...store.activities[idx], ...(req.body as ActivityInput) };
        return ok(store.activities[idx]);
      }
      if (method === 'DELETE') {
        store.activities.splice(idx, 1);
        return ok(null, 204);
      }
    }
    const actAttendMatch = path.match(/^\/api\/admin\/activities\/([^/]+)\/attendance$/);
    if (actAttendMatch) {
      const act = store.activities.find((a) => a.id === actAttendMatch[1]);
      if (!act) return fail(404, 'النشاط غير موجود.');
      if (method === 'GET') return ok(act.attendees);
      if (method === 'POST') {
        const num = String((req.body as { membershipNumber?: string } | null)?.membershipNumber ?? '').trim().toUpperCase();
        const member = store.members.find((x) => x.membershipNumber.toUpperCase() === num);
        if (!member) return fail(404, 'رقم العضوية غير موجود.');
        const already = act.attendees.some((a) => a.membershipNumber === member.membershipNumber);
        if (!already) {
          act.attendees.unshift({
            membershipNumber: member.membershipNumber,
            fullNameAr: member.fullNameAr,
            tierNameAr: member.tierNameAr,
            attendedAt: new Date().toISOString(),
          });
          member.points += act.points;
        }
        const res: CheckInResult = {
          membershipNumber: member.membershipNumber,
          fullNameAr: member.fullNameAr,
          tierNameAr: member.tierNameAr,
          alreadyCheckedIn: already,
          pointsAwarded: already ? 0 : act.points,
          totalPoints: member.points,
          attendeeCount: act.attendees.length,
        };
        return ok(res);
      }
    }
    const actCodeMatch = path.match(/^\/api\/admin\/activities\/([^/]+)\/checkin-code$/);
    if (method === 'GET' && actCodeMatch) {
      const act = store.activities.find((a) => a.id === actCodeMatch[1]);
      if (!act) return fail(404, 'النشاط غير موجود.');
      const code: CheckInCode = {
        activityId: act.id,
        token: act.checkinToken,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        refreshInMillis: 300_000,
        open: true,
        opensAt: new Date(Date.now() - 3_600_000).toISOString(),
        closesAt: new Date(Date.now() + 7_200_000).toISOString(),
      };
      return ok(code);
    }

    if (method === 'GET' && path === '/api/admin/tickets') {
      const status = req.params.get('status') as TicketStatus | null;
      const department = req.params.get('department') as Department | null;
      const priority = req.params.get('priority');
      return ok(
        store.tickets.filter(
          (t) =>
            (!status || t.status === status) &&
            (!department || t.department === department) &&
            (!priority || t.priority === priority),
        ),
      );
    }
    const tktMatch = path.match(/^\/api\/admin\/tickets\/([^/]+)$/);
    if (method === 'PATCH' && tktMatch) {
      const t = store.tickets.find((x) => x.id === tktMatch[1]);
      if (!t) return fail(404, 'التذكرة غير موجودة.');
      const body = req.body as TicketUpdate;
      Object.assign(t, body, { updatedAt: new Date().toISOString() });
      return ok(t);
    }
    const tktMsgs = path.match(/^\/api\/admin\/tickets\/([^/]+)\/messages$/);
    if (tktMsgs) {
      const tid = tktMsgs[1];
      if (method === 'GET') return ok(store.ticketMessages[tid] ?? []);
      if (method === 'POST') {
        const msg: TicketMessage = {
          id: nextId('tmsg'),
          ticketId: tid,
          senderType: 'STAFF',
          senderNameAr: m.fullNameAr,
          body: String((req.body as { body?: string } | null)?.body ?? ''),
          createdAt: new Date().toISOString(),
        };
        store.ticketMessages[tid] = [...(store.ticketMessages[tid] ?? []), msg];
        return ok(msg, 201);
      }
    }

    if (method === 'GET' && path === '/api/admin/news') return ok(store.news);
    if (method === 'POST' && path === '/api/admin/news') {
      const body = req.body as NewsArticleInput;
      const article: NewsArticle = {
        id: nextId('news'),
        slug: body.slug?.trim() || `news-${Date.now()}`,
        titleAr: body.titleAr,
        summaryAr: body.summaryAr ?? null,
        bodyMd: body.bodyMd,
        category: body.category ?? 'أخبار الجمعية',
        published: body.published,
        publishedAt: body.published ? new Date().toISOString() : null,
        authorNameAr: m.fullNameAr,
        createdAt: new Date().toISOString(),
      };
      store.news.unshift(article);
      return ok(article, 201);
    }
    const newsMatch = path.match(/^\/api\/admin\/news\/([^/]+)$/);
    if (newsMatch) {
      const idx = store.news.findIndex((n) => n.id === newsMatch[1]);
      if (idx < 0) return fail(404, 'المقال غير موجود.');
      if (method === 'PUT') {
        const body = req.body as NewsArticleInput;
        store.news[idx] = {
          ...store.news[idx],
          ...body,
          summaryAr: body.summaryAr ?? null,
          category: body.category ?? store.news[idx].category,
          publishedAt: body.published ? store.news[idx].publishedAt ?? new Date().toISOString() : null,
        };
        return ok(store.news[idx]);
      }
      if (method === 'DELETE') {
        store.news.splice(idx, 1);
        return ok(null, 204);
      }
    }

    if (method === 'GET' && path === '/api/admin/services') {
      const status = req.params.get('status');
      return ok(store.services.filter((s) => !status || s.approvalStatus === status));
    }
    const srvReview = path.match(/^\/api\/admin\/services\/([^/]+)\/(approve|reject)$/);
    if (method === 'POST' && srvReview) {
      const srv = store.services.find((s) => s.id === srvReview[1]);
      if (!srv) return fail(404, 'الخدمة غير موجودة.');
      srv.approvalStatus = srvReview[2] === 'approve' ? 'APPROVED' : 'REJECTED';
      srv.rejectionReason = srvReview[2] === 'reject' ? ((req.body as { reason?: string } | null)?.reason ?? null) : null;
      srv.reviewedAt = new Date().toISOString();
      srv.version = (srv.version ?? 1) + 1;
      return ok(srv);
    }
  }

  return fail(404, `نقطة النهاية غير متوفرة في وضع العرض: ${method} ${path}`);
}

/**
 * In-browser mock API interceptor enabled ONLY in the `demo` Angular build configuration
 * (`environment.mockApi === true`). Tree-shaken out of normal production/development builds.
 */
export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  return handleApiRequest(req);
};
