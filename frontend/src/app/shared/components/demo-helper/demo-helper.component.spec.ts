import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DemoHelperService } from '../../../core/services/demo-helper.service';
import { DemoHelperComponent } from './demo-helper.component';

describe('DemoHelperComponent question tests', () => {
  let fixture: ComponentFixture<DemoHelperComponent>;
  let router: Router;
  let writeText: ReturnType<typeof vi.fn>;
  let originalClipboard: PropertyDescriptor | undefined;
  let demo: {
    busy: ReturnType<typeof signal<boolean>>;
    activeAssistant: ReturnType<typeof signal<'ai' | 'demo' | null>>;
    aiOpen: ReturnType<typeof signal<boolean>>;
    impersonate: ReturnType<typeof vi.fn>;
    requestAiPrompt: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    demo = {
      busy: signal(false),
      activeAssistant: signal<'ai' | 'demo' | null>(null),
      aiOpen: signal(false),
      impersonate: vi.fn().mockResolvedValue({
        authenticated: true,
        username: 'member@athar.cx.sa',
        roles: ['ROLE_MEMBER'],
      }),
      requestAiPrompt: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [DemoHelperComponent],
      providers: [
        provideRouter([]),
        { provide: DemoHelperService, useValue: demo },
        {
          provide: AuthService,
          useValue: { me: signal({ authenticated: false, username: null, roles: [] }) },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', { configurable: true, get: () => '/directory/me' });
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture = TestBed.createComponent(DemoHelperComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    // The helper now starts folded into its button; open it for the panel tests.
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label^="فتح مساعد الاختبار"]')!.click();
    fixture.detectChanges();
  });

  it('starts minimised and opens from its button', () => {
    expect(demo.activeAssistant()).toBe('demo');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('اختبار الأسئلة');
  });

  afterEach(() => {
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('keeps question groups collapsed until opened', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).not.toContain('أسئلة من اللوائح والسياسات');

    buttonContaining('اختبار الأسئلة').click();
    fixture.detectChanges();

    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    expect(root.textContent).toContain('أسئلة من اللوائح والسياسات');
    expect(root.textContent).not.toContain('فئات العضوية ورسومها');

    buttonContaining('إغلاق نافذة اختبار الأسئلة').click();
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('copies a question and closes the popup without sending it to the assistant', async () => {
    buttonContaining('اختبار الأسئلة').click();
    fixture.detectChanges();
    buttonContaining('أسئلة من اللوائح والسياسات').click();
    fixture.detectChanges();
    buttonContaining('نسخ السؤال: فئات العضوية ورسومها').click();
    await fixture.whenStable();

    expect(writeText).toHaveBeenCalledWith('ما فئات العضوية وما رسومها السنوية؟');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).toBeNull();
    expect(demo.impersonate).not.toHaveBeenCalled();
    expect(demo.requestAiPrompt).not.toHaveBeenCalled();
  });

  it('keeps the popup open and explains when clipboard access fails', async () => {
    writeText.mockRejectedValueOnce(new Error('Clipboard permission denied'));
    buttonContaining('اختبار الأسئلة').click();
    fixture.detectChanges();
    buttonContaining('حواجز الصلاحيات').click();
    fixture.detectChanges();
    buttonContaining('نسخ السؤال: محاولة موظف من زائر').click();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('تعذر نسخ السؤال تلقائياً');
  });

  it('does not render the redundant users/persona selector', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#demo-persona-select')).toBeNull();
  });

  it('anchors top-right below navbar and prevents dragging above top bar for panel and pill', () => {
    const root = fixture.nativeElement as HTMLElement;
    const aside = root.querySelector('aside') as HTMLElement;
    expect(aside.className).toContain('right-4');
    expect(aside.className).toContain('sm:right-5');
    expect(aside.className).toContain('z-40');
    expect(aside.className).toContain('top-[calc(var(--cxa-nav-h,76px)+0.75rem)]');

    const navbar = document.createElement('athar-navbar');
    const navHeader = document.createElement('header');
    navHeader.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 76);
    navbar.appendChild(navHeader);
    document.body.appendChild(navbar);

    const origWidth = window.innerWidth;
    const origHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    const parseOffset = () => {
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(aside.style.transform);
      return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 0, y: 0 };
    };
    aside.getBoundingClientRect = () => {
      const { x, y } = parseOffset();
      return new DOMRect(1280 - 20 - 376 + x, 88 + y, 376, 400);
    };

    try {
      const dragHandle = aside.querySelector('.cursor-move') as HTMLElement;
      dragHandle.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 1000, clientY: 100, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: -200 }));
      window.dispatchEvent(new MouseEvent('pointerup'));
      fixture.detectChanges();
      expect(aside.style.transform).toBe('none');

      dragHandle.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 1000, clientY: 100, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: 200 }));
      window.dispatchEvent(new MouseEvent('pointerup'));
      fixture.detectChanges();
      expect(parseOffset().y).toBe(100);

      buttonContaining('تصغير').click();
      fixture.detectChanges();
      const pill = buttonContaining('مساعد الاختبار');
      pill.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 1000, clientY: 200, bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: -300 }));
      window.dispatchEvent(new MouseEvent('pointerup'));
      fixture.detectChanges();
      expect(parseOffset().y).toBe(0);
    } finally {
      navbar.remove();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: origWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: origHeight });
    }
  });

  it('exposes 3 main scenarios and 1 grace-period case scenario and reloads /member on switch', async () => {
    const root = fixture.nativeElement as HTMLElement;
    const select = root.querySelector('#demo-scenario-select') as HTMLSelectElement;
    const groups = Array.from(select.querySelectorAll('optgroup'));
    expect(groups.map((g) => Array.from(g.querySelectorAll('option')).map((o) => o.value))).toEqual([
      ['GUEST', 'ACTIVE_MEMBER', 'STAFF'],
      ['GRACE_PERIOD'],
    ]);

    Object.defineProperty(router, 'url', { configurable: true, get: () => '/member' });
    select.value = 'GRACE_PERIOD';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(demo.impersonate).toHaveBeenCalledWith('GRACE_PERIOD');
    expect(router.navigateByUrl).toHaveBeenNthCalledWith(1, '/studio', { skipLocationChange: true });
    expect(router.navigateByUrl).toHaveBeenNthCalledWith(2, '/member');
  });

  it('exposes only question tests (no standalone AI bot prompt tester) and two registration presets', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#demo-ai-prompt')).toBeNull();
    expect(buttonContaining('اختبار الأسئلة')).toBeTruthy();

    const presetSelect = root.querySelector('#demo-reg-preset') as HTMLSelectElement;
    expect(Array.from(presetSelect.querySelectorAll('option')).map((o) => o.value)).toEqual([
      'INDIVIDUAL_AMBASSADOR',
      'COMPANY_STARTUP_ORG',
    ]);
  });

  function buttonContaining(text: string): HTMLButtonElement {
    const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find((candidate) =>
        candidate.textContent?.includes(text) || candidate.getAttribute('aria-label')?.includes(text),
      );
    if (!button) throw new Error(`Could not find button containing "${text}"`);
    return button as HTMLButtonElement;
  }
});
