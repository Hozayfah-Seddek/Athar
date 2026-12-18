import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

interface NavItem {
  path: string;
  label: string;
  exact: boolean;
  icon: string;
}

/** Staff area frame: executive CXA dark header, sticky desktop sidebar / mobile tabs, and crisp workspace. */
@Component({
  selector: 'athar-admin-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="cxa-page-shell" data-ui-scope="admin">
      <div class="cxa-page-hero !py-7">
        <div class="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-4 sm:px-2">
          <div>
            <h2 class="text-xl font-extrabold tracking-tight text-white sm:text-2xl">مركز عمليات أثر التنفيذي</h2>
            <p class="mt-1 text-xs text-white/70">إدارة العضويات، الفئات، الفعاليات، وتذاكر الدعم في لوحة موحّدة</p>
          </div>
        </div>
      </div>

      <div class="mx-auto flex max-w-[1520px] flex-col gap-6 px-4 pt-6 sm:px-6 lg:flex-row lg:pt-8">
        <nav aria-label="أقسام لوحة العمليات" class="lg:w-60 lg:shrink-0">
          <div class="rounded-2xl border border-[#e5e7eb] bg-white p-2.5 shadow-xs lg:sticky lg:top-24">
            <p class="mb-2 hidden px-3 pt-1.5 text-[11px] font-bold tracking-wider text-[#666666] uppercase lg:block">الأقسام التشغيلية</p>
            <ul class="flex snap-x gap-1.5 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible">
              @for (item of items; track item.path) {
                <li class="shrink-0 snap-start">
                  <a
                    [routerLink]="item.path"
                    routerLinkActive="!bg-[#23224E] !text-white shadow-sm"
                    [routerLinkActiveOptions]="{ exact: item.exact }"
                    ariaCurrentWhenActive="page"
                    class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap text-[#23224E] transition hover:bg-[#f4f6fb]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" class="h-[18px] w-[18px] shrink-0 opacity-85" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                      <path [attr.d]="item.icon" />
                    </svg>
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </div>
        </nav>
        <div class="ui-enter min-w-0 flex-1 rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-xs sm:p-7">
          <router-outlet />
        </div>
      </div>
    </div>
  `,
})
export class AdminShellComponent {
  protected readonly items: NavItem[] = [
    { path: '/admin', label: 'نظرة عامة', exact: true, icon: 'M3 12h4l3-8 4 16 3-8h4' },
    { path: '/admin/applications', label: 'سجل العضويات', exact: false, icon: 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1a3 3 0 0 0-2-2.8M4 19v-1a3 3 0 0 1 2-2.8' },
    { path: '/admin/tiers', label: 'فئات العضوية', exact: false, icon: 'M4 7l8-4 8 4-8 4-8-4M4 12l8 4 8-4M4 17l8 4 8-4' },
    { path: '/admin/domains', label: 'تخصصات الأعضاء', exact: false, icon: 'M7 7h10M7 12h10M7 17h6M4 7h.01M4 12h.01M4 17h.01' },
    { path: '/admin/activities', label: 'الفعاليات والحضور', exact: false, icon: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M9 14l2 2 4-4' },
    { path: '/admin/tickets', label: 'تذاكر الدعم', exact: false, icon: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6M10 6v12' },
    { path: '/admin/news', label: 'الأخبار والإعلانات', exact: false, icon: 'M4 5h16v14H4V5M8 9h8M8 13h8M8 17h5' },
    { path: '/admin/services', label: 'خدمات المنشآت', exact: false, icon: 'M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' },
    { path: '/admin/bylaws', label: 'فهرس اللوائح', exact: false, icon: 'M6 4h9l3 3v13H6V4M14 4v4h4M9 12h6M9 16h6' },
  ];
}
