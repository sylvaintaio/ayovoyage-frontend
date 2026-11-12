import { effect, untracked } from '@angular/core';

/**
 * Recharge les données quand le paramètre de la page change (identifiant, filtre…), et seulement là.
 * Le chargement lui-même n'est pas suivi : il peut lire et modifier l'état de la page sans relancer
 * un appel à chaque réponse (boucle de requêtes, refusées ensuite par le serveur : HTTP 429).
 * À appeler dans un constructeur ou une initialisation de champ (contexte d'injection).
 */
export function reloadOn<T>(source: () => T, load: (value: T) => unknown): void {
  effect(() => {
    const value = source();
    untracked(() => void load(value));
  });
}
