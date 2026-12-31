import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../../../api/api';
import { getReviewInvitation, submitReview } from '../../../api/functions';
import { Invitation, ReviewInput } from '../../../api/models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { ReviewFormComponent, isUnhappy } from '../../../shared/ui/review-form/review-form.component';
import { StateComponent } from '../../../shared/ui/state/state.component';
import { reloadOn } from '../../../shared/reload-on';

/** Avis sur un voyage, depuis le lien personnel reçu après l'arrivée (sans connexion). */
@Component({
  selector: 'bv-review',
  imports: [StateComponent, ReviewFormComponent, RouterLink, DatePipe],
  templateUrl: './review.component.html',
  styleUrl: './review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewComponent {
  private readonly api = inject(Api);

  readonly token = input.required<string>();

  protected readonly invitation = signal<Invitation | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly done = signal(false);

  /** Une mauvaise note ouvre une réclamation : le service client rappelle. */
  protected readonly unhappy = signal(false);

  constructor() {
    reloadOn(
      () => this.token(),
      (v) => this.load(v),
    );
  }

  protected async load(token: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.invitation.set(await this.api.invoke(getReviewInvitation, { token }));
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Ce lien n’est pas valable.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async send(body: ReviewInput): Promise<void> {
    this.sending.set(true);
    this.sendError.set(null);
    try {
      await this.api.invoke(submitReview, { token: this.token(), body });
      this.unhappy.set(isUnhappy(body));
      this.done.set(true);
    } catch (err) {
      this.sendError.set(apiErrorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }
}
