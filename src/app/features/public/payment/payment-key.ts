const storageKey = (bookingId: string) => `bv-pay-${bookingId}`;

/**
 * Clé d'idempotence d'un paiement : la même tant que la demande est identique (double appui, retour en arrière,
 * coupure réseau), une nouvelle si le voyageur change de moyen de paiement ou de numéro.
 */
export function paymentKey(bookingId: string, request: string[]): string {
  const signature = request.join('|');
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(bookingId)) ?? 'null') as { signature?: string; key?: string } | null;
    if (saved?.key && saved.signature === signature) {
      return saved.key;
    }
  } catch {
    // ancienne valeur illisible : remplacée
  }
  const key = crypto.randomUUID();
  sessionStorage.setItem(storageKey(bookingId), JSON.stringify({ signature, key }));
  return key;
}

/** Paiement refusé ou annulé : le prochain essai est une nouvelle demande. */
export function forgetPaymentKey(bookingId: string): void {
  sessionStorage.removeItem(storageKey(bookingId));
}
