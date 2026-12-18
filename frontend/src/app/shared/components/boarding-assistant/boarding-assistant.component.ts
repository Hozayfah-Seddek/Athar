import { Component, effect, ElementRef, HostListener, inject, OnDestroy, signal, untracked, viewChild } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { BoardingAssistantService } from '../../../core/services/boarding-assistant.service';

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Point {
  top: number;
  left: number;
}

const SPOTLIGHT_PAD = 6;
const CARD_GAP = 14;
const CARD_WIDTH_EST = 376;
const CARD_HEIGHT_EST = 260;
const EDGE_MARGIN = 16;

@Component({
  selector: 'athar-boarding-assistant',
  standalone: true,
  templateUrl: './boarding-assistant.component.html',
})
export class BoardingAssistantComponent implements OnDestroy {
  protected readonly boarding = inject(BoardingAssistantService);
  protected readonly auth = inject(AuthService);

  private readonly hubCard = viewChild<ElementRef<HTMLElement>>('hubCard');
  private readonly tourCard = viewChild<ElementRef<HTMLElement>>('tourCard');

  protected readonly spotlight = signal<Rect | null>(null);
  protected readonly cardPosition = signal<Point | null>(null);

  private locateTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const open = this.boarding.isOpen();
      const view = this.boarding.view();
      const step = this.boarding.activeStep();

      untracked(() => {
        this.clearTimers();
        if (!open) {
          this.spotlight.set(null);
          this.cardPosition.set(null);
          return;
        }
        if (view === 'hub') {
          this.spotlight.set(null);
          this.cardPosition.set(null);
          queueMicrotask(() => this.hubCard()?.nativeElement.focus());
          return;
        }
        this.locateTarget(step?.selector, true);
        queueMicrotask(() => this.tourCard()?.nativeElement.focus());
      });
    });
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }

  protected formatStepCount(count: number): string {
    if (count === 1) return 'خطوة واحدة';
    if (count === 2) return 'خطوتان';
    return `${count} خطوات`;
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.boarding.isOpen()) {
      this.boarding.close();
    }
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  protected onViewportChange(): void {
    if (this.boarding.isOpen() && this.boarding.view() === 'tour') {
      this.updatePosition(this.boarding.activeStep()?.selector, false);
    }
  }

  private locateTarget(selector: string | undefined, shouldScroll: boolean): void {
    this.locateTimer = setTimeout(() => {
      const found = this.updatePosition(selector, shouldScroll);
      if (!found && selector) {
        // Retry once to allow lazy-loaded routed components to mount.
        this.retryTimer = setTimeout(() => this.updatePosition(selector, shouldScroll), 240);
      }
    }, 60);
  }

  private updatePosition(selector: string | undefined, shouldScroll: boolean): boolean {
    if (!selector || typeof document === 'undefined' || typeof window === 'undefined') {
      this.spotlight.set(null);
      this.cardPosition.set(null);
      return false;
    }

    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      this.spotlight.set(null);
      this.cardPosition.set(null);
      return false;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      this.spotlight.set(null);
      this.cardPosition.set(null);
      return false;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const coversMost = rect.width > vw * 0.72 && rect.height > vh * 0.65;
    if (coversMost) {
      this.spotlight.set(null);
      this.cardPosition.set(null);
      return true;
    }

    if (shouldScroll && (rect.top < 90 || rect.bottom > vh - 40)) {
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
    }

    const spot: Rect = {
      top: Math.max(4, rect.top - SPOTLIGHT_PAD),
      left: Math.max(4, rect.left - SPOTLIGHT_PAD),
      width: Math.min(vw - 8, rect.width + SPOTLIGHT_PAD * 2),
      height: Math.min(vh - 8, rect.height + SPOTLIGHT_PAD * 2),
    };
    this.spotlight.set(spot);

    if (vw <= 640) {
      this.cardPosition.set(null);
      return true;
    }

    const cardRect = this.tourCard()?.nativeElement.getBoundingClientRect();
    const cw = cardRect?.width || CARD_WIDTH_EST;
    const ch = cardRect?.height || CARD_HEIGHT_EST;
    const minTop = 88;

    let top = spot.top + spot.height + CARD_GAP;
    let left = spot.left + spot.width / 2 - cw / 2;

    if (top + ch + EDGE_MARGIN > vh) {
      const aboveTop = spot.top - ch - CARD_GAP;
      if (aboveTop >= minTop) {
        top = aboveTop;
      } else {
        // Place beside the target if neither below nor above fits.
        top = Math.min(Math.max(spot.top, minTop), vh - ch - EDGE_MARGIN);
        const spaceLeft = spot.left - CARD_GAP - cw - EDGE_MARGIN;
        const spaceRight = vw - (spot.left + spot.width) - CARD_GAP - cw - EDGE_MARGIN;
        if (spaceLeft >= 0) {
          left = spot.left - CARD_GAP - cw;
        } else if (spaceRight >= 0) {
          left = spot.left + spot.width + CARD_GAP;
        } else {
          this.cardPosition.set(null);
          return true;
        }
      }
    }

    left = Math.min(Math.max(left, EDGE_MARGIN), vw - cw - EDGE_MARGIN);
    top = Math.min(Math.max(top, minTop), vh - ch - EDGE_MARGIN);
    this.cardPosition.set({ top, left });
    return true;
  }

  private clearTimers(): void {
    if (this.locateTimer) {
      clearTimeout(this.locateTimer);
      this.locateTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }
}
