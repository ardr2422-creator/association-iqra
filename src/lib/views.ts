/**
 * Formes des données envoyées aux pages (types seulement). Les jours sont des
 * chaînes « AAAA-MM-JJ », les montants des centimes entiers.
 */
import type { PaymentMethod } from "@/lib/payments";

export type ReceiptRef = { id: string; number: string };

/** Un compte de l'association et son solde. */
export type AccountView = {
  id: string;
  name: string;
  kind: "BANK" | "CASH";
  openingBalanceCents: number;
  balanceCents: number;
};

/** Une ligne du journal : recette, dépense ou virement entre comptes. */
export type MovementView = {
  kind: "entry" | "transfer";
  id: string;
  day: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  label: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  accountId: string;
  accountName: string;
  /** Virement : compte qui reçoit. */
  toAccountId: string | null;
  toAccountName: string | null;
  method: PaymentMethod | null;
  /** « Remise de 5 chèques · bordereau 0042 », « Carte »… */
  methodLabel: string;
  amountCents: number;
  cancelled: boolean;
  notes: string | null;
  receipt: ReceiptRef | null;
};

export type Totals = { incomeCents: number; expenseCents: number };

export type OverviewData = {
  today: string;
  accounts: AccountView[];
  totalCents: number;
  month: Totals;
  year: Totals;
  recent: MovementView[];
  /** Aucun mouvement saisi : on propose de commencer. */
  empty: boolean;
};

/** Bilan intérieur : une ligne par mois, par compte. */
export type MonthRow = {
  month: string; // « 2026-01 »
  byAccount: Record<string, Totals>;
  totals: Totals;
};

export type AnnualReport = {
  year: number;
  accounts: { id: string; name: string }[];
  months: MonthRow[];
  byAccount: Record<string, Totals>;
  totals: Totals;
  /** Dépenses et recettes par catégorie : total de l'année et mois par mois. */
  categories: { id: string; name: string; color: string; type: "INCOME" | "EXPENSE"; months: number[]; totalCents: number }[];
  transfers: { day: string; label: string; from: string; to: string; amountCents: number }[];
};

/** Compte de résultat (compta « extérieure »). */
export type ResultStatement = {
  year: number;
  associationName: string;
  groups: { code: string; label: string; type: "INCOME" | "EXPENSE"; totalCents: number; lines: { id: string; label: string; amountCents: number }[] }[];
  chargesCents: number;
  produitsCents: number;
};

export type ReceiptListItem = {
  id: string;
  number: string;
  issuedDay: string;
  payerName: string;
  memberId: string | null;
  designation: string;
  amountCents: number;
  cancelled: boolean;
};

/** Une ligne d'échéancier sur les anciens reçus (paiements en plusieurs fois). */
export type ReceiptScheduleLine = {
  number: number;
  amountCents: number;
  day: string;
  status: "PLANNED" | "CASHED" | "REJECTED";
  method: PaymentMethod;
};

/** Tout ce qui est imprimé sur un reçu, figé au moment de l'émission. */
export type ReceiptSnapshot = {
  version: 1;
  association: {
    name: string;
    addressLines: string[];
    email: string | null;
    phone: string | null;
    rna: string | null;
    treasurerName: string | null;
  };
  payer: { name: string; address: string | null };
  designation: string;
  paidDay: string;
  amountCents: number;
  amountWords: string;
  methodLabel: string;
  schedule: ReceiptScheduleLine[] | null;
  notice: string;
};

export type ReceiptDocument = {
  id: string;
  number: string;
  issuedDay: string;
  cancelled: boolean;
  snapshot: ReceiptSnapshot;
};

export type SettingsView = {
  associationName: string;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  email: string | null;
  phone: string | null;
  rna: string | null;
  treasurerName: string | null;
  accounts: { id: string; name: string; kind: "BANK" | "CASH"; openingBalanceCents: number }[];
  demoMode: boolean;
  /** Vrai si aucun mouvement n'existe : les données de démonstration peuvent être chargées. */
  empty: boolean;
};
