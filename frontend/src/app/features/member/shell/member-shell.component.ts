import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

interface NavItem {
  path: string;
  label: string;
  exact: boolean;
  icon: string;
}

/**
 * Member area frame mirroring AdminShellComponent: sticky desktop sidebar + mobile horizontal tabs.
 * Uses a single projected <router-outlet /> so routed pages never unmount on auth/navigation updates,
 * and shared routes like /news automatically inherit the sidebar for unlocked members only.
 */
@Component({
  selector: 'athar-member-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div [class.cxa-page-shell]="showShell()">
      <div
        [class]="
          showShell()
            ? 'mx-auto flex max-w-[1520px] flex-col gap-6 px-4 pt-6 sm:px-6 lg:flex-row lg:pt-8'
            : ''
        "
      >
        @if (showShell()) {
          <nav aria-label="أقسام بوابة الأعضاء" class="lg:w-60 lg:shrink-0">
            <div class="rounded-2xl border border-[#e5e7eb] bg-white p-2.5 shadow-xs lg:sticky lg:top-24">
              <p class="mb-2 hidden px-3 pt-1.5 text-[11px] font-bold tracking-wider text-[#666666] uppercase lg:block">
                بوابة الأعضاء
              </p>
              <ul class="flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible">
                @for (item of items(); track item.path) {
                  <li class="shrink-0">
                    <a
                      [routerLink]="item.path"
                      routerLinkActive="!bg-[#23224E] !text-white shadow-sm"
                      [routerLinkActiveOptions]="{ exact: item.exact }"
                      ariaCurrentWhenActive="page"
                      class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap text-[#23224E] transition hover:bg-[#f4f6fb]"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        class="h-[18px] w-[18px] shrink-0 opacity-85"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path [attr.d]="item.icon" />
                      </svg>
                      {{ item.label }}
                    </a>
                  </li>
                }
              </ul>
            </div>
          </nav>
        }
        <div [class]="showShell() ? 'cxa-member-workspace min-w-0 flex-1' : ''">
          <ng-content />
        </div>
      </div>
    </div>
  `,
})
export class MemberShellComponent {
  private readonly auth = inject(AuthService);

  protected readonly showShell = computed(
    () => this.auth.isLoggedIn() && !this.auth.isStaff() && this.auth.hasUnlockedPortal(),
  );

  protected readonly items = computed<NavItem[]>(() => [
    { path: '/member', label: 'لوحة العضو', exact: true, icon: 'M3 12h4l3-8 4 16 3-8h4' },
    { path: '/services', label: 'خدمات المنشآت', exact: false, icon: 'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' },
    {
      path: '/member/services',
      label: this.auth.isOrganization() ? 'إدارة خدمات المنشأة' : 'طلبات الخدمات',
      exact: false,
      icon: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2',
    },
    { path: '/mentorship', label: 'الإرشاد المهني', exact: false, icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
    { path: '/directory', label: 'دليل الأعضاء', exact: false, icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' },
    { path: '/news', label: 'الأخبار والإعلانات', exact: false, icon: 'M4 5h16v14H4V5M8 9h8M8 13h8M8 17h5' },
    { path: '/member/tickets', label: 'تذاكري', exact: false, icon: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6M10 6v12' },
    { path: '/checkin', label: 'تسجيل الحضور', exact: false, icon: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M9 14l2 2 4-4' },
  ]);
}
