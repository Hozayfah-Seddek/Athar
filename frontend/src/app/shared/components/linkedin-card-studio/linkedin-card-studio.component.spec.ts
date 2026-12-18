import { ComponentFixture, TestBed } from '@angular/core/testing';
import jsQR from 'jsqr';
import { vi } from 'vitest';
import { LinkedinCardStudioComponent } from './linkedin-card-studio.component';
import { encodeQr, penalty, QrMatrix } from './qr-matrix';

function decodeQrMatrix(qr: QrMatrix): string | null {
  const border = 4;
  const scale = 4;
  const width = (qr.size + border * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) {
    const r = Math.floor(y / scale) - border;
    for (let x = 0; x < width; x++) {
      const c = Math.floor(x / scale) - border;
      const dark = r >= 0 && c >= 0 && r < qr.size && c < qr.size && qr.modules[r][c];
      const v = dark ? 0 : 255;
      const idx = (y * width + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  return jsQR(data, width, width)?.data ?? null;
}

describe('encodeQr', () => {
  it('encodes version 1 payload with valid finder patterns and dark module', () => {
    const payload = 'ATH-00001001';
    const qr = encodeQr(payload);
    expect(qr.size).toBe(21);
    expect(qr.modules[13][8]).toBe(true);
    expect(decodeQrMatrix(qr)).toBe(payload);
    for (const [r0, c0] of [
      [0, 0],
      [0, 14],
      [14, 0],
    ]) {
      expect(qr.modules[r0][c0]).toBe(true);
      expect(qr.modules[r0 + 1][c0 + 1]).toBe(false);
      expect(qr.modules[r0 + 3][c0 + 3]).toBe(true);
      expect(qr.modules[r0 + 6][c0 + 6]).toBe(true);
    }
    for (let i = 0; i <= 7; i++) {
      expect(qr.modules[7][i]).toBe(false);
      expect(qr.modules[i][7]).toBe(false);
    }
  });

  it('encodes versions 2 through 5 payloads with expected sizes and dark modules', () => {
    const cases: [string, number][] = [
      ['ATH-00001001-AMBASSADOR', 25],
      ['ATH-00001001-SAUDI-CX-ASSOCIATION-VERIFIED', 29],
      ['ATH-00001001-SAUDI-CUSTOMER-EXPERIENCE-ASSOCIATION-2026', 33],
      ['ATH-00001001-SAUDI-CUSTOMER-EXPERIENCE-ASSOCIATION-LINKEDIN-MEMBERSHIP-2026', 37],
    ];
    for (const [payload, expectedSize] of cases) {
      const qr = encodeQr(payload);
      expect(qr.size).toBe(expectedSize);
      expect(qr.modules[expectedSize - 8][8]).toBe(true);
      expect(decodeQrMatrix(qr)).toBe(payload);
    }
  });

  it('penalizes finder-like 11-module patterns and dark-module ratio imbalance', () => {
    const n = 11;
    const balanced = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => ((r + c) % 2 === 0 ? 1 : 0)),
    );
    expect(penalty(balanced)).toBe(0);

    const withFinderRow = balanced.map((row) => row.slice());
    withFinderRow[0] = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    expect(penalty(withFinderRow)).toBeGreaterThanOrEqual(40);

    const allLight = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    expect(penalty(allLight)).toBe(598);
  });

  it('penalizes scaled s:s:3s:s:s finder-like patterns once per valid core across rows and columns', () => {
    const checkerboard = (n: number): number[][] =>
      Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (_, c): number => ((r + c) % 2 === 0 ? 1 : 0)),
      );
    const applyRow = (base: number[][], line: number[]): number[][] => {
      const m = base.map((row) => row.slice());
      m[0] = line.slice();
      return m;
    };
    const applyCol = (base: number[][], line: number[]): number[][] => {
      const m = base.map((row) => row.slice());
      for (let r = 0; r < line.length; r++) m[r][0] = line[r];
      return m;
    };

    const repeat = (v: number, count: number): number[] => new Array<number>(count).fill(v);
    const core = (s: number): number[] => [
      ...repeat(1, s),
      ...repeat(0, s),
      ...repeat(1, 3 * s),
      ...repeat(0, s),
      ...repeat(1, s),
    ];

    const v1 = checkerboard(21);
    const row2xTrailing = [...core(2), 0, 0, 0, 0, 1, 0, 1];
    const row2xBrokenTrailing = [...core(2), 0, 0, 0, 1, 1, 0, 1];
    const row2xLeading = [1, 0, 1, 0, 0, 0, 0, ...core(2)];
    const row2xBrokenLeading = [1, 0, 1, 1, 0, 0, 0, ...core(2)];
    expect(penalty(applyRow(v1, row2xTrailing)) - penalty(applyRow(v1, row2xBrokenTrailing))).toBe(40);
    expect(penalty(applyCol(v1, row2xTrailing)) - penalty(applyCol(v1, row2xBrokenTrailing))).toBe(40);
    expect(penalty(applyRow(v1, row2xLeading)) - penalty(applyRow(v1, row2xBrokenLeading))).toBe(40);
    expect(penalty(applyCol(v1, row2xLeading)) - penalty(applyCol(v1, row2xBrokenLeading))).toBe(40);

    const v15 = checkerboard(15);
    const oneSided1x = [0, 0, 0, 0, ...core(1), 0, 1, 0, 1];
    const twoSided1x = [0, 0, 0, 0, ...core(1), 0, 0, 0, 0];
    expect(penalty(applyRow(v15, oneSided1x))).toBeGreaterThanOrEqual(40);
    expect(penalty(applyRow(v15, twoSided1x))).toBe(penalty(applyRow(v15, oneSided1x)));
    expect(penalty(applyCol(v15, twoSided1x))).toBe(penalty(applyCol(v15, oneSided1x)));

    const m22 = checkerboard(22);
    const oneSided2x = [0, 0, 0, 0, ...core(2), 0, 1, 0, 1];
    const twoSided2x = [0, 0, 0, 0, ...core(2), 0, 0, 0, 0];
    expect(penalty(applyRow(m22, oneSided2x))).toBeGreaterThanOrEqual(40);
    expect(penalty(applyRow(m22, twoSided2x))).toBe(penalty(applyRow(m22, oneSided2x)));
    expect(penalty(applyCol(m22, twoSided2x))).toBe(penalty(applyCol(m22, oneSided2x)));

    const extendedLeadDark = [1, ...core(2), 0, 0, 0, 0, 1, 0, 1];
    const extendedTrailDark = [1, 0, 1, 0, 0, 0, 0, ...core(2), 1];
    expect(penalty(applyRow(m22, extendedLeadDark))).toBeLessThan(40);
    expect(penalty(applyCol(m22, extendedLeadDark))).toBeLessThan(40);
    expect(penalty(applyRow(m22, extendedTrailDark))).toBeLessThan(40);
    expect(penalty(applyCol(m22, extendedTrailDark))).toBeLessThan(40);

    const v2 = checkerboard(25);
    const row3x = [...core(3), 0, 0, 0, 0];
    const row3xBroken = [...core(3), 0, 0, 0, 1];
    expect(penalty(applyRow(v2, row3x)) - penalty(applyRow(v2, row3xBroken))).toBe(40);
    expect(penalty(applyCol(v2, row3x)) - penalty(applyCol(v2, row3xBroken))).toBe(40);

    const v4 = checkerboard(33);
    const row4x = [...core(4), 0, 0, 0, 0, 1];
    const row4xBroken = [...core(4), 0, 0, 0, 1, 1];
    expect(penalty(applyRow(v4, row4x)) - penalty(applyRow(v4, row4xBroken))).toBe(40);
    expect(penalty(applyCol(v4, row4x)) - penalty(applyCol(v4, row4xBroken))).toBe(40);
  });
});

