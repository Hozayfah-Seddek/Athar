import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'athar-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="sticky top-0 z-50 h-[76px] bg-[#012f18] text-white shadow-sm backdrop-blur-xl">
      <div class="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-6 px-4 sm:px-8">
        <!-- Right (RTL start): Official CXA White Logo -->
        <a routerLink="/tiers" class="flex shrink-0 items-center gap-3">
          <img
            src="/cxa/logo-En.png"
            alt="جمعية تجربة العميل السعودية — Saudi CX Association"
            class="h-11 w-auto object-contain"
          />
        </a>

        <!-- Center: CXA Navigation Links -->
        <nav aria-label="التنقل الرئيسي" class="hidden md:flex">
          <ul class="flex items-center gap-8 text-[0.95rem] font-medium text-white/80">
            <li>
              <a
                routerLink="/tiers"
                routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                ariaCurrentWhenActive="page"
                class="whitespace-nowrap transition hover:text-white"
              >
                العضويات
              </a>
            </li>
            <li>
              <a
                routerLink="/register"
                routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                ariaCurrentWhenActive="page"
                class="whitespace-nowrap transition hover:text-white"
              >
                الانضمام
              </a>
            </li>
            <li>
              <a
                routerLink="/directory"
                routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                ariaCurrentWhenActive="page"
                class="whitespace-nowrap transition hover:text-white"
              >
                دليل الأعضاء
              </a>
            </li>
            <li>
              <a
                routerLink="/studio"
                routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                ariaCurrentWhenActive="page"
                class="whitespace-nowrap transition hover:text-white"
              >
                بطاقة العضوية
              </a>
            </li>
            <li>
              <a
                routerLink="/member"
                routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                ariaCurrentWhenActive="page"
                class="whitespace-nowrap transition hover:text-white"
              >
                لوحة العضو
              </a>
            </li>
            @if (auth.isStaff()) {
              <li>
                <a
                  routerLink="/admin"
                  routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                  ariaCurrentWhenActive="page"
                  class="whitespace-nowrap text-emerald-200 transition hover:text-white"
                >
                  لوحة العمليات
                </a>
              </li>
            }
          </ul>
        </nav>

        <!-- Left (RTL end): Exact CXA White Login Button -->
        <div class="flex items-center gap-3">
          @if (auth.isLoggedIn()) {
            <span class="hidden text-xs text-white/75 lg:inline" dir="ltr">{{ auth.me().username }}</span>
            <button
              type="button"
              (click)="onLogout()"
              class="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20"
            >
              تسجيل الخروج
            </button>
          } @else {
            <a
              routerLink="/login"
              class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#414651] shadow-sm transition hover:bg-white/95"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>تسجيل الدخول</span>
            </a>
          }

          <button
            type="button"
            popovertarget="athar-mobile-nav"
            popovertargetaction="toggle"
            aria-controls="athar-mobile-nav"
            aria-label="قائمة التنقل"
            class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white md:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <nav
        id="athar-mobile-nav"
        popover="auto"
        aria-label="تنقل الجوال"
        class="m-0 ms-auto mt-[4.5rem] w-[min(82dvw,20rem)] rounded-2xl border border-white/15 bg-[#012f18] p-3 text-sm font-medium text-white shadow-2xl md:hidden"
      >
        <ul class="flex flex-col gap-1">
          <li><a routerLink="/tiers" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5">العضويات</a></li>
          <li><a routerLink="/register" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5">الانضمام</a></li>
          <li><a routerLink="/directory" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5">دليل الأعضاء</a></li>
          <li><a routerLink="/studio" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5">بطاقة العضوية</a></li>
          <li><a routerLink="/member" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5">لوحة العضو</a></li>
          @if (auth.isStaff()) {
            <li><a routerLink="/admin" routerLinkActive="bg-white/15 font-bold underline" ariaCurrentWhenActive="page" class="block rounded-lg px-3 py-2.5 text-emerald-200">لوحة العمليات</a></li>
          }
        </ul>
      </nav>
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
