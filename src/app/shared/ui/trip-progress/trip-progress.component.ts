import { DOCUMENT, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';

import { Api } from '../../../api/api';
import { getMyBookingTrip, getPublicTrip } from '../../../api/functions';
import { DepartureStop, PublicTrip, StopVisitView, TripProgress } from '../../../api/models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { ToastService } from '../../../core/notify/toast.service';
import { reloadOn } from '../../../shared/reload-on';

/** Délai entre deux mises à jour. Tout un car partage souvent la même adresse IP : ne pas descendre trop bas. */
export const TRIP_REFRESH_MS = 30_000;

const REASONS: Record<StopVisitView['reason'], string> = {
  planned: 'Arrêt prévu',
  police: 'Contrôle de police',
  breakdown: 'Panne',
  puncture: 'Crevaison',
  pause: 'Pause',
  dropoff: 'Descente d’un passager',
  pickup: 'Montée d’un passager',
  traffic: 'Embouteillage',
  other: 'Autre',
};

export interface TripEntry {
  id: string;
  stop?: DepartureStop;
  visit?: StopVisitView;
  reason?: string;
  /** Incident (contrôle, panne…), et non pause, descente ou montée d'un voyageur. */
  incident?: boolean;
  /** Arrêt dépassé sans s'y arrêter. */
  skipped?: boolean;
}

/** Arrêts normaux d'un voyage, à ne pas présenter comme des incidents. */
export const ROUTINE_STOPS: readonly string[] = ['pause', 'dropoff', 'pickup'];

const time = (iso: string) => new Date(iso).getTime();

/** Arrêts dans l'ordre réel du voyage (imprévus compris), puis ceux qui restent, dans l'ordre de la ligne. */
export function tripEntries(t: TripProgress): TripEntry[] {
  const planned: TripEntry[] = t.stops.map((stop) => ({
    id: 's' + stop.seq,
    stop,
    visit: t.visits.find((v) => v.seq === stop.seq),
  }));
  const unplanned: TripEntry[] = t.visits
    .filter((v) => v.seq == null)
    .map((visit) => ({ id: visit.id, visit, reason: REASONS[visit.reason], incident: !ROUTINE_STOPS.includes(visit.reason) }));
  const reached = [...planned, ...unplanned].filter((e) => e.visit);
  reached.sort((a, b) => time(a.visit!.arrived_at) - time(b.visit!.arrived_at));
  // Un arrêt dépassé reste à sa place, juste avant l'arrêt suivant réellement fait ; le premier, avant tout arrêt en route.
  const left = planned.filter((e) => !e.visit);
  const out: TripEntry[] = [];
  for (const e of reached) {
    const before = e.stop?.seq ?? 1;
    while (left.length && left[0].stop!.seq < before) {
      const s = left.shift()!;
      out.push({ ...s, skipped: s.stop!.seq > 0 });
    }
    out.push(e);
  }
  return [...out, ...left];
}

/** Le car est au terminus, ou le départ est annulé : plus rien à attendre. */
export function tripFinished(t: TripProgress): boolean {
  const last = t.stops.at(-1)?.seq;
  return (
    t.departure_status === 'arrived' ||
    t.departure_status === 'cancelled' ||
    (last != null && t.visits.some((v) => v.seq === last))
  );
}

/** Le voyageur est arrivé à son arrêt de descente (ou le car au terminus). */
export function tripAlighted(t: TripProgress): boolean {
  return t.departure_status === 'arrived' || t.visits.some((v) => v.seq != null && v.seq >= t.alighting_seq);
}

/**
 * Suivi du voyage, mis à jour tout seul : arrêts et départs déclarés par le contrôleur.
 * Voyageur connecté : `bookingId`. Lien partagé, sans compte : `token`.
 */
@Component({
  selector: 'bv-trip-progress',
  imports: [DatePipe],
  templateUrl: './trip-progress.component.html',
  styleUrl: './trip-progress.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripProgressComponent {
  private readonly api = inject(Api);
  private readonly document = inject(DOCUMENT);

  private readonly toast = inject(ToastService);

  readonly bookingId = input<string>();
  readonly token = input<string>();
  /** Le voyageur est arrivé : il peut donner son avis. */
  readonly arrived = output<void>();

  protected readonly trip = signal<TripProgress | null>(null);
  /** Trajet et compagnie, pour le lien partagé. */
  protected readonly shared = signal<PublicTrip | null>(null);
  /** Lien inconnu ou expiré : inutile de réessayer. */
  protected readonly gone = signal<string | null>(null);
  protected readonly loading = signal(false);
  /** Dernière mise à jour en échec (pas de réseau) : les dernières informations restent affichées. */
  protected readonly failed = signal(false);

  protected readonly entries = computed(() => {
    const t = this.trip();
    return t ? tripEntries(t) : [];
  });
  protected readonly finished = computed(() => {
    const t = this.trip();
    return !!t && tripFinished(t);
  });
  /** Arrêt en cours (prévu ou imprévu). */
  protected readonly current = computed(() => this.entries().filter((e) => e.visit && !e.visit.departed_at).at(-1));
  protected readonly next = computed(() => {
    const t = this.trip();
    const reached = Math.max(-1, ...(t?.visits ?? []).map((v) => v.seq ?? -1));
    return t?.stops.find((s) => s.seq > reached);
  });
  /** Fin prévue de la pause en cours à un arrêt de la ligne. */
  protected readonly pauseEnd = computed(() => {
    const c = this.current();
    return c?.stop?.pause_minutes && c.visit ? time(c.visit.arrived_at) + c.stop.pause_minutes * 60_000 : null;
  });
  protected readonly boarding = computed(() => this.trip()?.stops.find((s) => s.seq === this.trip()?.boarding_seq));
  protected readonly started = computed(() => {
    const t = this.trip();
    return !!t && (t.visits.length > 0 || t.departure_status === 'departed');
  });

  constructor() {
    reloadOn(
      () => this.bookingId() ?? this.token(),
      () => {
        this.trip.set(null);
        this.gone.set(null);
        return this.refresh();
      },
    );
    const tick = () => {
      if (!this.document.hidden && !this.finished() && !this.gone()) {
        void this.refresh();
      }
    };
    const timer = setInterval(tick, TRIP_REFRESH_MS);
    // Retour sur la page (téléphone rallumé) : à jour tout de suite.
    this.document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', tick);
    });
  }

  protected async refresh(): Promise<void> {
    const source = this.bookingId() ?? this.token();
    this.loading.set(true);
    try {
      const trip = await this.fetch();
      if (source === (this.bookingId() ?? this.token())) {
        this.trip.set(trip);
        this.failed.set(false);
        if (tripAlighted(trip)) {
          this.arrived.emit();
        }
      }
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (this.token() && (status === 404 || status === 410 || status === 422)) {
        this.gone.set(apiErrorMessage(err, 'Ce lien de suivi n’est pas valable.'));
      }
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Lien sans compte pour les proches : partage du téléphone, sinon copie. */
  protected async share(url: string): Promise<void> {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Suivi du voyage', text: 'Suivez mon car en direct :', url });
      } else {
        await navigator.clipboard.writeText(url);
        this.toast.success('Lien de suivi copié.');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        this.toast.error('Le partage a échoué. Lien : ' + url);
      }
    }
  }

  private async fetch(): Promise<TripProgress> {
    const id = this.bookingId();
    if (id) {
      return this.api.invoke(getMyBookingTrip, { id });
    }
    const trip = await this.api.invoke(getPublicTrip, { token: this.token() ?? '' });
    this.shared.set(trip);
    // Aucun voyageur en particulier : ni montée ni descente.
    return { ...trip, boarding_seq: -1, alighting_seq: Infinity, share_url: '' };
  }
}
