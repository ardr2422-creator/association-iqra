/**
 * Refus « métier » : la demande est bien formée mais ne peut pas être
 * appliquée (compte archivé, reçu déjà fait…). Lancée dans une transaction,
 * l'erreur annule tout ce qui a été écrit.
 */
export const DOMAIN_MESSAGES = {
  CATEGORY_UNAVAILABLE: "Cette catégorie n'est plus disponible. Choisissez-en une autre.",
  ACCOUNT_UNAVAILABLE: "Ce compte n'est plus disponible. Choisissez-en un autre.",
  SAME_ACCOUNT: "Choisissez deux comptes différents.",
  CARD_FOR_EXPENSE: "La carte ne sert qu'aux dépenses.",
  FUTURE_DAY: "La date ne peut pas être dans le futur.",
  TRANSACTION_GONE: "Ce mouvement n'existe plus. Rechargez la page.",
  ALREADY_CANCELLED: "Ce mouvement est déjà annulé.",
  RECEIPT_ONLY_INCOME: "Un reçu ne se fait que pour une recette.",
  RECEIPT_EXISTS: "Ce mouvement a déjà son reçu.",
  DEMO_NOT_EMPTY: "Les données de démonstration ne peuvent être chargées que dans une application vide.",
  DEMO_NOT_ACTIVE: "La démonstration n'est pas en cours.",
} as const;

export type DomainErrorCode = keyof typeof DOMAIN_MESSAGES;

export class DomainError extends Error {
  constructor(readonly code: DomainErrorCode) {
    super(DOMAIN_MESSAGES[code]);
    this.name = "DomainError";
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
