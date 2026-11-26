import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DemoHelperService } from '../../../core/services/demo-helper.service';
import { DemoHelperComponent } from './demo-helper.component';

describe('DemoHelperComponent question tests', () => {
  let fixture: ComponentFixture<DemoHelperComponent>;
  let writeText: ReturnType<typeof vi.fn>;
  let originalClipboard: PropertyDescriptor | undefined;
  let demo: {
    enabled: ReturnType<typeof signal<boolean>>;
    busy: ReturnType<typeof signal<boolean>>;
    checkEnabled: ReturnType<typeof vi.fn>;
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
      enabled: signal(true),
      busy: signal(false),
      checkEnabled: vi.fn().mockResolvedValue(undefined),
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

    fixture = TestBed.createComponent(DemoHelperComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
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

  function buttonContaining(text: string): HTMLButtonElement {
    const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find((candidate) =>
        candidate.textContent?.includes(text) || candidate.getAttribute('aria-label')?.includes(text),
      );
    if (!button) throw new Error(`Could not find button containing "${text}"`);
    return button as HTMLButtonElement;
  }
});
