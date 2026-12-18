import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { BoardingAssistantService } from '../../../core/services/boarding-assistant.service';
import { ToastService } from '../../../core/services/toast.service';

interface NavLink {
  path: string;
  label: string;
  exact?: boolean;
}

const GUEST_LINKS: NavLink[] = [
  { path: '/tiers', label: 'فئات العضوية', exact: true },
  { path: '/news', label: 'الأخبار' },
];

@Component({
  selector: 'athar-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  host: {
    '(window:scroll)': 'onScroll()',
  },
  template: `
    <header
      class="top-0 z-50 h-[76px] text-white backdrop-blur-xl transition-colors duration-300"
      [class]="headerClass()"
    >
      <div class="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-6 px-4 sm:px-8">
        <!-- Right (RTL start): Official CXA White Logo -->
        <a [routerLink]="homeRoute()" class="flex shrink-0 items-center gap-3">
          <img
            src="/brand/cxa-logo-white.svg"
            alt="جمعية تجربة العميل السعودية - Saudi CX Association"
            class="h-10 min-w-[120px] w-auto object-contain"
          />
        </a>

        <!-- Center: Persona-scoped Navigation Links (empty for visitors) -->
        @if (navLinks().length > 0) {
          <nav aria-label="التنقل الرئيسي" class="hidden md:flex">
            <ul class="flex items-center gap-6 text-[0.95rem] font-medium text-white/80">
              @for (item of navLinks(); track item.path) {
                <li>
                  <a
                    [routerLink]="item.path"
                    routerLinkActive="!text-white font-bold underline decoration-2 underline-offset-8"
                    [routerLinkActiveOptions]="{ exact: !!item.exact }"
                    ariaCurrentWhenActive="page"
                    class="whitespace-nowrap transition hover:text-white"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </nav>
        }

        <!-- Left (RTL end): Auth action -->
        <div class="flex items-center gap-3">
          @if (auth.isLoggedIn()) {
            <span class="hidden text-xs text-white/75 lg:inline" dir="ltr">{{ auth.me().username }}</span>
            @if (boarding.totalCount() > 0) {
              <button
                type="button"
                (click)="boarding.toggle()"
                [attr.aria-expanded]="boarding.isOpen()"
                aria-label="فتح دليل الاستخدام السريع"
                title="دليل الاستخدام السريع"
                class="relative inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20 sm:px-3"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
                </svg>
                <span class="hidden sm:inline">دليل الاستخدام</span>
                @if (boarding.hasIncomplete()) {
                  <span class="h-2 w-2 rounded-full bg-[#34d399]" aria-hidden="true"></span>
                }
              </button>
            }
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
              class="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#23224E] shadow-sm transition hover:bg-[#FAF8F5]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>تسجيل الدخول</span>
            </a>
          }

          @if (navLinks().length > 0) {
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
          }
        </div>
      </div>

      @if (navLinks().length > 0) {
        <nav
          id="athar-mobile-nav"
          popover="auto"
          aria-label="تنقل الجوال"
          class="m-0 ms-auto mt-[4.5rem] w-[min(82dvw,20rem)] rounded-2xl border border-white/15 bg-[#23224E] p-3 text-sm font-medium text-white shadow-2xl md:hidden"
        >
          <ul class="flex flex-col gap-1">
            @for (item of navLinks(); track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  routerLinkActive="bg-white/15 font-bold underline"
                  [routerLinkActiveOptions]="{ exact: !!item.exact }"
                  ariaCurrentWhenActive="page"
                  class="block rounded-lg px-3 py-2.5"
                >
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
        </nav>
      }
    </header>
  `,
})
export class NavbarComponent {
  protected readonly auth = inject(AuthService);
  protected readonly boarding = inject(BoardingAssistantService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  private readonly scrolled = signal(false);

  protected readonly isLanding = computed(() => {
    const path = this.currentUrl().split(/[?#]/)[0];
    return path === '/' || path === '/tiers' || path === '';
  });

  protected readonly headerClass = computed(() => {
    if (!this.isLanding()) {
      return 'sticky bg-[#23224E] shadow-sm';
    }
    return this.scrolled()
      ? 'fixed inset-x-0 bg-[#012f18]/95 shadow-md'
      : 'fixed inset-x-0 bg-[#01200d]/35 border-b border-white/10';
  });

  protected onScroll(): void {
    this.scrolled.set(window.scrollY > 24);
  }

  protected readonly homeRoute = computed(() =>
    !this.auth.isLoggedIn() ? '/tiers' : this.auth.isStaff() ? '/admin' : '/member',
  );

  protected readonly navLinks = computed<NavLink[]>(() =>
    !this.auth.isLoggedIn() ? GUEST_LINKS : [],
  );

  protected async onLogout(): Promise<void> {
    try {
      await this.auth.logout();
      this.toast.info('تم تسجيل الخروج', 'تم إنهاء جلستك بنجاح.');
      await this.router.navigateByUrl('/tiers');
    } catch {
      this.toast.error('تعذر تسجيل الخروج', 'حدث خطأ أثناء إنهاء الجلسة. حاول مرة أخرى.');
    }
  }
}
