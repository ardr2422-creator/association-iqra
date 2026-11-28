/**
 * Règles communes aux recettes et dépenses (utilisable côté navigateur comme
 * côté serveur : aucune donnée, que des règles).
 */

/** Moyens de paiement. Mêmes valeurs que l'énumération `PaymentMethod` de la base. */
export const PAYMENT_METHODS = ["CARD", "TRANSFER", "DIRECT_DEBIT", "CHEQUE", "CASH"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Une recette arrive par virement, chèque, espèces ou prélèvement (la carte ne sert qu'aux dépenses). */
export const INCOME_METHODS = ["TRANSFER", "CHEQUE", "CASH", "DIRECT_DEBIT"] as const;

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  CHEQUE: "Chèque",
  CASH: "Espèces",
  TRANSFER: "Virement",
  CARD: "Carte",
  DIRECT_DEBIT: "Prélèvement",
};

/** Montant maximal d'un mouvement : 1 000 000 € (garde-fou contre les fautes de frappe). */
export const MAX_AMOUNT_CENTS = 100_000_000;

/** Nombre maximal de chèques sur un bordereau. */
export const MAX_SLIP_CHEQUES = 500;

/**
 * Lit un montant saisi (« 12 », « 12,5 », « 1 234,56 », « 12.50 € ») et le
 * renvoie en centimes ; `null` si ce n'est pas un montant.
 */
export function parseAmount(raw: string): number | null {
  const text = raw.replace(/[\s  €]/g, "").replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const [euros, cents = ""] = text.split(".");
  return Number(euros) * 100 + Number(cents.padEnd(2, "0"));
}

/** Centimes → texte d'un champ de saisie : 12350 → « 123,50 », 12000 → « 120 ». */
export function amountInputValue(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(euros) : `${euros},${String(rest).padStart(2, "0")}`;
}
