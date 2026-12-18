import { computed, effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';

export interface BoardingStep {
  title: string;
  body: string;
  route?: string;
  selector?: string;
  tip?: string;
}

export interface BoardingScenario {
  id: string;
  title: string;
  description: string;
  route: string;
  icon: string;
  steps: BoardingStep[];
}

interface UserBoardingState {
  seen: boolean;
  completed: string[];
}

type BoardingStore = Record<string, UserBoardingState>;

const STORAGE_KEY = 'athar.boarding.v1';
const GUEST_PATHS = new Set(['', '/', '/tiers', '/login', '/register']);

const MEMBER_SCENARIOS: BoardingScenario[] = [
  {
    id: 'member-dashboard',
    title: 'لوحة العضو والعضوية',
    description: 'تعرّف على حالة عضويتك، بطاقتك الرقمية، ونقاط المشاركة.',
    route: '/member',
    icon: 'M3 12h4l3-8 4 16 3-8h4',
    steps: [
      {
        title: 'مرحباً بك في بوابة الأعضاء',
        body: 'من هنا تتابع حالة عضويتك الحالية، تاريخ الانتهاء، ونقاط الفعاليات والتطوع في نظرة واحدة.',
        selector: '.cxa-member-workspace',
      },
      {
        title: 'القائمة الجانبية للأقسام',
        body: 'استخدم القائمة للتنقل السريع بين خدمات المنشآت، الإرشاد المهني، دليل الأعضاء، وتذاكر الدعم.',
        selector: 'athar-member-shell nav',
      },
      {
        title: 'بطاقة لينكدإن الرقمية',
        body: 'يمكنك فتح استوديو بطاقة لينكدإن لتصميم بطاقة عضويتك الرسمية ومشاركتها مع شبكتك المهنية.',
        route: '/studio',
        selector: 'main#main-content',
        tip: 'تتحدث بيانات البطاقة تلقائياً وفق فئة عضويتك الحالية.',
      },
    ],
  },
  {
    id: 'member-services',
    title: 'خدمات المنشآت والطلبات',
    description: 'استعرض خدمات الأعضاء والجهات وتابع حالة طلباتك.',
    route: '/services',
    icon: 'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    steps: [
      {
        title: 'سوق خدمات المنشآت',
        body: 'تصفّح الخدمات المتاحة من منشآت الأعضاء مع إمكانية البحث والتصفية حسب المجال.',
        selector: 'main#main-content',
      },
      {
        title: 'متابعة طلباتك وخدماتك',
        body: 'انتقل إلى صفحة الطلبات لمتابعة ما أرسلته أو لإدارة خدمات منشأتك إذا كان حسابك جهة.',
        route: '/member/services',
        selector: 'athar-member-shell nav a[href="/member/services"]',
      },
    ],
  },
  {
    id: 'member-mentorship',
    title: 'الإرشاد المهني',
    description: 'اكتشف المرشدين واحجز جلساتك التطويرية.',
    route: '/mentorship',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    steps: [
      {
        title: 'شبكة الإرشاد المهني',
        body: 'استعرض المرشدين المعتمدين في تجربة العميل واختر الجلسة المناسبة لمسارك المهني.',
        selector: 'athar-member-shell nav a[href="/mentorship"]',
      },
      {
        title: 'إدارة طلبات الجلسات',
        body: 'تابع حالة طلبات الإرشاد المقبولة أو قيد المراجعة ومواعيدها من نفس الصفحة.',
        selector: '.cxa-member-workspace',
      },
    ],
  },
  {
    id: 'member-directory',
    title: 'دليل الأعضاء وملفك',
    description: 'ابحث عن الزملاء وحدّث ظهورك في الدليل المهني.',
    route: '/directory',
    icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
    steps: [
      {
        title: 'التواصل عبر دليل الأعضاء',
        body: 'ابحث عن المختصين والخبراء بحسب التخصص أو الجهة لتوسيع شبكتك داخل الجمعية.',
        selector: 'athar-member-shell nav a[href="/directory"]',
      },
      {
        title: 'تحديث ملفك الشخصي',
        body: 'أضف نبذتك وخبراتك ومجالاتك وتحكّم ببيانات الظهور من محرر ملفك في الدليل.',
        route: '/directory/me',
        selector: '.cxa-member-workspace',
      },
    ],
  },
  {
    id: 'member-checkin',
    title: 'تسجيل الحضور والأخبار',
    description: 'أثبت حضورك للفعاليات واطّلع على مستجدات الجمعية.',
    route: '/checkin',
    icon: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M9 14l2 2 4-4',
    steps: [
      {
        title: 'تسجيل حضور الفعاليات',
        body: 'عند حضور فعالية، امسح رمز QR أو أدخل رابط التحقق هنا لتُسجّل مشاركتك وتُحتسب نقاطك.',
        selector: 'athar-member-shell nav a[href="/checkin"]',
      },
      {
        title: 'الأخبار والإعلانات',
        body: 'تابع أحدث أخبار الجمعية، الفعاليات القادمة، والإعلانات الرسمية أولاً بأول.',
        route: '/news',
        selector: 'athar-member-shell nav a[href="/news"]',
      },
    ],
  },
  {
    id: 'member-tickets',
    title: 'تذاكري والمساعد الذكي',
    description: 'اطرح استفساراتك وتابع ردود فريق الدعم.',
    route: '/member/tickets',
    icon: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6M10 6v12',
    steps: [
      {
        title: 'سجل تذاكر الدعم',
        body: 'اعرض تذاكرك المفتوحة والسابقة وواصل المحادثة مع فريق الجمعية مباشرة.',
        selector: 'athar-member-shell nav a[href="/member/tickets"]',
      },
      {
        title: 'مساعد أثر الذكي',
        body: 'للأسئلة السريعة حول اللوائح أو العضوية أو الخدمات، افتح المساعد الذكي من الزاوية السفلية.',
        selector: 'athar-ai-widget',
        tip: 'إذا لم تتوفر إجابة مباشرة، يساعدك في رفع تذكرة دعم تلقائياً.',
      },
    ],
  },
];

