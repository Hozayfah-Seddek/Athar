import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { MemberDashboardComponent } from './features/member/member-dashboard/member-dashboard.component';
import { LoginComponent } from './features/public/login/login.component';
import { RegistrationWizardComponent } from './features/public/registration-wizard/registration-wizard.component';
import { TierComparisonComponent } from './features/public/tier-comparison/tier-comparison.component';
import { LinkedinCardStudioComponent } from './shared/components/linkedin-card-studio/linkedin-card-studio.component';

export const routes: Routes = [
  { path: '', redirectTo: 'tiers', pathMatch: 'full' },
  { path: 'tiers', component: TierComparisonComponent, title: 'فئات العضوية | أثر' },
  { path: 'register', component: RegistrationWizardComponent, title: 'التسجيل | أثر' },
  { path: 'login', component: LoginComponent, title: 'تسجيل الدخول | أثر' },
  { path: 'studio', component: LinkedinCardStudioComponent, title: 'بطاقة لينكدإن | أثر' },
  {
    path: 'directory',
    loadComponent: () =>
      import('./features/directory/directory.component').then((m) => m.DirectoryComponent),
    title: 'دليل الأعضاء | أثر',
  },
  {
    path: 'directory/me',
    loadComponent: () =>
      import('./features/directory/profile-editor.component').then((m) => m.ProfileEditorComponent),
    canActivate: [authGuard],
    title: 'ملفي في الدليل | أثر',
  },
  {
    path: 'member',
    component: MemberDashboardComponent,
    canActivate: [authGuard],
    title: 'لوحة العضو | أثر',
  },
  {
    path: 'checkin',
    loadComponent: () =>
      import('./features/member/checkin/member-checkin.component').then(
        (m) => m.MemberCheckInComponent,
      ),
    canActivate: [authGuard],
    title: 'تسجيل الحضور | أثر',
  },

  {
    path: 'admin',
    canActivate: [roleGuard('ROLE_STAFF')],
    canActivateChild: [roleGuard('ROLE_STAFF')],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: 'tiers' },
];
