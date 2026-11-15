import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { AdminDashboardComponent } from './features/admin/admin-dashboard/admin-dashboard.component';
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
    path: 'member',
    component: MemberDashboardComponent,
    canActivate: [authGuard],
    title: 'لوحة العضو | أثر',
  },
  {
    path: 'admin',
    component: AdminDashboardComponent,
    canActivate: [roleGuard('ROLE_STAFF')],
    title: 'لوحة العمليات | أثر',
  },
  {
    path: 'admin/tiers/:id',
    component: AdminDashboardComponent,
    canActivate: [roleGuard('ROLE_STAFF')],
    title: 'تحرير الفئة | أثر',
  },
  { path: '**', redirectTo: 'tiers' },
];
