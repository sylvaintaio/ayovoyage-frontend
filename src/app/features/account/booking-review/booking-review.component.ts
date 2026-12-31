import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';

import { Api } from '../../../api/api';
import { getMyBookingReview, submitMyBookingReview } from '../../../api/functions';
import { BookingReview, ReviewInput } from '../../../api/models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { reloadOn } from '../../../shared/reload-on';
import { ReviewFormComponent, isUnhappy } from '../../../shared/ui/review-form/review-form.component';

/** Avis du voyageur depuis sa réservation, dès qu'il est arrivé. N'affiche rien avant. */
@Component({
  selector: 'bv-booking-review',
  imports: [ReviewFormComponent],
  templateUrl: './booking-review.component.html',
  styleUrl: './booking-review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookingReviewComponent {
  private readonly api = inject(Api);

  readonly bookingId = input.required<string>();
  /** Passe à vrai quand le suivi montre l'arrivée : la question est reposée au serveur. */
  readonly arrived = input(false);

  protected readonly state = signal<BookingReview | null>(null);
  protected readonly open = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly unhappy = signal(false);

  constructor() {
    reloadOn(
      () => [this.bookingId(), this.arrived()] as const,
      ([id]) => this.load(id),
    );
  }

  private async load(id: string): Promise<void> {
    try {
      this.state.set(await this.api.invoke(getMyBookingReview, { id }));
    } catch {
      this.state.set(null); // facultatif : la page reste utilisable
    }
  }

  protected async send(body: ReviewInput): Promise<void> {
    this.sending.set(true);
    this.error.set(null);
    try {
      await this.api.invoke(submitMyBookingReview, { id: this.bookingId(), body });
      this.unhappy.set(isUnhappy(body));
      this.state.update((s) => s && { ...s, allowed: false, reviewed: true });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }
}
