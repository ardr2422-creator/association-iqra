/** Adresses internes de l'application, à un seul endroit. */

/** Le reçu en PDF (s'ouvre dans un nouvel onglet). */
export function receiptPdfHref(receiptId: string): string {
  return `/recus/${receiptId}/pdf`;
}

export type EntryKind = "depense" | "recette" | "remise" | "virement";

/** Ouvre la saisie, sur le bon onglet. */
export function newEntryHref(kind: EntryKind = "depense"): string {
  return `/nouveau?type=${kind}`;
}

/** Le journal d'un mois (« 2026-11 »). */
export function movementsHref(month?: string): string {
  return month ? `/mouvements?mois=${month}` : "/mouvements";
}

/** Les bilans d'une année. */
export function reportsHref(view: "interieur" | "resultat" = "interieur", year?: number): string {
  return `/bilans?vue=${view}${year ? `&annee=${year}` : ""}`;
}
