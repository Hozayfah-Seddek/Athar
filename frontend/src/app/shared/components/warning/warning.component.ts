import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { WarningService, WarningType } from '../../../core/services/warning.service';
import { enableDialogLightDismiss } from '../../utils/dialog-light-dismiss';

@Component({
  selector: 'athar-warning',
  standalone: true,
  templateUrl: './warning.component.html',
  styleUrl: './warning.component.css',
})
export class WarningComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly title = input<string>('');
  readonly message = input.required<string>();
  readonly type = input<WarningType>('warning');
  readonly icon = input<string | undefined>();
  readonly retryLabel = input<string>('إعادة المحاولة');
  readonly confirmLabel = input<string>('تأكيد');
  readonly cancelLabel = input<string>('إلغاء');
  readonly actionLabel = input<string | undefined>();
  readonly showRetry = input<boolean>(false);
  readonly showConfirm = input<boolean>(true);
  readonly showCancel = input<boolean>(true);
  readonly showClose = input<boolean>(true);
  readonly rememberKey = input<string | undefined>();
  readonly rememberLabel = input<string>('لا تظهر هذه الرسالة مجدداً');

  readonly retry = output<void>();
  readonly dismiss = output<void>();
  readonly confirm = output<void>();
  readonly action = output<void>();

  readonly instanceId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replaceAll('-', '').substring(0, 8)
      : 'w' + Date.now().toString(36);

  readonly remember = signal(false);
  readonly isVisible = signal(true);

  private readonly dialogEl = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly authService = inject(AuthService);
  private readonly warningService = inject(WarningService);
  private cleanupLightDismiss: (() => void) | null = null;
  private settled = false;

  ngOnInit(): void {
    const key = this.rememberKey();
    if (!key || typeof localStorage === 'undefined') return;
    try {
      const userId = this.authService.me().username ?? 'anon';
      const stored = localStorage.getItem(`athar.warning.dismissed:${userId}:${key}`);
      if (stored === 'true') {
        this.isVisible.set(false);
        this.settled = true;
        if (this.warningService.currentWarning()?.rememberKey === key) {
          this.warningService.clear();
        }
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
  }

  ngAfterViewInit(): void {
    if (!this.isVisible()) return;
    const dialog = this.dialogEl()?.nativeElement;
    if (!dialog) return;

    if (this.showClose()) {
      this.cleanupLightDismiss = enableDialogLightDismiss(dialog);
    }

    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
  }

  ngOnDestroy(): void {
    this.cleanupLightDismiss?.();
    this.cleanupLightDismiss = null;
  }

  protected toggleRemember(): void {
    this.remember.update((v) => !v);
  }

  protected onCancelEvent(event: Event): void {
    if (!this.showClose()) {
      event.preventDefault();
      return;
    }
    this.onDismiss();
  }

  protected onDialogClose(): void {
    if (this.settled) return;
    if (this.showClose()) {
      this.settled = true;
      this.isVisible.set(false);
      this.saveRemember();
      this.dismiss.emit();
    }
  }

  protected onDismiss(): void {
    if (!this.showClose() || this.settled) return;
    this.settled = true;
    this.saveRemember();
    this.closeDialog();
    this.isVisible.set(false);
    this.dismiss.emit();
  }

  protected onConfirm(): void {
    if (this.settled) return;
    this.settled = true;
    this.saveRemember();
    this.closeDialog();
    this.isVisible.set(false);
    this.confirm.emit();
  }

  protected onAction(): void {
    if (this.settled) return;
    this.settled = true;
    this.saveRemember();
    this.closeDialog();
    this.isVisible.set(false);
    this.action.emit();
  }

  protected onRetry(): void {
    this.retry.emit();
    globalThis.location?.reload();
  }

  protected resolvedTitle(): string {
    if (this.title()) return this.title();
    if (this.type() === 'danger') return 'تنبيه هام';
    if (this.type() === 'info') return 'معلومة';
    return 'تحذير';
  }

  private closeDialog(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
      dialog.returnValue = '';
    }
  }

  private saveRemember(): void {
    const key = this.rememberKey();
    if (!key || !this.remember() || typeof localStorage === 'undefined') return;
    const userId = this.authService.me().username ?? 'anon';
    try {
      localStorage.setItem(`athar.warning.dismissed:${userId}:${key}`, 'true');
    } catch (err) {
      console.error('Failed to save remember state', err);
    }
  }
}
