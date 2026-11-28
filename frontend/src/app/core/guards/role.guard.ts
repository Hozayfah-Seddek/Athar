import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export type PersonaScope = 'guest' | 'member' | 'active-member' | 'staff';

export const personaGuard = (allowed: PersonaScope): CanActivateFn => {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const me = auth.isLoggedIn() ? auth.me() : await auth.loadMe();
    const actual: 'guest' | 'member' | 'staff' = !me.authenticated
      ? 'guest'
      : me.roles.includes('ROLE_STAFF')
        ? 'staff'
        : 'member';
    if (actual === 'member') {
      if (allowed === 'member') {
        return true;
      }
      if (allowed === 'active-member') {
        const unlocked = me.memberStatus == null || ['ACTIVE', 'GRACE_PERIOD'].includes(me.memberStatus);
        return unlocked ? true : router.createUrlTree(['/member']);
      }
    } else if (actual === allowed) {
      return true;
    }
    return router.createUrlTree([
      actual === 'staff' ? '/admin' : actual === 'member' ? '/member' : '/tiers',
    ]);
  };
};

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
