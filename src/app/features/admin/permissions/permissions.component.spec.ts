import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { settle } from '../../../../testing/settle';
import { provideApiConfiguration } from '../../../api/api-configuration';
import { PermissionsComponent } from './permissions.component';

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

describe('PermissionsComponent', () => {
  it('n’enregistre que le rôle modifié et permet de revenir aux droits d’origine', async () => {
    await TestBed.configureTestingModule({
      imports: [PermissionsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
    }).compileComponents();
    const fixture = TestBed.createComponent(PermissionsComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/admin/permissions').flush(matrix);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    const box = (label: string) => el.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;

    expect(box('Verser les remboursements : Administrateur').disabled).toBe(true);
    expect(box('Verser les remboursements : Chauffeur')).toBeNull();
    const pay = box('Verser les remboursements : Caissier');
    expect(pay.checked).toBe(false);
    pay.checked = true;
    pay.dispatchEvent(new Event('change'));
    await settle(fixture);
    const save = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Enregistrer (1 rôle)'))!;
    save.click();
    const req = http.expectOne('/api/v1/admin/roles/cashier/permissions');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ permissions: ['bookings.sell', 'refunds.pay'] });
    const roles = matrix.roles.map((r) => (r.role === 'cashier' ? { ...r, permissions: ['bookings.sell', 'refunds.pay'] } : r));
    req.flush({ ...matrix, roles });
    await settle(fixture);
    http.verify();

    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Droits d'))!.click();
    await settle(fixture);
    expect(box('Verser les remboursements : Caissier').checked).toBe(false);
  });
});