describe('LinkedinCardStudioComponent', () => {
  let fixture: ComponentFixture<LinkedinCardStudioComponent>;
  let host: HTMLElement;
  let origCanShare: PropertyDescriptor | undefined;
  let origShare: PropertyDescriptor | undefined;
  let origCreateObjectURL: PropertyDescriptor | undefined;
  let origRevokeObjectURL: PropertyDescriptor | undefined;

  beforeEach(async () => {
    origCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
    origShare = Object.getOwnPropertyDescriptor(navigator, 'share');
    origCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    origRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

    await TestBed.configureTestingModule({
      imports: [LinkedinCardStudioComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LinkedinCardStudioComponent);
    await fixture.whenStable();
    host = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    if (origCanShare) {
      Object.defineProperty(navigator, 'canShare', origCanShare);
    } else {
      Reflect.deleteProperty(navigator, 'canShare');
    }
    if (origShare) {
      Object.defineProperty(navigator, 'share', origShare);
    } else {
      Reflect.deleteProperty(navigator, 'share');
    }
    if (origCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', origCreateObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (origRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', origRevokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders 1080x1080 official CXA welcome SVG overlay with honorific, name, and tier welcome headline', () => {
    const svg = host.querySelector('svg[role="img"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 1080 1080');
    expect(svg?.getAttribute('direction')).toBe('ltr');
    expect(svg?.textContent).toContain('نرحب بعضو الجمعية في');
    expect(svg?.textContent).toContain('عضوية السفير');
    expect(svg?.textContent).toContain('الاستاذ / عيد الأغا');
    expect(host.textContent).toContain('ATH-00001001');
  });

  it('exposes honorific selector, editable name spelling input, and photo upload input', () => {
    const honorificSelect = host.querySelector('select[name="honorific"]') as HTMLSelectElement;
    expect(honorificSelect).toBeTruthy();
    expect(honorificSelect.value).toBe('الاستاذ');

    const inputs = Array.from(host.querySelectorAll('form input'));
    expect(inputs.map((el) => el.getAttribute('name'))).toEqual(['fullNameAr', 'noPhoto', 'photo']);
  });

  it('hides photo uploader and avatar placeholder when no-photo checkbox is checked', async () => {
    const fixture = TestBed.createComponent(LinkedinCardStudioComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('svg circle')).not.toBeNull();
    expect(host.querySelector('#card-photo')).not.toBeNull();

    const checkbox = host.querySelector('#card-no-photo') as HTMLInputElement;
    checkbox.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('#card-photo')).toBeNull();
    expect(host.querySelector('svg ellipse')).toBeNull();
  });

  it('accepts MemberDashboard-compatible inputs including custom tierCode and female default honorific', async () => {
    fixture.componentRef.setInput('membershipNumber', 'ATH-00009999');
    fixture.componentRef.setInput('tierCode', 'CUSTOM');
    fixture.componentRef.setInput('tierNameAr', 'فئة مخصصة');
    fixture.componentRef.setInput('fullNameAr', 'سارة محمد العتيبي');
    fixture.componentRef.setInput('fullNameEn', null);
    await fixture.whenStable();

    const svg = host.querySelector('svg[role="img"]');
    expect(host.textContent).toContain('ATH-00009999');
    expect(svg?.textContent).toContain('فئة مخصصة');
    expect(svg?.textContent).toContain('الاستاذة / سارة محمد العتيبي');
  });

  it('updates SVG text immediately when honorific or name spelling changes', async () => {
    const honorificSelect = host.querySelector('select[name="honorific"]') as HTMLSelectElement;
    honorificSelect.value = 'الدكتور';
    honorificSelect.dispatchEvent(new Event('change'));

    const arInput = host.querySelector('input[name="fullNameAr"]') as HTMLInputElement;
    arInput.value = 'خالد العبدالله';
    arInput.dispatchEvent(new Event('input'));

    await fixture.whenStable();
    const svgText = host.querySelector('svg[role="img"]')?.textContent ?? '';
    expect(svgText).toContain('الدكتور / خالد العبدالله');

    // Empty honorific ("بدون لقب") omits the slash
    honorificSelect.value = '';
    honorificSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const noPrefixText = host.querySelector('svg[role="img"]')?.textContent ?? '';
    expect(noPrefixText).toContain('خالد العبدالله');
    expect(noPrefixText).not.toContain('/ خالد العبدالله');
  });

  it('embeds uploaded photo inside the circular SVG clip-path and supports clearing it', async () => {
    const photoInput = host.querySelector('input[name="photo"]') as HTMLInputElement;
    expect(host.querySelector('svg image')).toBeNull();
    const comp = fixture.componentInstance as unknown as {
      loadImage: (src: string) => Promise<HTMLImageElement>;
    };
    vi.spyOn(comp, 'loadImage').mockResolvedValue(new Image());

    const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAF/wJ/AHc3WQAAAABJRU5ErkJggg=='), (char) => char.charCodeAt(0));
    const fakePhoto = new File([pngBytes], 'avatar.png', {
      type: 'image/png',
    });
    Object.defineProperty(photoInput, 'files', {
      configurable: true,
      value: [fakePhoto],
    });
    photoInput.dispatchEvent(new Event('change'));

    await vi.waitFor(() => {
      expect(host.querySelector('svg image')).toBeTruthy();
    });
    const svgImage = host.querySelector('svg image') as SVGImageElement;
    expect(svgImage.getAttribute('href')).toContain('data:image/png;base64,');
    const clipPath = svgImage.getAttribute('clip-path') ?? '';
    expect(clipPath).toMatch(/^url\(#athar-card-avatar-clip-/);
    const clipId = clipPath.match(/^url\(#(.+)\)$/)?.[1];
    expect(clipId).toBeTruthy();
    expect(host.querySelector(`clipPath#${clipId}`)).toBeTruthy();

    const clearBtn = host.querySelector('#clear-photo-btn') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    await fixture.whenStable();
    expect(host.querySelector('svg image')).toBeNull();
  });

  it('prepares share card before click, keeps busy true during share, uses captured membershipNumber, and releases busy in finally', async () => {
    const fakeFile = new File([new Uint8Array([1, 2, 3])], 'athar-membership-card.png', {
      type: 'image/png',
    });
    const comp = fixture.componentInstance as unknown as {
      cardKey: () => string;
      preparedCard: { set: (v: { key: string; file: File; membershipNumber: string } | null) => void };
      busy: () => boolean;
      sharePng: () => Promise<void>;
      rasterize: () => Promise<{ key: string; file: File; membershipNumber: string } | null>;
      download: (file: File) => void;
    };

    const shareBtn = host.querySelector('#share-card-btn') as HTMLButtonElement;
    expect(shareBtn.disabled).toBe(true);

    const rasterizeSpy = vi.spyOn(comp, 'rasterize');
    const downloadSpy = vi.spyOn(comp, 'download').mockImplementation(() => {});

    comp.preparedCard.set({
      key: comp.cardKey(),
      file: fakeFile,
      membershipNumber: 'ATH-CAPTURED-1',
    });
    await fixture.whenStable();
    expect(shareBtn.disabled).toBe(false);

    let resolveShare!: () => void;
    const sharePending = new Promise<void>((resolve) => {
      resolveShare = resolve;
    });
    const shareMock = vi.fn().mockReturnValue(sharePending);
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareMock,
    });

    const sharePromise = comp.sharePng();
    expect(rasterizeSpy).not.toHaveBeenCalled();
    expect(shareMock).toHaveBeenCalledWith({
      files: [fakeFile],
      title: 'بطاقة عضوية أثر',
      text: 'ATH-CAPTURED-1',
    });
    expect(comp.busy()).toBe(true);

    resolveShare();
    await sharePromise;
    expect(comp.busy()).toBe(false);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException('User cancelled', 'AbortError')),
    });
    await comp.sharePng();
    await fixture.whenStable();
    expect(comp.busy()).toBe(false);
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe('');

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: undefined,
    });
    await comp.sharePng();
    await fixture.whenStable();
    expect(comp.busy()).toBe(false);
    expect(downloadSpy).toHaveBeenCalledWith(fakeFile);
    expect(host.querySelector('[role="status"]')?.textContent).toContain('المشاركة غير متاحة');
  });

  it('rasterizes fallback gradient + SVG overlay at 1080x1080 and triggers PNG download on exportPng', async () => {
    const gradientMock = { addColorStop: vi.fn() };
    const ctxMock = {
      createLinearGradient: vi.fn().mockReturnValue(gradientMock),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '' as string | CanvasGradient,
    };

    const createdCanvases: HTMLCanvasElement[] = [];
    let clickedAnchor: { href: string; download: string } | null = null;
    const origCreateElement = document.createElement.bind(document);

    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = origCreateElement('canvas') as HTMLCanvasElement;
        Object.defineProperty(canvas, 'getContext', {
          configurable: true,
          value: vi.fn().mockReturnValue(ctxMock),
        });
        Object.defineProperty(canvas, 'toBlob', {
          configurable: true,
          value: vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))),
        });
        createdCanvases.push(canvas);
        return canvas;
      }
      if (tagName === 'a') {
        const anchor = origCreateElement('a') as HTMLAnchorElement;
        vi.spyOn(anchor, 'click').mockImplementation(() => {
          clickedAnchor = { href: anchor.href, download: anchor.download };
        });
        return anchor;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    class StubImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 1080;
      naturalHeight = 1080;
      set src(value: string) {
        queueMicrotask(() => {
          if (value.startsWith('blob:')) this.onload?.();
          else this.onerror?.();
        });
      }
    }
    vi.stubGlobal('Image', StubImage);

    let urlSeq = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => `blob:mock-${++urlSeq}`),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const comp = fixture.componentInstance as unknown as { exportPng: () => Promise<void> };
    await comp.exportPng();
    await fixture.whenStable();

    expect(createdCanvases).toHaveLength(1);
    const [canvas] = createdCanvases;
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1080);
    expect(ctxMock.createLinearGradient).toHaveBeenCalledWith(0, 0, 1080, 1080);
    expect(ctxMock.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1080);
    expect(ctxMock.drawImage).toHaveBeenCalledWith(expect.any(StubImage), 0, 0, 1080, 1080);
    expect(clickedAnchor).toEqual({
      href: 'blob:mock-2',
      download: 'athar-membership-card.png',
    });
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'تم تنزيل البطاقة (athar-membership-card.png).',
    );
  });

  it('falls back to AMBASSADOR theme for inherited Object prototype tierCode keys', async () => {
    for (const key of ['constructor', 'toString']) {
      fixture.componentRef.setInput('tierCode', key);
      await fixture.whenStable();
      const svg = host.querySelector('svg[role="img"]');
      expect(svg?.textContent).toContain('عضوية السفير');
      expect(svg?.querySelector('circle[fill="none"]')?.getAttribute('stroke')).toBe('#5250a3');
    }
  });

  it('bounds loadBackground wait so stalled requests fall back to gradient and release busy', async () => {
    vi.useFakeTimers();
    const gradientMock = { addColorStop: vi.fn() };
    const ctxMock = {
      createLinearGradient: vi.fn().mockReturnValue(gradientMock),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '' as string | CanvasGradient,
    };
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = origCreateElement('canvas') as HTMLCanvasElement;
        Object.defineProperty(canvas, 'getContext', {
          configurable: true,
          value: vi.fn().mockReturnValue(ctxMock),
        });
        Object.defineProperty(canvas, 'toBlob', {
          configurable: true,
          value: vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))),
        });
        return canvas;
      }
      if (tagName === 'a') {
        const anchor = origCreateElement('a') as HTMLAnchorElement;
        vi.spyOn(anchor, 'click').mockImplementation(() => {});
        return anchor;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    class StalledBgImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 1080;
      naturalHeight = 1080;
      set src(value: string) {
        if (value.startsWith('blob:')) {
          queueMicrotask(() => this.onload?.());
        }
      }
    }
    vi.stubGlobal('Image', StalledBgImage);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-stalled'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const comp = fixture.componentInstance as unknown as {
      busy: () => boolean;
      exportPng: () => Promise<void>;
    };
    const exportPromise = comp.exportPng();
    expect(comp.busy()).toBe(true);

    await vi.advanceTimersByTimeAsync(5000);
    await exportPromise;
    fixture.detectChanges();

    expect(ctxMock.createLinearGradient).toHaveBeenCalledWith(0, 0, 1080, 1080);
    expect(comp.busy()).toBe(false);
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'تم تنزيل البطاقة (athar-membership-card.png).',
    );
  });

  it('schedules card preparation once component becomes idle after card changes while busy', async () => {
    vi.useFakeTimers();
    const fakeFile = new File([new Uint8Array([1, 2, 3])], 'athar-membership-card.png', {
      type: 'image/png',
    });
    const comp = fixture.componentInstance as unknown as {
      cardKey: () => string;
      busy: { set: (v: boolean) => void };
      rasterize: () => Promise<{ key: string; file: File; membershipNumber: string } | null>;
    };
    const rasterizeSpy = vi
      .spyOn(comp, 'rasterize')
      .mockImplementation(async () => ({
        key: comp.cardKey(),
        file: fakeFile,
        membershipNumber: 'ATH-00001001',
      }));
    const shareBtn = host.querySelector('#share-card-btn') as HTMLButtonElement;

    comp.busy.set(true);
    fixture.detectChanges();

    const arInput = host.querySelector('input[name="fullNameAr"]') as HTMLInputElement;
    arInput.value = 'اسم محدث';
    arInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    await vi.advanceTimersByTimeAsync(200);
    expect(rasterizeSpy).not.toHaveBeenCalled();
    expect(shareBtn.disabled).toBe(true);

    comp.busy.set(false);
    fixture.detectChanges();

    await vi.advanceTimersByTimeAsync(80);
    fixture.detectChanges();

    expect(rasterizeSpy).toHaveBeenCalledTimes(1);
    expect(shareBtn.disabled).toBe(false);
  });

  it('fits or wraps Arabic names cleanly, preserves 44px when fitting, and blocks export when too long', async () => {
    const getNameArEl = () =>
      Array.from(host.querySelectorAll('svg text')).find(
        (t) => t.getAttribute('font-weight') === '800',
      ) as SVGTextElement;
    const comp = fixture.componentInstance as unknown as {
      exportPng: () => Promise<void>;
      download: (file: File) => void;
    };
    const downloadSpy = vi.spyOn(comp, 'download').mockImplementation(() => {});

    expect(getNameArEl().getAttribute('font-size')).toBe('44');
    expect(getNameArEl().querySelectorAll('tspan').length).toBe(0);
    expect(host.querySelector('#card-name-ar-error')).toBeNull();

    fixture.componentRef.setInput('fullNameAr', 'عبدالرحمن بن محمد بن عبدالعزيز القحطاني');
    await fixture.whenStable();
    const scaledSize = Number(getNameArEl().getAttribute('font-size'));
    expect(scaledSize).toBeLessThan(44);
    expect(scaledSize).toBeGreaterThanOrEqual(26);
    expect(getNameArEl().querySelectorAll('tspan').length).toBe(0);

    fixture.componentRef.setInput(
      'fullNameAr',
      'عبدالرحمن بن محمد بن عبدالعزيز آل سعود القحطاني التميمي النجدي',
    );
    await fixture.whenStable();
    expect(getNameArEl().querySelectorAll('tspan').length).toBe(2);

    fixture.componentRef.setInput('fullNameAr', 'محمد '.repeat(45));
    await fixture.whenStable();
    expect(host.querySelector('#card-name-ar-error')?.textContent).toContain('أطول من المساحة المتاحة');
    expect((host.querySelector('#share-card-btn') as HTMLButtonElement).disabled).toBe(true);

    await comp.exportPng();
    await fixture.whenStable();
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent).toContain('أطول من المساحة المتاحة');
  });

  it('syncs edited SVG DOM before serializing on immediate native form submit', async () => {
    const serializedSvgs: string[] = [];
    const OrigBlob = globalThis.Blob;
    vi.stubGlobal(
      'Blob',
      class CapturingBlob extends OrigBlob {
        constructor(parts: BlobPart[] = [], options?: BlobPropertyBag) {
          super(parts, options);
          if (options?.type?.includes('image/svg+xml')) {
            serializedSvgs.push(String(parts[0] ?? ''));
          }
        }
      },
    );

    const gradientMock = { addColorStop: vi.fn() };
    const ctxMock = {
      createLinearGradient: vi.fn().mockReturnValue(gradientMock),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '' as string | CanvasGradient,
    };
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = origCreateElement('canvas') as HTMLCanvasElement;
        Object.defineProperty(canvas, 'getContext', {
          configurable: true,
          value: vi.fn().mockReturnValue(ctxMock),
        });
        Object.defineProperty(canvas, 'toBlob', {
          configurable: true,
          value: vi.fn((cb: BlobCallback) => cb(new OrigBlob(['png'], { type: 'image/png' }))),
        });
        return canvas;
      }
      if (tagName === 'a') {
        const anchor = origCreateElement('a') as HTMLAnchorElement;
        vi.spyOn(anchor, 'click').mockImplementation(() => {});
        return anchor;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    class StubImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        queueMicrotask(() => {
          if (value.startsWith('blob:')) this.onload?.();
          else this.onerror?.();
        });
      }
    }
    vi.stubGlobal('Image', StubImage);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:sync-test'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const arInput = host.querySelector('input[name="fullNameAr"]') as HTMLInputElement;
    arInput.value = 'اسم فوري قبل التحديث';
    arInput.dispatchEvent(new Event('input'));

    const form = host.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    await vi.waitFor(() => {
      expect(serializedSvgs.length).toBeGreaterThan(0);
    });
    expect(serializedSvgs[0]).toContain('اسم فوري قبل التحديث');
  });

  it('retries failed preparation up to bounded limit and cancels retries on card edits', async () => {
    vi.useFakeTimers();
    const fakeFile = new File([new Uint8Array([1])], 'athar-membership-card.png', { type: 'image/png' });
    const comp = fixture.componentInstance as unknown as {
      cardKey: () => string;
      rasterize: () => Promise<{ key: string; file: File; membershipNumber: string } | null>;
    };
    const rasterizeSpy = vi
      .spyOn(comp, 'rasterize')
      .mockResolvedValueOnce(null)
      .mockImplementationOnce(async () => ({
        key: comp.cardKey(),
        file: fakeFile,
        membershipNumber: 'ATH-00001001',
      }));
    const shareBtn = host.querySelector('#share-card-btn') as HTMLButtonElement;

    fixture.componentRef.setInput('fullNameAr', 'محاولة إعادة');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80);
    expect(rasterizeSpy).toHaveBeenCalledTimes(1);
    expect(shareBtn.disabled).toBe(true);

    await vi.advanceTimersByTimeAsync(250);
    fixture.detectChanges();
    expect(rasterizeSpy).toHaveBeenCalledTimes(2);
    expect(shareBtn.disabled).toBe(false);

    rasterizeSpy.mockReset();
    rasterizeSpy.mockResolvedValue(null);
    fixture.componentRef.setInput('fullNameAr', 'فشل مستمر');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80 + 250 + 250 + 500);
    expect(rasterizeSpy).toHaveBeenCalledTimes(3);
    expect(shareBtn.disabled).toBe(true);

    rasterizeSpy.mockClear();
    fixture.componentRef.setInput('fullNameAr', 'قبل التعديل');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80);
    expect(rasterizeSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('fullNameAr', 'بعد التعديل');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(79);
    expect(rasterizeSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(rasterizeSpy).toHaveBeenCalledTimes(2);
  });

  it('cancels obsolete background preparation before composing canvas when card changes during wait', async () => {
    vi.useFakeTimers();
    const bgResolvers: (() => void)[] = [];
    const bgWaiters: ((resolve: () => void) => void)[] = [];
    const waitForNextBg = (): Promise<() => void> => {
      const existing = bgResolvers.shift();
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve) => bgWaiters.push(resolve));
    };
    const origCreateElement = document.createElement.bind(document);
    let canvasCreations = 0;
    const ctxMock = {
      createLinearGradient: vi.fn().mockReturnValue({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '' as string | CanvasGradient,
    };
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        canvasCreations++;
        const canvas = origCreateElement('canvas') as HTMLCanvasElement;
        Object.defineProperty(canvas, 'getContext', {
          configurable: true,
          value: vi.fn().mockReturnValue(ctxMock),
        });
        Object.defineProperty(canvas, 'toBlob', {
          configurable: true,
          value: vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))),
        });
        return canvas;
      }
      if (tagName === 'a') {
        const anchor = origCreateElement('a') as HTMLAnchorElement;
        vi.spyOn(anchor, 'click').mockImplementation(() => {});
        return anchor;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    class ControlledBgImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 1080;
      naturalHeight = 1080;
      set src(value: string) {
        if (value.startsWith('blob:')) {
          queueMicrotask(() => this.onload?.());
        } else {
          const resolveRequest = () => this.onerror?.();
          const waiter = bgWaiters.shift();
          if (waiter) waiter(resolveRequest);
          else bgResolvers.push(resolveRequest);
        }
      }
    }
    vi.stubGlobal('Image', ControlledBgImage);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cancel-test'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const prepBgPromise = waitForNextBg();
    fixture.componentRef.setInput('fullNameAr', 'أثناء التحميل');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80);
    const resolvePrepBg = await prepBgPromise;
    expect(canvasCreations).toBe(0);

    fixture.componentRef.setInput('fullNameAr', 'تعديل سريع');
    fixture.detectChanges();
    resolvePrepBg();
    await Promise.resolve();
    await Promise.resolve();
    expect(canvasCreations).toBe(0);

    const comp = fixture.componentInstance as unknown as { exportPng: () => Promise<void> };
    const exportBgPromise = waitForNextBg();
    const exportPromise = comp.exportPng();
    const resolveExportBg = await exportBgPromise;
    resolveExportBg();
    await exportPromise;
    expect(canvasCreations).toBe(1);
  });

  it('shares background state between preview and PNG and regenerates prepared PNG when preview image loads', async () => {
    vi.useFakeTimers();
    const ctxMock = {
      createLinearGradient: vi.fn().mockReturnValue({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '' as string | CanvasGradient,
    };
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        const canvas = origCreateElement('canvas') as HTMLCanvasElement;
        Object.defineProperty(canvas, 'getContext', {
          configurable: true,
          value: vi.fn().mockReturnValue(ctxMock),
        });
        Object.defineProperty(canvas, 'toBlob', {
          configurable: true,
          value: vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))),
        });
        return canvas;
      }
      if (tagName === 'a') {
        const anchor = origCreateElement('a') as HTMLAnchorElement;
        vi.spyOn(anchor, 'click').mockImplementation(() => {});
        return anchor;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    class FailingBgImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        queueMicrotask(() => {
          if (value.startsWith('blob:')) this.onload?.();
          else this.onerror?.();
        });
      }
    }
    vi.stubGlobal('Image', FailingBgImage);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:bg-sync'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const comp = fixture.componentInstance as unknown as {
      shareReady: () => boolean;
      loadBackground: () => Promise<HTMLImageElement | null>;
    };
    const loadBgSpy = vi.spyOn(comp, 'loadBackground');

    fixture.componentRef.setInput('fullNameAr', 'اختبار الخلفية');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80);
    fixture.detectChanges();
    expect(comp.shareReady()).toBe(true);
    expect(ctxMock.createLinearGradient).toHaveBeenCalledTimes(1);

    const previewImg = host.querySelector('img') as HTMLImageElement;
    Object.defineProperty(previewImg, 'naturalWidth', { configurable: true, value: 1080 });
    Object.defineProperty(previewImg, 'naturalHeight', { configurable: true, value: 1080 });
    previewImg.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(comp.shareReady()).toBe(false);

    loadBgSpy.mockClear();
    await vi.advanceTimersByTimeAsync(80);
    fixture.detectChanges();
    expect(loadBgSpy).not.toHaveBeenCalled();
    expect(comp.shareReady()).toBe(true);
    expect(ctxMock.drawImage).toHaveBeenCalledWith(previewImg, 0, 0, 1080, 1080, 0, 0, 1080, 1080);

    ctxMock.createLinearGradient.mockClear();
    loadBgSpy.mockClear();
    previewImg.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(80);
    fixture.detectChanges();
    expect(loadBgSpy).not.toHaveBeenCalled();
    expect(ctxMock.createLinearGradient).toHaveBeenCalledTimes(1);
    expect(comp.shareReady()).toBe(true);
  });
});
