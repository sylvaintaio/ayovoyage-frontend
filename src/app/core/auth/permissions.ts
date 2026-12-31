import type { StaffRole } from './auth.store';

const MANAGERS: StaffRole[] = ['company_admin', 'agency_manager'];
const DESK: StaffRole[] = [...MANAGERS, 'cashier'];
const CONTROL: StaffRole[] = [...MANAGERS, 'finance'];
const FINANCE: StaffRole[] = ['company_admin', 'finance'];
const PARCEL: StaffRole[] = [...DESK, 'parcel_agent'];
const ADMIN: StaffRole[] = ['company_admin'];

/**
 * Droits du personnel et rôles qui les ont d'origine. La liste effective vient de l'API (`/v1/me`) ;
 * ces valeurs ne servent que si l'API ne la renvoie pas encore.
 */
export const DEFAULT_PERMISSIONS = {
  'dashboard.view': CONTROL,
  'bookings.view': [...DESK, 'finance'],
  'bookings.sell': DESK,
  'onboard.sell': ['company_admin', 'boarding_agent', 'driver'],
  'bookings.cancel': MANAGERS,
  'bookings.unblock': MANAGERS,
  'departures.manage': MANAGERS,
  'departures.cancel': MANAGERS,
  'agencies.all': FINANCE,
  'agencies.update': MANAGERS,
  'cash.view': [...DESK, 'finance'],
  'cash.manage': DESK,
  'refunds.decide': CONTROL,
  'refunds.approve_high': FINANCE,
  'refunds.pay': FINANCE,
  'invoices.view': [...PARCEL, 'finance'],
  'invoices.export': FINANCE,
  'parcels.desk': PARCEL,
  'parcels.handle': [...PARCEL, 'boarding_agent', 'driver'],
  'parcels.cancel': MANAGERS,
  'parcels.return': [...MANAGERS, 'parcel_agent'],
  'parcels.tariffs': ADMIN,
  'incidents.manage': PARCEL,
  'baggage.manage': [...DESK, 'boarding_agent', 'driver'],
  'network.manage': ADMIN,
  'routes.manage': ADMIN,
  'fleet.manage': ADMIN,
  'reviews.moderate': MANAGERS,
  'promos.view': CONTROL,
  'promos.manage': ADMIN,
  'loyalty.view': FINANCE,
  'loyalty.manage': ADMIN,
  'staff.view': MANAGERS,
  'devices.manage': MANAGERS,
  'audit.view': FINANCE,
} satisfies Record<string, StaffRole[]>;

export type Permission = keyof typeof DEFAULT_PERMISSIONS;
