import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { settle } from '../../../../../testing/settle';
import { provideApiConfiguration } from '../../../../api/api-configuration';
import { StaffPermissionsComponent } from './staff-permissions.component';

const matrix = {
  permissions: [
    { code: 'bookings.sell', group: 'Exploitation', label: 'Vendre au guichet', description: '', sensitive: false },
    { code: 'refunds.pay', group: 'Argent', label: 'Verser les remboursements', description: '', sensitive: true },
  ],
  roles: [
    { role: 'company_admin', permissions: ['bookings.sell', 'refunds.pay'], defaults: ['bookings.sell', 'refunds.pay'], forbidden: [], editable: false },
    { role: 'cashier', permissions: ['bookings.sell'], defaults: ['bookings.sell'], forbidden: [], editable: true },
    { role: 'driver', permissions: [], defaults: [], forbidden: ['refunds.pay'], editable: true },
  ],
};

describe('StaffPermissionsComponent', () => {
  it('envoie seulement les exceptions de la personne', async () => {
    const close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [StaffPermissionsComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api'),
        { provide: DialogRef, useValue: { close } },
        { provide: DIALOG_DATA, useValue: { id: 'u1', full_name: 'Awa', role: 'cashier' } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(StaffPermissionsComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/admin/permissions').flush(matrix);
    http.expectOne('/api/v1/admin/staff/u1/permissions').flush({
      staff_id: 'u1', role: 'cashier', inherited: ['bookings.sell'], granted: ['refunds.pay'], revoked: [],
      effective: ['bookings.sell', 'refunds.pay'], forbidden: [],
    });
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    const select = (code: string) => el.querySelector(`[id="sp-${code}"]`) as HTMLSelectElement;
    expect(select('refunds.pay').value).toBe('granted');
    expect(select('bookings.sell').value).toBe('role');
    for (const [code, value] of [['refunds.pay', 'role'], ['bookings.sell', 'revoked']]) {
      select(code).value = value;
      select(code).dispatchEvent(new Event('change'));
    }
    await settle(fixture);
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Enregistrer'))!.click();
    const req = http.expectOne((r) => r.method === 'PUT');
    expect(req.request.body).toEqual({ granted: [], revoked: ['bookings.sell'] });
    req.flush({});
    await settle(fixture);
    expect(close).toHaveBeenCalledWith(true);
  });
});
