import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { settle } from '../../../../testing/settle';
import { provideApiConfiguration } from '../../../api/api-configuration';
import { StopVisitView, TripProgress } from '../../../api/models';
import { TripProgressComponent } from './trip-progress.component';

const URL = '/api/v1/bookings/b1/trip';
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 14, h, m)).toISOString();

function trip(visits: StopVisitView[], over: Partial<TripProgress> = {}): TripProgress {
  return {
    departure_status: 'departed', boarding_seq: 0, alighting_seq: 2, delay_minutes: 0, updated_at: at(9), visits,
    stops: ['Cotonou', 'Bohicon', 'Parakou'].map((city, seq) => ({
      seq, stop_name: 'Gare de ' + city, city_name: city, city_id: city, stop_point_id: city, scheduled_at: at(7 + 2 * seq),
      pause_minutes: 10, can_board: true, can_alight: true,
    })),
    share_url: 'https://site/suivi/abc',
    ...over,
  };
}
const left: StopVisitView = { id: 'v0', seq: 0, reason: 'planned', arrived_at: at(6, 40), departed_at: at(7, 5) };
const puncture: StopVisitView = { id: 'v1', reason: 'puncture', note: 'Roue arrière', arrived_at: at(8) };

async function setup(first: TripProgress) {
  let tick = () => undefined as void;
  const interval = vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => {
    tick = fn;
    return 0;
  }) as never);
  await TestBed.configureTestingModule({
    imports: [TripProgressComponent],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
  }).compileComponents();
  const fixture = TestBed.createComponent(TripProgressComponent);
  fixture.componentRef.setInput('bookingId', 'b1');
  fixture.detectChanges();
  interval.mockRestore();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(URL).flush(first);
  await settle(fixture);
  return { fixture, http, el: fixture.nativeElement as HTMLElement, tick: () => tick() };
}

describe('TripProgressComponent', () => {
  it('se met à jour seul : arrêt imprévu puis reprise de la route', async () => {
    const { fixture, http, el, tick } = await setup(trip([left]));
    expect(el.querySelector('.alert')?.textContent).toContain('En route vers Gare de Bohicon');

    tick();
    http.expectOne(URL).flush(trip([left, puncture], { delay_minutes: 20 }));
    await settle(fixture);
    expect(el.querySelector('.alert--warning')?.textContent).toContain('Crevaison');
    expect(el.textContent).toContain('« Roue arrière »');
    expect(el.textContent).toContain('Retard d’environ 20 min');
    const names = [...el.querySelectorAll('.trip__name .strong')].map((e) => e.textContent);
    expect(names).toEqual(['Gare de Cotonou', 'Arrêt imprévu : Crevaison', 'Gare de Bohicon', 'Gare de Parakou']);
    expect(el.textContent).toContain('Votre descente');

    tick();
    http.expectOne(URL).flush(trip([left, { ...puncture, departed_at: at(8, 20) }]));
    await settle(fixture);
    expect(el.querySelector('.alert')?.textContent).toContain('En route vers Gare de Bohicon');
  });

  it('pause en cours : lieu et durée dans l’annonce', async () => {
    const { el } = await setup(trip([left, { id: 'p', reason: 'pause', note: 'Station de Bohicon', arrived_at: at(8), planned_departure_at: at(8, 15) }]));
    expect(el.querySelector('.alert')?.textContent).toMatch(/Pause \(Station de Bohicon\)\.\s+Départ prévu vers \d\d:15\./);
  });

  it('pause en route : pas un incident ; arrêt dépassé à sa place', async () => {
    const pause: StopVisitView = { id: 'p', reason: 'pause', note: '15 min environ', arrived_at: at(8), departed_at: at(8, 15) };
    const { el } = await setup(trip([left, pause, { id: 'v2', seq: 2, reason: 'planned', arrived_at: at(11) }]));
    const names = [...el.querySelectorAll('.trip__name .strong')].map((e) => e.textContent);
    expect(names).toEqual(['Gare de Cotonou', 'Pause', 'Gare de Bohicon', 'Gare de Parakou']);
    expect(el.textContent).toContain('Passé sans arrêt');
    expect(el.textContent).not.toContain('imprévu');
  });

  it('sans réseau : garde les dernières informations et le signale', async () => {
    const { fixture, http, el, tick } = await setup(trip([left]));
    tick();
    http.expectOne(URL).error(new ProgressEvent('error'));
    await settle(fixture);
    expect(el.textContent).toContain('En route vers');
    expect(el.textContent).toContain('Pas de connexion');
  });

  it('arrivé au terminus : ne demande plus rien', async () => {
    const { http, el, tick } = await setup(trip([left, { id: 'v2', seq: 2, reason: 'planned', arrived_at: at(11) }]));
    expect(el.textContent).toContain('Le car est arrivé au terminus.');
    expect(el.textContent).not.toContain('Le car est ici');
    tick();
    http.expectNone(URL);
  });

  it('signale l’arrivée du voyageur à son arrêt, même si le car continue', async () => {
    const { fixture, http, tick } = await setup(trip([left], { alighting_seq: 1 }));
    let arrived = 0;
    fixture.componentInstance.arrived.subscribe(() => arrived++);
    tick();
    http.expectOne(URL).flush(trip([left, { id: 'v2', seq: 1, reason: 'planned', arrived_at: at(9) }], { alighting_seq: 1 }));
    await settle(fixture);
    expect(arrived).toBe(1);
  });

  it('lien partagé expiré : l’explique et ne réessaie plus', async () => {
    await TestBed.configureTestingModule({
      imports: [TripProgressComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
    }).compileComponents();
    const fixture = TestBed.createComponent(TripProgressComponent);
    fixture.componentRef.setInput('token', 'jeton');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/public/trips/jeton').flush({ detail: 'Ce voyage est terminé' }, { status: 410, statusText: 'Gone' });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Ce voyage est terminé');
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectNone('/api/v1/public/trips/jeton');
  });
});