const PENDING_MEMBER_SCENARIOS: BoardingScenario[] = [
  {
    id: 'pending-status',
    title: 'حالة الطلب وتفعيل العضوية',
    description: 'تابع حالة عضويتك والخطوات المطلوبة للتفعيل.',
    route: '/member',
    icon: 'M3 12h4l3-8 4 16 3-8h4',
    steps: [
      {
        title: 'متابعة حالة عضويتك',
        body: 'تعرض لوحة العضو حالتك الحالية (قيد السداد أو المراجعة أو التجديد) والإجراء المطلوب لإكمال التفعيل.',
        selector: 'main#main-content',
      },
      {
        title: 'المساعدة الفورية',
        body: 'إذا احتجت توضيحاً حول الرسوم أو خطوات التفعيل، افتح مساعد أثر الذكي من الزاوية السفلية.',
        selector: 'athar-ai-widget',
      },
    ],
  },
  {
    id: 'pending-news',
    title: 'الأخبار والإعلانات',
    description: 'اطّلع على مستجدات الجمعية حتى اكتمال تفعيل حسابك.',
    route: '/news',
    icon: 'M4 5h16v14H4V5M8 9h8M8 13h8M8 17h5',
    steps: [
      {
        title: 'تصفّح آخر الأخبار',
        body: 'يمكنك متابعة أخبار الجمعية وإعلاناتها العامة في أي وقت من صفحة الأخبار.',
        selector: 'main#main-content',
      },
    ],
  },
];

