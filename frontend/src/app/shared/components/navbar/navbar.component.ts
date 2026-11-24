import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'athar-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a routerLink="/tiers" class="flex items-center gap-3 font-bold text-slate-900">
          <span
            class="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-lg text-white"
            aria-hidden="true"
          >
            أ
          </span>
          <span class="flex flex-col">
            <span class="text-base leading-tight">منصة أثر</span>
            <span class="text-xs font-normal text-slate-500">جمعية تجربة العميل السعودية</span>
          </span>
        </a>

        <nav aria-label="التنقل الرئيسي">
          <ul class="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700">
            <li>
              <a
                routerLink="/tiers"
                routerLinkActive="bg-emerald-50 text-emerald-800"
                class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
              >
                فئات العضوية
              </a>
            </li>
            <li>
              <a
                routerLink="/register"
                routerLinkActive="bg-emerald-50 text-emerald-800"
                class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
              >
                الانضمام
              </a>
            </li>
            <li>
              <a
                routerLink="/directory"
                routerLinkActive="bg-emerald-50 text-emerald-800"
                class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
              >
                دليل الأعضاء
              </a>
            </li>
            <li>
              <a
                routerLink="/studio"
                routerLinkActive="bg-emerald-50 text-emerald-800"
                class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
              >
                بطاقة لينكدإن
              </a>
            </li>
            <li>
              <a
                routerLink="/member"
                routerLinkActive="bg-emerald-50 text-emerald-800"
                class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
              >
                لوحة العضو
              </a>
            </li>
            @if (auth.isStaff()) {
              <li>
                <a
                  routerLink="/admin"
                  routerLinkActive="bg-amber-50 text-amber-800"
                  class="rounded-lg px-3 py-2 transition hover:bg-slate-100"
                >
                  لوحة العمليات
                </a>
              </li>
            }
          </ul>
        </nav>

        <div class="flex items-center gap-2">
          @if (auth.isLoggedIn()) {
            <span class="hidden text-xs text-slate-500 sm:inline">{{ auth.me().username }}</span>
            <button
              type="button"
              (click)="onLogout()"
              class="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              تسجيل الخروج
            </button>
          } @else {
            <a
              routerLink="/login"
              class="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              دخول الأعضاء
            </a>
          }
        </div>
      </div>
    </header>
  `,
})
export class NavbarComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected async onLogout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/tiers');
  }
}
