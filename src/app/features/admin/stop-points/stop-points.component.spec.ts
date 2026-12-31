import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { settle } from '../../../../testing/settle';
import { provideApiConfiguration } from '../../../api/api-configuration';
import { StopPointsComponent } from './stop-points.component';

describe('StopPointsComponent', () => {
  it('groupe les points par ville et signale les agences', async () => {
    await TestBed.configureTestingModule({
      imports: [StopPointsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
    }).compileComponents();
    const fixture = TestBed.createComponent(StopPointsComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/admin/stop-points').flush([
      {
        id: '1',
        city_id: 'c1',
        city_name: 'Dassa-Zoumè',
        name: 'Carrefour Dassa',
        address: '',
        is_active: true,
        in_use: true,
      },
      {
        id: '2',
        city_id: 'c2',
        city_name: 'Bohicon',
        name: 'Bohicon — Gare routière',
        agency_id: 'a',
        address: '',
        is_active: true,
        in_use: true,
      },
    ]);
    http.expectOne('/api/v1/public/cities').flush([]);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.city').length).toBe(2);
    expect(el.textContent).toContain('Agence');

    // Village absent de la liste : ajouté depuis le formulaire, puis choisi.
    (el.querySelector('.head button') as HTMLButtonElement).click();
    await settle(fixture);
    const input = el.querySelector('[aria-label="Nouvelle ville ou village"]') as HTMLInputElement;
    input.value = 'Kilibo';
    input.dispatchEvent(new Event('input'));
    ([...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Ajouter') as HTMLButtonElement).click();
    const req = http.expectOne('/api/v1/admin/cities');
    expect(req.request.body).toEqual({ name: 'Kilibo' });
    req.flush({ id: 'k', name: 'Kilibo', slug: 'kilibo', country_code: 'BJ' });
    await settle(fixture);
    expect((el.querySelector('#sp-city') as HTMLSelectElement).value).toBe('k');
  });
});