const STAFF_SCENARIOS: BoardingScenario[] = [
  {
    id: 'staff-overview',
    title: 'نظرة عامة على العمليات',
    description: 'تعرّف على مؤشرات الأداء التنفيذية وبنية لوحة الإدارة.',
    route: '/admin',
    icon: 'M3 12h4l3-8 4 16 3-8h4',
    steps: [
      {
        title: 'مركز عمليات أثر التنفيذي',
        body: 'تجمع هذه اللوحة مؤشرات العضويات النشطة، الطلبات المعلقة، والتحويلات التي تحتاج مراجعة سريعة.',
        selector: 'athar-admin-shell .ui-enter',
      },
      {
        title: 'الأقسام التشغيلية',
        body: 'تنقّل بين العضويات، الفئات، الفعاليات، التذاكر، الأخبار، واللوائح من القائمة الجانبية.',
        selector: 'athar-admin-shell nav',
      },
    ],
  },
  {
    id: 'staff-applications',
    title: 'سجل العضويات والطلبات',
    description: 'تصفية الطلبات ومراجعة الانضمام وتحديث الحالات.',
    route: '/admin/applications',
    icon: 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    steps: [
      {
        title: 'إدارة طلبات العضوية',
        body: 'ابحث وصفّ السجل حسب الحالة أو الفئة للوصول السريع للطلبات الجديدة أو المنتهية.',
        selector: 'athar-admin-shell nav a[href="/admin/applications"]',
      },
      {
        title: 'اتخاذ القرار وتحديث الحالة',
        body: 'افتح تفاصيل أي عضو لمراجعة بياناته وتوثيق الاعتماد أو الرفض أو التجديد.',
        selector: 'athar-admin-shell .ui-enter',
      },
    ],
  },
  {
    id: 'staff-tiers',
    title: 'الفئات والتخصصات',
    description: 'ضبط فئات العضوية والرسوم وتصنيفات الدليل.',
    route: '/admin/tiers',
    icon: 'M4 7l8-4 8 4-8 4-8-4M4 12l8 4 8-4M4 17l8 4 8-4',
    steps: [
      {
        title: 'تحرير فئات العضوية',
        body: 'أضف أو عدّل فئات الأفراد والمنشآت، الرسوم السنوية، والمزايا المرتبطة بكل فئة.',
        selector: 'athar-admin-shell nav a[href="/admin/tiers"]',
      },
      {
        title: 'تخصصات الأعضاء',
        body: 'أدر قائمة المجالات والتخصصات التي تظهر للأعضاء في الدليل وملفاتهم الشخصية.',
        route: '/admin/domains',
        selector: 'athar-admin-shell nav a[href="/admin/domains"]',
      },
    ],
  },
  {
    id: 'staff-activities',
    title: 'الفعاليات والحضور',
    description: 'إنشاء الفعاليات وإصدار رموز QR لإثبات الحضور.',
    route: '/admin/activities',
    icon: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M9 14l2 2 4-4',
    steps: [
      {
        title: 'إدارة الفعاليات والتطوع',
        body: 'أنشئ فعاليات جديدة وحدد نقاط المشاركة والتواريخ من هذه الصفحة.',
        selector: 'athar-admin-shell nav a[href="/admin/activities"]',
      },
      {
        title: 'توليد رمز QR للحضور',
        body: 'افتح أي فعالية لعرض رمز QR المباشر الذي يمسحه الأعضاء لتسجيل حضورهم فوراً.',
        selector: 'athar-admin-shell .ui-enter',
        tip: 'تُضاف نقاط الحضور لحساب العضو تلقائياً فور المسح.',
      },
    ],
  },
  {
    id: 'staff-tickets',
    title: 'تذاكر الدعم واللوائح',
    description: 'فرز تذاكر الأعضاء والرد عليها وتحديث فهرس اللوائح.',
    route: '/admin/tickets',
    icon: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6M10 6v12',
    steps: [
      {
        title: 'معالجة تذاكر الدعم',
        body: 'راجع التذاكر المصعّدة من المساعد الذكي أو المرسلة من الأعضاء، وأرسل الردود أو أغلقها بعد الحل.',
        selector: 'athar-admin-shell nav a[href="/admin/tickets"]',
      },
      {
        title: 'فهرس اللوائح والسياسات',
        body: 'حدّث وثائق اللوائح المعتمدة التي يعتمد عليها المساعد الذكي في الإجابة عن استفسارات المستخدمين.',
        route: '/admin/bylaws',
        selector: 'athar-admin-shell nav a[href="/admin/bylaws"]',
      },
    ],
  },
  {
    id: 'staff-content',
    title: 'الأخبار وخدمات المنشآت',
    description: 'نشر الأخبار ومراجعة خدمات المنشآت المقدّمة.',
    route: '/admin/news',
    icon: 'M4 5h16v14H4V5M8 9h8M8 13h8M8 17h5',
    steps: [
      {
        title: 'الأخبار والإعلانات',
        body: 'أنشئ المقالات والإعلانات الرسمية وانشرها لتظهر للزوار والأعضاء في صفحة الأخبار.',
        selector: 'athar-admin-shell nav a[href="/admin/news"]',
      },
      {
        title: 'مراجعة خدمات المنشآت',
        body: 'دقّق طلبات إدراج الخدمات من المنشآت العضوة واعتمد ما يطابق المعايير للنشر في السوق.',
        route: '/admin/services',
        selector: 'athar-admin-shell nav a[href="/admin/services"]',
      },
    ],
  },
];

