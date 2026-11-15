import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const roleGuard = (requiredRole: string): CanActivateFn => {
  return async (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const me = auth.isLoggedIn() ? auth.me() : await auth.loadMe();
    if (!me.authenticated) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }
    if (me.roles.includes(requiredRole)) {
      return true;
    }
    return router.createUrlTree(['/member']);
  };
};
