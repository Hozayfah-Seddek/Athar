import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { ToastMessage, ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'athar-toast',
  standalone: true,
  templateUrl: './toast.component.html',
  styleUrl: './toast.component.css',
})
export class ToastComponent {
  private readonly toastService = inject(ToastService);
  private readonly containerEl = viewChild<ElementRef<HTMLElement>>('container');
  private readonly focusedToastIds = new Set<number>();

  readonly toasts = this.toastService.toasts;
  readonly announcement = this.toastService.announcement;

  constructor() {
    effect(() => {
      const hasToasts = this.toasts().length > 0;
      // Forget progress bars only for toasts that have left the list (never for active ones).
      const live = new Set(this.toasts().map((t) => t.id));
      for (const id of this.progressStart.keys()) {
        if (!live.has(id)) this.progressStart.delete(id);
      }
      const el = this.containerEl()?.nativeElement;
      if (!el) return;
      this.syncPopover(el, hasToasts);
    });
  }

  protected remove(id: number): void {
    const el = this.containerEl()?.nativeElement;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const wasInsideRemoved =
      active instanceof HTMLElement &&
      active.closest<HTMLElement>('[data-toast-id]')?.dataset['toastId'] === String(id);

    this.focusedToastIds.delete(id);
    this.toastService.remove(id);

    if (wasInsideRemoved && el) {
      queueMicrotask(() => {
        const nextBtn = el.querySelector<HTMLButtonElement>('.toast-close-subtle');
        nextBtn?.focus();
      });
    }
  }

  protected triggerUndo(toast: ToastMessage): void {
    this.focusedToastIds.delete(toast.id);
    this.toastService.triggerUndo(toast);
  }

  private readonly progressStart = new Map<number, { ms: number; from: number }>();

  /**
   * The bar starts from the time actually left when the toast first renders (not always full),
   * so it reaches empty exactly when the service removes the toast. Computed once per toast.
   */
  protected progressFor(toast: ToastMessage): { ms: number; from: number } {
    let entry = this.progressStart.get(toast.id);
    if (!entry) {
      const elapsed = toast.startedAt !== null ? Date.now() - toast.startedAt : 0;
      const ms = Math.max(0, toast.remainingMs - elapsed);
      entry = { ms, from: toast.duration > 0 ? Math.min(1, ms / toast.duration) : 1 };
      this.progressStart.set(toast.id, entry);
    }
    return entry;
  }

  protected getUndoText(toast: ToastMessage): string {
    return toast.undoLabel || 'تراجع';
  }

  protected onMouseEnter(id: number): void {
    this.toastService.pause(id);
  }

  protected onMouseLeave(id: number): void {
    if (!this.focusedToastIds.has(id)) {
      this.toastService.resume(id);
    }
  }

  protected onFocusIn(id: number): void {
    this.focusedToastIds.add(id);
    this.toastService.pause(id);
  }

  protected onFocusOut(id: number, event: FocusEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (current && next && current.contains(next)) {
      return;
    }
    this.focusedToastIds.delete(id);
    this.toastService.resume(id);
  }

  private syncPopover(el: HTMLElement, open: boolean): void {
    const popoverEl = el as HTMLElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };
    if (typeof popoverEl.showPopover !== 'function' || typeof popoverEl.hidePopover !== 'function') {
      return;
    }
    try {
      const isOpen = el.matches(':popover-open');
      if (open && !isOpen) {
        popoverEl.showPopover();
      } else if (!open && isOpen) {
        popoverEl.hidePopover();
      }
    } catch {
      // Ignore in environments where the Popover API throws on detached nodes.
    }
  }
}
