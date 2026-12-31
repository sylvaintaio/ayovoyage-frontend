import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ReviewInput } from '../../../api/models';
import { StarRatingComponent } from '../star-rating/star-rating.component';

/** Note de 2 ou moins (globale, chauffeur ou contrôleur) : le serveur ouvre une réclamation. */
export const isUnhappy = (r: ReviewInput): boolean => Math.min(r.rating, r.driver ?? 5, r.controller ?? 5) <= 2;

/** Formulaire d'avis sur un voyage : note globale, critères, chauffeur et contrôleur. */
@Component({
  selector: 'bv-review-form',
  imports: [StarRatingComponent, FormsModule],
  templateUrl: './review-form.component.html',
  styleUrl: './review-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewFormComponent {
  readonly firstName = input.required<string>();
  readonly hasDriver = input(false);
  readonly hasController = input(false);
  readonly sending = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<ReviewInput>();

  protected readonly missing = signal(false);
  protected readonly rating = signal<number | null>(null);
  protected readonly punctuality = signal<number | null>(null);
  protected readonly comfort = signal<number | null>(null);
  protected readonly staff = signal<number | null>(null);
  protected readonly cleanliness = signal<number | null>(null);
  protected readonly driver = signal<number | null>(null);
  protected readonly controller = signal<number | null>(null);
  protected readonly comment = signal('');
  protected readonly crewComment = signal('');
  protected readonly consent = signal(true);

  protected send(): void {
    const rating = this.rating();
    this.missing.set(!rating);
    if (!rating) {
      return;
    }
    this.submitted.emit({
      rating,
      punctuality: this.punctuality() ?? undefined,
      comfort: this.comfort() ?? undefined,
      staff: this.staff() ?? undefined,
      cleanliness: this.cleanliness() ?? undefined,
      driver: this.driver() ?? undefined,
      controller: this.controller() ?? undefined,
      comment: this.comment().trim() || undefined,
      crew_comment: this.crewComment().trim() || undefined,
      publish_consent: this.consent(),
    });
  }
}
