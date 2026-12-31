import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';

import { Api } from '../../../api/api';
import { getMyMfa } from '../../../api/functions';
import { MfaStatus } from '../../../api/models';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark/brand-mark.component';
import { AuthStore, ROLE_LABELS, StaffRole } from '../../auth/auth.store';
import { Permission } from '../../auth/permissions';

interface NavItem {
  label: string;
  link: string;
  /** L'un de ces droits suffit. */
  perms?: Permission[];
  roles?: StaffRole[];
  /** Rôles qui y accèdent autrement (fiche d'une réservation, d'un colis) : pas d'entrée de menu. */
  except?: StaffRole[];
  exact?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

/** Menu du back-office : chaque entrée n'apparaît qu'avec le droit correspondant. */
const NAV: NavGroup[] = [
  {
    title: 'Exploitation',
    items: [
      { label: 'Tableau de bord', link: '/admin', exact: true, perms: ['dashboard.view'] },
      { label: 'Vente au guichet', link: '/admin/guichet', perms: ['bookings.sell'] },
      { label: 'À encaisser', link: '/admin/encaisser', perms: ['bookings.sell'] },
      { label: 'Caisse', link: '/admin/caisse', perms: ['cash.view'] },
      { label: 'Départs', link: '/admin/departs' },
      { label: 'Horaires réguliers', link: '/admin/horaires', perms: ['departures.manage'] },
      { label: 'Réservations', link: '/admin/reservations', perms: ['bookings.view'] },
      { label: 'Remboursements', link: '/admin/remboursements', perms: ['refunds.decide'] },
      { label: 'Factures', link: '/admin/factures', perms: ['invoices.view'], except: ['cashier', 'parcel_agent'] },
    ],
  },
  {
    title: 'Colis et bagages',
    items: [
      { label: 'Colis', link: '/admin/colis', perms: ['parcels.handle'] },
      { label: 'Réclamations', link: '/admin/reclamations', perms: ['incidents.manage'] },
    ],
  },
  {
    title: 'Réseau et flotte',
    items: [
      { label: 'Agences', link: '/admin/agences', perms: ['agencies.update', 'network.manage'] },
      { label: 'Lignes', link: '/admin/lignes', perms: ['routes.manage'] },
      { label: "Points d'arrêt", link: '/admin/points-arret', perms: ['network.manage'] },
      { label: 'Bus', link: '/admin/bus', perms: ['fleet.manage'] },
      { label: 'Plans de sièges', link: '/admin/plans', perms: ['fleet.manage'] },
      { label: 'Catégories de sièges', link: '/admin/categories', perms: ['fleet.manage'] },
    ],
  },
  {
    title: 'Clients',
    items: [
      { label: 'Fidélité', link: '/admin/fidelite', perms: ['loyalty.view'] },
      { label: 'Promotions', link: '/admin/promotions', perms: ['promos.view'] },
      { label: 'Avis', link: '/admin/avis', perms: ['reviews.moderate'] },
    ],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Personnel', link: '/admin/personnel', perms: ['staff.view'] },
      { label: 'Rôles et droits', link: '/admin/droits', roles: ['company_admin'] },
      { label: 'Terminaux', link: '/admin/terminaux', perms: ['devices.manage'] },
      { label: "Journal d'audit", link: '/admin/journal', perms: ['audit.view'] },
      { label: 'Paramètres', link: '/admin/parametres', perms: ['parcels.tariffs'] },
      { label: 'Sécurité du compte', link: '/admin/securite' },
    ],
  },
];

@Component({
  selector: 'bv-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, BrandMarkComponent],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLayoutComponent implements OnInit {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly api = inject(Api);
  protected readonly sidebarOpen = signal(false);
  protected readonly mfa = signal<MfaStatus | null>(null);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly onSecurityPage = computed(() => this.url().startsWith('/admin/securite'));
  /** Rappel tant que la double authentification n'est pas activée (période de grâce). */
  protected readonly mfaReminder = computed(() => {
    const m = this.mfa();
    return m && m.required && !m.enabled ? m : null;
  });

  protected readonly nav = computed(() =>
    NAV.map((g) => ({
      ...g,
      items: g.items.filter(
        (i) =>
          (!i.roles || this.auth.hasRole(...i.roles)) &&
          (!i.perms || this.auth.can(...i.perms)) &&
          !(i.except && this.auth.hasRole(...i.except)),
      ),
    })).filter((g) => g.items.length > 0),
  );
  protected readonly roleLabel = computed(() => {
    const r = this.auth.role();
    return r ? ROLE_LABELS[r] : '';
  });

  async ngOnInit(): Promise<void> {
    if (this.auth.isStaff()) {
      try {
        this.mfa.set(await this.api.invoke(getMyMfa));
      } catch {
        // le rappel est facultatif
      }
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/admin/connexion');
  }
}
