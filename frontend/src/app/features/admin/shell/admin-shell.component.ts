import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

interface NavItem {
  path: string;
  label: string;
  exact: boolean;
  icon: string;
}

/** Staff area frame: section nav (sidebar on desktop, scrollable tabs on mobile) + page outlet. */
@Component({
  selector: 'athar-admin-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:py-10">
      <nav aria-label="أقسام لوحة العمليات" class="lg:w-60 lg:shrink-0">
        <p class="mb-3 hidden px-3 text-xs font-semibold tracking-wide text-slate-500 lg:block">لوحة العمليات</p>
        <ul class="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          @for (item of items; track item.path) {
            <li class="shrink-0">
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-emerald-700 text-white shadow-sm hover:bg-emerald-700"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                ariaCurrentWhenActive="page"
                class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-200/70"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path [attr.d]="item.icon" />
                </svg>
                {{ item.label }}
              </a>
            </li>
          }
        </ul>
      </nav>
      <div class="min-w-0 flex-1">
        <router-outlet />
      </div>
    </div>
  `,
})
export class AdminShellComponent {
  protected readonly items: NavItem[] = [
    { path: '/admin', label: 'نظرة عامة', exact: true, icon: 'M3 12h4l3-8 4 16 3-8h4' },
    { path: '/admin/applications', label: 'سجل العضويات', exact: false, icon: 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1a3 3 0 0 0-2-2.8M4 19v-1a3 3 0 0 1 2-2.8' },
    { path: '/admin/tiers', label: 'فئات العضوية', exact: false, icon: 'M4 7l8-4 8 4-8 4-8-4M4 12l8 4 8-4M4 17l8 4 8-4' },
    { path: '/admin/activities', label: 'الفعاليات والحضور', exact: false, icon: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M9 14l2 2 4-4' },
    { path: '/admin/tickets', label: 'تذاكر الدعم', exact: false, icon: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6M10 6v12' },
    { path: '/admin/bylaws', label: 'فهرس اللوائح', exact: false, icon: 'M6 4h9l3 3v13H6V4M14 4v4h4M9 12h6M9 16h6' },
  ];
}
