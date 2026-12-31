import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthStore, StaffRole } from './auth.store';
import { Permission } from './permissions';

/** Espace client : connexion par SMS requise. */
export const customerGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  return auth.isCustomer()
    ? true
    : inject(Router).createUrlTree(['/connexion'], { queryParams: { retour: state.url } });
};

/**
 * Back-office : personnel connecté, avec éventuellement un droit (`data: { perms: [...] }`, l'un d'eux suffit)
 * ou un rôle (`data: { roles: [...] }`). Les droits réels sont contrôlés par l'API ;
 * ce garde ne fait que masquer les écrans inaccessibles.
 */
export const staffGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.isStaff()) {
    return router.createUrlTree(['/admin/connexion'], { queryParams: { retour: state.url } });
  }
  const roles = (route.data['roles'] as StaffRole[] | undefined) ?? [];
  const perms = (route.data['perms'] as Permission[] | undefined) ?? [];
  if ((roles.length === 0 && perms.length === 0) || (roles.length > 0 && auth.hasRole(...roles)) || auth.can(...perms)) {
    return true;
  }
  // Sans tableau de bord, l'accueil est la liste des départs, ouverte à tout le personnel (évite une boucle).
  return router.createUrlTree([auth.can('dashboard.view') ? '/admin' : '/admin/departs']);
};
