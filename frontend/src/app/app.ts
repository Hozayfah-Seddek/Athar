import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { WarningService } from './core/services/warning.service';
import { AiWidgetComponent } from './shared/components/ai-widget/ai-widget.component';
import { BoardingAssistantComponent } from './shared/components/boarding-assistant/boarding-assistant.component';
import { DemoHelperComponent } from './shared/components/demo-helper/demo-helper.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { MemberShellComponent } from './features/member/shell/member-shell.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { ToastComponent } from './shared/components/toast/toast.component';
import { WarningComponent } from './shared/components/warning/warning.component';

@Component({
  imports: [
    RouterOutlet,
    MemberShellComponent,
    NavbarComponent,
    FooterComponent,
    AiWidgetComponent,
    BoardingAssistantComponent,
    DemoHelperComponent,
    ToastComponent,
    WarningComponent,
  ],
  selector: 'athar-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly warningService = inject(WarningService);

  protected handleWarningConfirm(): void {
    const onConfirm = this.warningService.currentWarning()?.onConfirm;
    this.warningService.clear();
    onConfirm?.();
  }

  protected handleWarningAction(): void {
    const onAction = this.warningService.currentWarning()?.onAction;
    this.warningService.clear();
    onAction?.();
  }

  protected handleWarningDismiss(): void {
    const onDismiss = this.warningService.currentWarning()?.onDismiss;
    this.warningService.clear();
    onDismiss?.();
  }
}
