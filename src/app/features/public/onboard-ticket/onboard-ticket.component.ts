import { DOCUMENT, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { Api } from '../../../api/api';
import { claimOnboardTicket, getPublicTicket } from '../../../api/functions';
import { PublicSale } from '../../../api/models';
import { AuthStore } from '../../../core/auth/auth.store';
import { apiErrorMessage, apiErrorStatus } from '../../../core/http/api-error';
import { ToastService } from '../../../core/notify/toast.service';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { reloadOn } from '../../../shared/reload-on';
import { QrCodeComponent } from '../../../shared/ui/qr-code/qr-code.component';
import { TripProgressComponent } from '../../../shared/ui/trip-progress/trip-progress.component';

/** Nouvel essai tant que la vente n'est pas arrivée au serveur, ou pas payée. */
export const TICKET_RETRY_MS = 20_000;

/** Billets achetés à bord, ouverts par le QR code du reçu du contrôleur, sans compte. */
@Component({
  selector: 'bv-onboard-ticket',
  imports: [DatePipe, RouterLink, MoneyPipe, QrCodeComponent, TripProgressComponent],
  templateUrl: './onboard-ticket.component.html',
  styleUrl: './onboard-ticket.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardTicketComponent {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  protected readonly auth = inject(AuthStore);

  readonly token = input.required<string>();

  protected readonly sale = signal<PublicSale | null>(null);
  /** Vente faite sans réseau, pas encore envoyée par le téléphone du contrôleur. */
  protected readonly waiting = signal(false);
  /** Lien éteint, mal copié, ou vente à régulariser : inutile de réessayer. */
  protected readonly gone = signal<string | null>(null);
  protected readonly offline = signal(false);
  protected readonly claiming = signal(false);

  protected readonly returnUrl = computed(() => '/billet/' + this.token());

  constructor() {
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' }); // lien personnel
    reloadOn(this.token, () => {
      this.sale.set(null);
      this.gone.set(null);
      this.waiting.set(false);
      return this.refresh();
    });
    const tick = () => {
      const s = this.sale();
      if (!this.document.hidden && !this.gone() && (!s || s.status === 'pending')) {
        void this.refresh();
      }
    };
    const timer = setInterval(tick, TICKET_RETRY_MS);
    this.document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', tick);
      meta.removeTag('name="robots"');
    });
  }

  protected async refresh(): Promise<void> {
    const token = this.token();
    try {
      const sale = await this.api.invoke(getPublicTicket, { token });
      if (token === this.token()) {
        this.sale.set(sale);
        this.waiting.set(false);
        this.offline.set(false);
      }
    } catch (err) {
      const status = apiErrorStatus(err);
      this.offline.set(status !== 404);
      if (status === 404) {
        this.waiting.set(true);
      } else if (status === 409 || status === 410) {
        this.gone.set(apiErrorMessage(err));
      } else if (status === 422) {
        this.gone.set('Ce lien de billet n’est pas valable. Scannez de nouveau le QR code du contrôleur.');
      }
    }
  }

  /** Rattache l'achat au compte connecté, puis ouvre la réservation. */
  protected async claim(): Promise<void> {
    this.claiming.set(true);
    try {
      const { booking_id } = await this.api.invoke(claimOnboardTicket, { body: { ticket_token: this.token() } });
      this.toast.success('Voyage ajouté à vos voyages.');
      await this.router.navigate(['/compte/reservations', booking_id]);
    } catch (err) {
      this.toast.error(apiErrorMessage(err));
      await this.refresh();
    } finally {
      this.claiming.set(false);
    }
  }
}
