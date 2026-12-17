import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'undo';

export interface ToastMessage {
  id: number;
  title: string;
  message?: string;
  type: ToastType;
  duration: number;
  timestamp: Date;
  onUndo?: () => void;
  undoLabel?: string;
  timeoutId?: ReturnType<typeof setTimeout>;
  remainingMs: number;
  startedAt: number | null;
}

export interface ToastOptions {
  duration?: number;
  onUndo?: () => void;
  undoLabel?: string;
}

export interface ToastAnnouncement {
  id: number;
  text: string;
  politeness: 'polite' | 'assertive';
}

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  undo: 10000,
  error: 10000,
  warning: 8000,
  info: 6000,
  success: 4000,
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<ToastMessage[]>([]);
  readonly announcement = signal<ToastAnnouncement | null>(null);
  private nextId = 0;

  show(title: string, message?: unknown, type: ToastType = 'info', options?: ToastOptions): number {
    const id = this.nextId++;
    const duration = options?.duration ?? DEFAULT_DURATIONS[type] ?? 5000;
    const cleanMsg = this.resolveMessage(message) || undefined;
    const startedAt = duration > 0 ? Date.now() : null;
    const timeoutId = duration > 0 ? setTimeout(() => this.remove(id), duration) : undefined;

    this.toasts.update((list) => [
      ...list,
      {
        id,
        title,
        message: cleanMsg,
        type,
        duration,
        timestamp: new Date(),
        onUndo: options?.onUndo,
        undoLabel: options?.undoLabel,
        timeoutId,
        remainingMs: duration,
        startedAt,
      },
    ]);

    this.announce(id, title, cleanMsg, type, Boolean(options?.onUndo));
    return id;
  }

  success(title: string, message?: unknown, duration?: number): number {
    return this.show(title, message, 'success', { duration });
  }

  error(title: string, message?: unknown, duration?: number): number {
    return this.show(title, message, 'error', { duration });
  }

  warning(title: string, message?: unknown, duration?: number): number {
    return this.show(title, message, 'warning', { duration });
  }

  info(title: string, message?: unknown, duration?: number): number {
    return this.show(title, message, 'info', { duration });
  }

  undo(
    title: string,
    message: unknown,
    onUndo: () => void,
    duration = DEFAULT_DURATIONS.undo,
    undoLabel?: string,
  ): number {
    return this.show(title, message, 'undo', { onUndo, duration, undoLabel });
  }

  triggerUndo(toast: ToastMessage): void {
    if (toast.onUndo) {
      try {
        toast.onUndo();
      } catch (err) {
        console.error('Error executing undo callback:', err);
      }
    }
    this.remove(toast.id);
  }

  pause(id: number): void {
    this.toasts.update((list) =>
      list.map((toast) => {
        if (toast.id !== id || toast.startedAt === null || !toast.timeoutId) {
          return toast;
        }
        clearTimeout(toast.timeoutId);
        const elapsed = Date.now() - toast.startedAt;
        return {
          ...toast,
          timeoutId: undefined,
          startedAt: null,
          remainingMs: Math.max(0, toast.remainingMs - elapsed),
        };
      }),
    );
  }

  resume(id: number): void {
    this.toasts.update((list) =>
      list.map((toast) => {
        if (toast.id !== id || toast.startedAt !== null || toast.remainingMs <= 0) {
          return toast;
        }
        const timeoutId = setTimeout(() => this.remove(id), toast.remainingMs);
        return {
          ...toast,
          timeoutId,
          startedAt: Date.now(),
        };
      }),
    );
  }

  remove(id: number): void {
    this.toasts.update((list) => {
      const match = list.find((toast) => toast.id === id);
      if (match?.timeoutId) {
        clearTimeout(match.timeoutId);
      }
      return list.filter((toast) => toast.id !== id);
    });
  }

  clear(): void {
    for (const toast of this.toasts()) {
      if (toast.timeoutId) {
        clearTimeout(toast.timeoutId);
      }
    }
    this.toasts.set([]);
  }

  private resolveMessage(message: unknown): string {
    if (message == null) return '';
    if (typeof message === 'string') return message.replace(/^Error:\s*/i, '').trim();

    if (typeof message === 'object') {
      const record = message as Record<string, unknown>;
      const nested = record['error'];
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
      if (nested && typeof nested === 'object') {
        const body = nested as Record<string, unknown>;
        const candidate = body['detail'] ?? body['message'] ?? body['title'] ?? body['error'];
        if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
      }
      if (typeof record['message'] === 'string' && record['message'].trim()) {
        return record['message'].replace(/^Error:\s*/i, '').trim();
      }
    }

    return String(message).replace(/^Error:\s*/i, '').trim();
  }

  private announce(
    id: number,
    title: string,
    message: string | undefined,
    type: ToastType,
    hasAction: boolean,
  ): void {
    const base = message && message !== title ? `${title}: ${message}` : title;
    const text = hasAction ? `${base}. تتوفر إجراءات` : base;
    const politeness = type === 'error' ? 'assertive' : 'polite';

    if (typeof document !== 'undefined') {
      const doc = document as Document & {
        ariaNotify?: (announcement: string, options?: { priority?: 'high' | 'normal' }) => void;
      };
      if (typeof doc.ariaNotify === 'function') {
        try {
          doc.ariaNotify(text, { priority: type === 'error' ? 'high' : 'normal' });
          return;
        } catch {
          // Fall through to live region fallback.
        }
      }
    }

    this.announcement.set({ id, text, politeness });
  }
}
