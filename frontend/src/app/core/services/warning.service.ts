import { Injectable, signal } from '@angular/core';

export type WarningType = 'danger' | 'warning' | 'info';

export interface WarningConfig {
  title?: string;
  message: string;
  type?: WarningType;
  icon?: string;
  showCancel?: boolean;
  showConfirm?: boolean;
  showClose?: boolean;
  retryLabel?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  actionLabel?: string;
  showRetry?: boolean;
  rememberKey?: string;
  rememberLabel?: string;
  onConfirm?: () => void;
  onAction?: () => void;
  onDismiss?: () => void;
}

@Injectable({ providedIn: 'root' })
export class WarningService {
  readonly currentWarning = signal<WarningConfig | null>(null);

  show(config: WarningConfig): void {
    this.currentWarning.set(config);
  }

  confirm(
    message: string,
    onConfirm: () => void,
    onDismiss?: () => void,
    title?: string,
    type: WarningType = 'warning',
    confirmLabel?: string,
    cancelLabel?: string,
  ): void {
    this.show({
      title,
      message,
      type,
      showCancel: true,
      showConfirm: true,
      confirmLabel,
      cancelLabel,
      onConfirm,
      onDismiss,
    });
  }

  alert(
    message: string,
    title?: string,
    type: WarningType = 'warning',
    confirmLabel?: string,
  ): void {
    this.show({
      title,
      message,
      type,
      showCancel: false,
      showConfirm: true,
      confirmLabel,
    });
  }

  clear(): void {
    this.currentWarning.set(null);
  }
}
