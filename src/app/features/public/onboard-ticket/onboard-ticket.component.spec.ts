import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { settle } from '../../../../testing/settle';
import { provideApiConfiguration } from '../../../api/api-configuration';
import { PublicSale } from '../../../api/models';
import { AuthStore } from '../../../core/auth/auth.store';
import { OnboardTicketComponent } from './onboard-ticket.component';

const URL = '/api/v1/public/tickets/jeton';
const SALE: PublicSale = {
  reference: 'BV-1', status: 'confirmed', company_name: 'Trans', origin_city: 'Bohicon', destination_city: 'Parakou',
  departure_at: '2026-10-14T09:00:00Z', arrival_eta: '2026-10-14T13:00:00Z', departure_status: 'departed',
  total_amount: 10000, currency: 'XOF', claimable: true,
  tickets: ['12A', '12B'].map((seat_label, i) => ({ ticket_number: 'T' + i, seat_label, status: 'used', qr_payload: 'q' + i })),
};
const missing = { status: 404, statusText: 'Not Found' };

async function setup(customer = false) {
  let tick = () => undefined as void;
  const interval = vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => {
    tick = fn;
    return 0;
  }) as never);
  await TestBed.configureTestingModule({
    imports: [OnboardTicketComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
  }).compileComponents();
  if (customer) {
    TestBed.inject(AuthStore).me.set({ type: 'customer', customer: { id: '1', phone: '+229', full_name: 'A', referral_code: 'X', created_at: '' } });
  }
  const fixture = TestBed.createComponent(OnboardTicketComponent);
  fixture.componentRef.setInput('token', 'jeton');
  fixture.detectChanges();
  interval.mockRestore();
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement, tick: () => tick() };
}

describe('OnboardTicketComponent', () => {
  it('vente sans réseau : patiente, puis affiche tous les billets sans autre essai', async () => {
    const { fixture, http, el, tick } = await setup();
    http.expectOne(URL).flush({ detail: 'Billet introuvable' }, missing);
    await settle(fixture);
    expect(el.textContent).toContain('Billet en cours d’enregistrement');

    tick();
    http.expectOne(URL).flush(SALE);
    await settle(fixture);
    expect(el.querySelector('h1')?.textContent).toBe('Bohicon → Parakou');
    expect([...el.querySelectorAll('.ticket h2')].map((e) => e.textContent)).toEqual(['Siège 12A', 'Siège 12B']);
    tick();
    http.expectNone(URL);
  });

  it('visiteur : connexion proposée, avec retour sur le billet', async () => {
    const { fixture, http, el } = await setup();
    http.expectOne(URL).flush(SALE);
    await settle(fixture);
    expect(el.querySelector('section a')?.getAttribute('href')).toBe('/connexion?retour=%2Fbillet%2Fjeton');
  });

  it('client connecté : ajoute le voyage et ouvre sa réservation', async () => {
    const { fixture, http, el } = await setup(true);
    http.expectOne(URL).flush(SALE);
    await settle(fixture);
    const go = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('section button')!.click();
    const req = http.expectOne('/api/v1/bookings/claim');
    expect(req.request.body).toEqual({ ticket_token: 'jeton' });
    req.flush({ booking_id: 'b1' });
    await settle(fixture);
    expect(go).toHaveBeenCalledWith(['/compte/reservations', 'b1']);
  });

  it('achat déjà dans un compte : pas de bouton d’ajout', async () => {
    const { fixture, http, el } = await setup(true);
    http.expectOne(URL).flush({ ...SALE, claimable: false });
    await settle(fixture);
    expect(el.textContent).toContain('Ce voyage est dans un compte');
    expect(el.textContent).not.toContain('Ajouter à mes voyages');
  });

  it('lien éteint ou vente à régulariser : l’explique et ne réessaie plus', async () => {
    const { fixture, http, el, tick } = await setup();
    http.expectOne(URL).flush({ detail: 'Cette vente doit être régularisée' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.textContent).toContain('Cette vente doit être régularisée');
    tick();
    http.expectNone(URL);
  });
});
