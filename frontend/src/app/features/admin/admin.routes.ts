import { Routes } from '@angular/router';
import { AdminShellComponent } from './shell/admin-shell.component';

/** Lazy-loaded staff area. The parent route in app.routes.ts applies roleGuard('ROLE_STAFF'). */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminShellComponent,
    children: [
      {
        path: '',
        title: 'لوحة العمليات | أثر',
        loadComponent: () => import('./overview/admin-overview.component').then((m) => m.AdminOverviewComponent),
      },
      {
        path: 'applications',
        title: 'سجل العضويات | أثر',
        loadComponent: () =>
          import('./applications/admin-applications.component').then((m) => m.AdminApplicationsComponent),
      },
      {
        path: 'tiers',
        title: 'فئات العضوية | أثر',
        loadComponent: () => import('./tiers/admin-tiers.component').then((m) => m.AdminTiersComponent),
      },
      {
        path: 'tiers/:id',
        title: 'تحرير الفئة | أثر',
        loadComponent: () => import('./tiers/admin-tiers.component').then((m) => m.AdminTiersComponent),
      },
      {
        path: 'domains',
        title: 'المجالات والتصنيفات | أثر',
        loadComponent: () => import('./domains/admin-domains.component').then((m) => m.AdminDomainsComponent),
      },
      {
        path: 'activities',
        title: 'الفعاليات والتطوع | أثر',
        loadComponent: () =>
          import('./activities/admin-activities.component').then((m) => m.AdminActivitiesComponent),
      },
      {
        path: 'tickets',
        title: 'تذاكر الدعم | أثر',
        loadComponent: () => import('./tickets/admin-tickets.component').then((m) => m.AdminTicketsComponent),
      },
      {
        path: 'bylaws',
        title: 'فهرس اللوائح | أثر',
        loadComponent: () => import('./bylaws/admin-bylaws.component').then((m) => m.AdminBylawsComponent),
      },
      {
        path: 'news',
        title: 'الأخبار والإعلانات | أثر',
        loadComponent: () => import('./news/admin-news.component').then((m) => m.AdminNewsComponent),
      },
      {
        path: 'services',
        title: 'مراجعة خدمات المنشآت | أثر',
        loadComponent: () => import('./services/admin-services.component').then((m) => m.AdminServicesComponent),
      },
    ],
  },
];
