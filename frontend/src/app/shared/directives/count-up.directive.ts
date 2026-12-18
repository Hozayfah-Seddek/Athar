import { Directive, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';

const FORMAT = new Intl.NumberFormat('ar-SA-u-nu-latn');

/**
 * Animates a number from its previous value (0 on first render) to the bound value.
 * Writes Latin digits with thousands separators, the same as the admin `num()` helper.
 * Under prefers-reduced-motion the final value is written straight away.
 */
@Directive({
  selector: '[atharCountUp]',
  standalone: true,
})
export class CountUpDirective implements OnDestroy {
  readonly atharCountUp = input<number | null | undefined>(0);
  readonly countUpDuration = input(700);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private current = 0;
  private frame = 0;

  constructor() {
    effect(() => {
      const target = Number(this.atharCountUp() ?? 0);
      this.animateTo(Number.isFinite(target) ? target : 0);
    });
  }

  ngOnDestroy(): void {
    this.cancelFrame();
  }

  private cancelFrame(): void {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.frame);
  }

  private animateTo(target: number): void {
    this.cancelFrame();
    // No matchMedia (SSR / test DOM) or reduced motion: show the final value at once.
    const reduce =
      typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame !== 'function' || target === this.current) {
      this.write(target);
      return;
    }
    const from = this.current;
    const duration = this.countUpDuration();
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.write(Math.round(from + (target - from) * eased));
      if (t < 1) this.frame = requestAnimationFrame(step);
      else this.write(target);
    };
    this.frame = requestAnimationFrame(step);
  }

  private write(value: number): void {
    this.current = value;
    this.el.nativeElement.textContent = FORMAT.format(value);
  }
}
