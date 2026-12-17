import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.service';
import { WarningService } from './warning.service';

describe('ToastService & WarningService', () => {
  let toast: ToastService;
  let warning: WarningService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    toast = TestBed.inject(ToastService);
    warning = TestBed.inject(WarningService);
  });

  afterEach(() => {
    toast.clear();
    warning.clear();
    vi.useRealTimers();
  });

  it('adds, pauses, resumes, and auto-removes toasts', () => {
    const id = toast.success('تم الحفظ', 'تم حفظ البيانات.', 1000);
    expect(toast.toasts()).toHaveLength(1);

    vi.advanceTimersByTime(600);
    toast.pause(id);
    vi.advanceTimersByTime(2000);
    expect(toast.toasts()).toHaveLength(1);

    toast.resume(id);
    vi.advanceTimersByTime(399);
    expect(toast.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(2);
    expect(toast.toasts()).toHaveLength(0);
  });

  it('extracts REST ProblemDetail messages and triggers undo callbacks once', () => {
    const undoFn = vi.fn();
    toast.error('خطأ', { error: { detail: 'انتهت الجلسة' } });
    toast.undo('تم الحذف', 'تم حذف العنصر', undoFn);

    expect(toast.toasts()[0].message).toBe('انتهت الجلسة');
    toast.triggerUndo(toast.toasts()[1]);
    expect(undoFn).toHaveBeenCalledTimes(1);
    expect(toast.toasts()).toHaveLength(1);
  });

  it('sets and clears warning confirm/alert configs', () => {
    const onConfirm = vi.fn();
    warning.confirm('حذف العنصر؟', onConfirm, undefined, 'تأكيد الحذف', 'danger');
    expect(warning.currentWarning()?.type).toBe('danger');
    expect(warning.currentWarning()?.showCancel).toBe(true);

    warning.currentWarning()?.onConfirm?.();
    warning.clear();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(warning.currentWarning()).toBeNull();

    warning.alert('تنبيه');
    expect(warning.currentWarning()?.showCancel).toBe(false);
  });
});
