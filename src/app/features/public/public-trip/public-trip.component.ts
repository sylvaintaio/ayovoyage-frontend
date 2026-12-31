import { ChangeDetectionStrategy, Component, DestroyRef, inject, input } from '@angular/core';
import { Meta } from '@angular/platform-browser';

import { TripProgressComponent } from '../../../shared/ui/trip-progress/trip-progress.component';

/** Suivi d'un car par lien partagé, sans compte : pour les proches et les voyageurs sans téléphone enregistré. */
@Component({
  selector: 'bv-public-trip',
  imports: [TripProgressComponent],
  templateUrl: './public-trip.component.html',
  styleUrl: './public-trip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicTripComponent {
  readonly token = input.required<string>();

  constructor() {
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' }); // lien personnel
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}
