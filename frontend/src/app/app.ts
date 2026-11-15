import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AiWidgetComponent } from './shared/components/ai-widget/ai-widget.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';

@Component({
  imports: [RouterOutlet, NavbarComponent, FooterComponent, AiWidgetComponent],
  selector: 'athar-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {}