@Injectable({ providedIn: 'root' })
export class BoardingAssistantService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly navSub: Subscription;
  private autoOpenTimer: ReturnType<typeof setTimeout> | null = null;
  private celebrateTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAutoOpenUser: string | null = null;

  readonly isOpen = signal(false);
  readonly view = signal<'hub' | 'tour'>('hub');
  readonly activeScenarioId = signal<string | null>(null);
  readonly stepIndex = signal(0);
  readonly completedIds = signal<string[]>([]);
  readonly justCompletedId = signal<string | null>(null);

  readonly userKey = computed(() => {
    const me = this.auth.me();
    return me.authenticated && me.username ? me.username.trim().toLowerCase() : null;
  });

  readonly scenarios = computed<BoardingScenario[]>(() => {
    if (!this.auth.isLoggedIn()) return [];
    if (this.auth.isStaff()) return STAFF_SCENARIOS;
    if (this.auth.memberStatus() === 'GRACE_PERIOD') return [];
    return this.auth.hasUnlockedPortal() ? MEMBER_SCENARIOS : PENDING_MEMBER_SCENARIOS;
  });

  readonly completedCount = computed(() => {
    const completed = new Set(this.completedIds());
    return this.scenarios().filter((s) => completed.has(s.id)).length;
  });

  readonly totalCount = computed(() => this.scenarios().length);

  readonly hasIncomplete = computed(
    () => this.totalCount() > 0 && this.completedCount() < this.totalCount(),
  );

  readonly allCompleted = computed(
    () => this.totalCount() > 0 && this.completedCount() === this.totalCount(),
  );

  readonly progressPercent = computed(() => {
    const total = this.totalCount();
    return total === 0 ? 0 : Math.round((this.completedCount() / total) * 100);
  });

  readonly activeScenario = computed<BoardingScenario | null>(() => {
    const id = this.activeScenarioId();
    return id ? (this.scenarios().find((s) => s.id === id) ?? null) : null;
  });

  readonly activeStep = computed<BoardingStep | null>(() => {
    const scenario = this.activeScenario();
    if (!scenario) return null;
    return scenario.steps[this.stepIndex()] ?? null;
  });

  readonly isLastStep = computed(() => {
    const scenario = this.activeScenario();
    return scenario !== null && this.stepIndex() >= scenario.steps.length - 1;
  });

  constructor() {
    effect(() => {
      const key = this.userKey();
      const status = this.auth.memberStatus();
      untracked(() => this.onUserChanged(key, status));
    });

    this.navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        if (this.pendingAutoOpenUser && this.pendingAutoOpenUser === this.userKey()) {
          this.scheduleAutoOpen(this.pendingAutoOpenUser);
        }
      });
  }

  ngOnDestroy(): void {
    this.navSub.unsubscribe();
    this.clearTimers();
  }

  isCompleted(id: string): boolean {
    return this.completedIds().includes(id);
  }

  open(): void {
    if (!this.auth.isLoggedIn() || this.scenarios().length === 0) return;
    this.markSeen();
    this.pendingAutoOpenUser = null;
    this.view.set('hub');
    this.activeScenarioId.set(null);
    this.stepIndex.set(0);
    this.isOpen.set(true);
  }

  toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  close(): void {
    this.markSeen();
    this.pendingAutoOpenUser = null;
    this.isOpen.set(false);
    this.view.set('hub');
    this.activeScenarioId.set(null);
    this.stepIndex.set(0);
  }

  async startScenario(id: string): Promise<void> {
    const scenario = this.scenarios().find((s) => s.id === id);
    if (!scenario) return;
    this.markSeen();
    this.justCompletedId.set(null);
    this.activeScenarioId.set(scenario.id);
    this.stepIndex.set(0);
    this.view.set('tour');
    this.isOpen.set(true);
    await this.navigateForStep(scenario, scenario.steps[0]);
  }

  async startNextIncomplete(): Promise<void> {
    const list = this.scenarios();
    if (list.length === 0) return;
    const completed = new Set(this.completedIds());
    const target = list.find((s) => !completed.has(s.id)) ?? list[0];
    await this.startScenario(target.id);
  }

  backToHub(): void {
    this.view.set('hub');
    this.activeScenarioId.set(null);
    this.stepIndex.set(0);
  }

  skipScenario(): void {
    this.backToHub();
  }

  async nextStep(): Promise<void> {
    const scenario = this.activeScenario();
    if (!scenario) return;
    if (this.stepIndex() >= scenario.steps.length - 1) {
      this.completeActiveScenario();
      return;
    }
    const next = this.stepIndex() + 1;
    this.stepIndex.set(next);
    await this.navigateForStep(scenario, scenario.steps[next]);
  }

  async prevStep(): Promise<void> {
    const scenario = this.activeScenario();
    if (!scenario || this.stepIndex() <= 0) return;
    const prev = this.stepIndex() - 1;
    this.stepIndex.set(prev);
    await this.navigateForStep(scenario, scenario.steps[prev]);
  }

  completeActiveScenario(): void {
    const scenario = this.activeScenario();
    if (!scenario) return;

    const alreadyDone = this.completedIds().includes(scenario.id);
    if (!alreadyDone) {
      const next = [...this.completedIds(), scenario.id];
      this.completedIds.set(next);
      this.persistUserState({ seen: true, completed: next });
    }

    this.view.set('hub');
    this.activeScenarioId.set(null);
    this.stepIndex.set(0);

    // Trigger checkmark celebration animation when returning to the hub.
    if (this.celebrateTimer) clearTimeout(this.celebrateTimer);
    this.justCompletedId.set(null);
    queueMicrotask(() => {
      this.justCompletedId.set(scenario.id);
      this.celebrateTimer = setTimeout(() => {
        this.justCompletedId.set(null);
        this.celebrateTimer = null;
      }, 1500);
    });

    if (this.allCompleted()) {
      this.toast.success('اكتملت جميع الجولات', 'أحسنت! أصبحت جاهزاً لاستخدام المنصة بثقة.');
    } else {
      this.toast.success('اكتملت الجولة', `تم إنجاز جولة «${scenario.title}».`);
    }
  }

  resetProgress(): void {
    this.completedIds.set([]);
    this.justCompletedId.set(null);
    this.persistUserState({ seen: true, completed: [] });
  }

  private async navigateForStep(scenario: BoardingScenario, step: BoardingStep): Promise<void> {
    const targetRoute = step.route ?? scenario.route;
    const currentPath = this.router.url.split(/[?#]/)[0];
    if (targetRoute && currentPath !== targetRoute) {
      try {
        await this.router.navigateByUrl(targetRoute);
      } catch {
        // Ignore navigation cancellation if user or guard redirected.
      }
    }
  }

  private onUserChanged(key: string | null, status: string | null): void {
    this.clearTimers();
    this.pendingAutoOpenUser = null;
    this.justCompletedId.set(null);

    if (!key || status === 'GRACE_PERIOD') {
      this.isOpen.set(false);
      this.view.set('hub');
      this.activeScenarioId.set(null);
      this.stepIndex.set(0);
      if (!key) this.completedIds.set([]);
      return;
    }

    const state = this.readUserState(key);
    this.completedIds.set(state.completed);

    if (!state.seen && this.scenarios().length > 0) {
      this.pendingAutoOpenUser = key;
      this.scheduleAutoOpen(key);
    }
  }

  private scheduleAutoOpen(key: string): void {
    if (this.autoOpenTimer) clearTimeout(this.autoOpenTimer);
    this.autoOpenTimer = setTimeout(() => {
      this.autoOpenTimer = null;
      if (this.pendingAutoOpenUser !== key || this.userKey() !== key) return;
      const path = this.router.url.split(/[?#]/)[0];
      if (GUEST_PATHS.has(path)) return;
      this.open();
    }, 450);
  }

  private markSeen(): void {
    const key = this.userKey();
    if (!key) return;
    const current = this.readUserState(key);
    if (!current.seen) {
      this.persistUserState({ seen: true, completed: this.completedIds() });
    }
  }

  private readStore(): BoardingStore {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as BoardingStore) : {};
    } catch {
      return {};
    }
  }

  private readUserState(key: string): UserBoardingState {
    const entry = this.readStore()[key];
    return {
      seen: Boolean(entry?.seen),
      completed: Array.isArray(entry?.completed)
        ? entry.completed.filter((item): item is string => typeof item === 'string')
        : [],
    };
  }

  private persistUserState(state: UserBoardingState): void {
    const key = this.userKey();
    if (!key || typeof window === 'undefined') return;
    try {
      const store = this.readStore();
      store[key] = state;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota or private-mode failures.
    }
  }

  private clearTimers(): void {
    if (this.autoOpenTimer) {
      clearTimeout(this.autoOpenTimer);
      this.autoOpenTimer = null;
    }
    if (this.celebrateTimer) {
      clearTimeout(this.celebrateTimer);
      this.celebrateTimer = null;
    }
  }
}
