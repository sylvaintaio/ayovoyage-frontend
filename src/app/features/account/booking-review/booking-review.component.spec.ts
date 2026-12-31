import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { settle } from '../../../../testing/settle';
import { provideApiConfiguration } from '../../../api/api-configuration';
import { BookingReviewComponent } from './booking-review.component';

const URL = '/api/v1/bookings/b1/review';
const state = { allowed: false, reviewed: false, first_name: 'Awa', has_driver: true, has_controller: true };

describe('BookingReviewComponent', () => {
  it('proposé seulement à l’arrivée ; note le chauffeur et le contrôleur', async () => {
    await TestBed.configureTestingModule({
      imports: [BookingReviewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration('/api')],
    }).compileComponents();
    const fixture = TestBed.createComponent(BookingReviewComponent);
    fixture.componentRef.setInput('bookingId', 'b1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(URL).flush(state);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent!.trim()).toBe('');

    fixture.componentRef.setInput('arrived', true);
    fixture.detectChanges();
    http.expectOne(URL).flush({ ...state, allowed: true });
    await settle(fixture);
    el.querySelector('button')!.click();
    await settle(fixture);
    const star = (name: string, n: number) =>
      el.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)[n - 1].dispatchEvent(new Event('change'));
    star('rating', 4);
    star('driver', 2);
    star('controller', 5);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.method === 'POST' && r.url === URL);
    expect(req.request.body).toMatchObject({ rating: 4, driver: 2, controller: 5 });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(el.textContent).toContain('Merci');
    expect(el.textContent).toContain('service client');
  });
});
