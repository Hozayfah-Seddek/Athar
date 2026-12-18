import { Routes } from '@angular/router';
import { personaGuard } from './core/guards/role.guard';
import { MemberDashboardComponent } from './features/member/member-dashboard/member-dashboard.component';
import { LoginComponent } from './features/public/login/login.component';
import { RegistrationWizardComponent } from './features/public/registration-wizard/registration-wizard.component';
import { TierComparisonComponent } from './features/public/tier-comparison/tier-comparison.component';

export const routes: Routes = [
  { path: '', redirectTo: 'tiers', pathMatch: 'full' },
  {
    path: 'tiers',
    component: TierComparisonComponent,
    canActivate: [personaGuard('guest')],
    title: 'فئات العضوية | أثر',
  },
  {
    path: 'services',
    loadComponent: () =>
      import('./features/public/services/services-marketplace.component').then(
        (m) => m.ServicesMarketplaceComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'خدمات المنشآت | أثر',
  },
  {
    path: 'news',
    loadComponent: () =>
      import('./features/public/news/news-feed.component').then((m) => m.NewsFeedComponent),
    title: 'الأخبار والإعلانات | أثر',
  },
  {
    path: 'news/:slug',
    loadComponent: () =>
      import('./features/public/news/news-feed.component').then((m) => m.NewsFeedComponent),
    title: 'الأخبار والإعلانات | أثر',
  },
  {
    path: 'register',
    component: RegistrationWizardComponent,
    canActivate: [personaGuard('guest')],
    title: 'التسجيل | أثر',
  },
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [personaGuard('guest')],
    title: 'تسجيل الدخول | أثر',
  },
  {
    path: 'studio',
    loadComponent: () =>
      import('./features/member/studio/member-studio-page.component').then(
        (m) => m.MemberStudioPageComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'بطاقة لينكدإن | أثر',
  },
  {
    path: 'directory',
    loadComponent: () =>
      import('./features/directory/directory.component').then((m) => m.DirectoryComponent),
    canActivate: [personaGuard('active-member')],
    title: 'دليل الأعضاء | أثر',
  },
  {
    path: 'directory/me',
    loadComponent: () =>
      import('./features/directory/profile-editor.component').then((m) => m.ProfileEditorComponent),
    canActivate: [personaGuard('active-member')],
    title: 'ملفي في الدليل | أثر',
  },
  {
    path: 'member',
    component: MemberDashboardComponent,
    canActivate: [personaGuard('member')],
    title: 'لوحة العضو | أثر',
  },
  {
    path: 'member/tickets',
    loadComponent: () =>
      import('./features/member/tickets/member-tickets.component').then(
        (m) => m.MemberTicketsComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'تذاكري | أثر',
  },
  {
    path: 'member/services',
    loadComponent: () =>
      import('./features/member/services/member-services.component').then(
        (m) => m.MemberServicesComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'إدارة خدمات المنشأة | أثر',
  },
  {
    path: 'mentorship',
    loadComponent: () =>
      import('./features/member/mentorship/mentorship.component').then(
        (m) => m.MentorshipComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'الإرشاد المهني | أثر',
  },
  {
    path: 'checkin',
    loadComponent: () =>
      import('./features/member/checkin/member-checkin.component').then(
        (m) => m.MemberCheckInComponent,
      ),
    canActivate: [personaGuard('active-member')],
    title: 'تسجيل الحضور | أثر',
  },

  {
    path: 'admin',
    canActivate: [personaGuard('staff')],
    canActivateChild: [personaGuard('staff')],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: 'tiers' },
];
