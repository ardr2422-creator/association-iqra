import "server-only";
import { addDays } from "@/lib/days";
import type { PaymentMethod } from "@/lib/payments";
import { DomainError } from "@/lib/services/errors";
import { issueReceipt, recordEntry, recordTransfer, type Tx } from "@/lib/services/money";

/*
 * Données de démonstration : montants inventés mais réalistes (remises de
 * chèques, subvention, frais bancaires, assurance, SNCF, dépôts d'espèces),
 * datés par rapport à aujourd'hui. Tout passe par les mêmes fonctions que la
 * saisie réelle.
 */

const BP = "acc_banque_postale";
const CM = "acc_credit_mutuel";
const CAISSE = "acc_caisse";
const DEMO_OPENING: Record<string, number> = { [BP]: 1_850_000, [CM]: 420_000, [CAISSE]: 35_000 };

type Entry = {
  day: number;
  type: "INCOME" | "EXPENSE";
  account: string;
  category: string;
  label: string;
  euros: number;
  method: PaymentMethod;
  cheques?: number;
  slip?: string;
  receipt?: string;
};

const E = (day: number, account: string, category: string, label: string, euros: number, method: PaymentMethod): Entry => ({ day, type: "EXPENSE", account, category, label, euros, method });
const R = (day: number, account: string, category: string, label: string, euros: number, method: PaymentMethod, extra: Partial<Entry> = {}): Entry => ({ day, type: "INCOME", account, category, label, euros, method, ...extra });
const remise = (day: number, account: string, category: string, label: string, euros: number, cheques: number, slip: string) => R(day, account, category, label, euros, "CHEQUE", { cheques, slip });

const ENTRIES: Entry[] = [
  // Rentrée : inscriptions remises par bordereau
  remise(-84, BP, "cours_arabe", "Inscriptions cours d'arabe", 1_920, 16, "0101"),
  remise(-83, BP, "cours_anglais", "Inscriptions cours d'anglais", 1_080, 9, "0102"),
  remise(-80, BP, "adhesions", "Adhésions de la rentrée", 690, 23, "0103"),
  R(-79, CAISSE, "adhesions", "Adhésions en espèces", 210, "CASH"),
  remise(-70, BP, "soutien_scolaire", "Soutien scolaire, 1er trimestre", 1_125, 15, "0104"),
  R(-65, BP, "subvention_mairie", "Subvention de la mairie", 10_690, "TRANSFER"),
  R(-60, CM, "dons", "Don, M. et Mme Roussel", 150, "TRANSFER", { receipt: "M. et Mme Roussel" }),
  remise(-52, BP, "cours_arabe", "Cours d'arabe, 2e versement", 1_440, 12, "0105"),
  R(-45, CAISSE, "sorties", "Participation sortie au musée", 325, "CASH"),
  remise(-38, CM, "cours_anglais", "Cours d'anglais, 2e versement", 720, 6, "0106"),
  remise(-22, BP, "cours_arabe", "Cours d'arabe, 3e versement", 1_200, 10, "0107"),
  R(-18, CAISSE, "dons", "Recette de la kermesse", 412.5, "CASH"),
  remise(-9, BP, "soutien_scolaire", "Soutien scolaire, 2e trimestre", 975, 13, "0108"),
  remise(-4, CM, "cours_anglais", "Cours d'anglais, 3e versement", 540, 5, "0109"),
  // Dépenses courantes
  E(-86, BP, "assurance", "Assurance annuelle MAIF", 57.67, "DIRECT_DEBIT"),
  E(-82, BP, "fournitures", "Cahiers et manuels d'arabe", 486.3, "CARD"),
  E(-75, BP, "loyer", "Location de la salle, septembre", 450, "TRANSFER"),
  E(-74, CM, "frais_bancaires", "Frais de tenue de compte", 9.58, "DIRECT_DEBIT"),
  E(-68, BP, "transports", "Abonnement SNCF, intervenante", 79, "DIRECT_DEBIT"),
  E(-62, BP, "telephone", "Forfait téléphone et internet", 29.99, "DIRECT_DEBIT"),
  E(-58, BP, "intervenants", "Intervenante cours d'anglais", 600, "TRANSFER"),
  E(-46, CAISSE, "sorties_depenses", "Entrées au musée", 296, "CASH"),
  E(-45, BP, "loyer", "Location de la salle, octobre", 450, "TRANSFER"),
  E(-44, CM, "frais_bancaires", "Frais de tenue de compte", 9.58, "DIRECT_DEBIT"),
  E(-38, BP, "transports", "Abonnement SNCF, intervenante", 79, "DIRECT_DEBIT"),
  E(-35, BP, "bureau", "Cartouches d'encre et papier", 64.9, "CARD"),
  E(-32, BP, "telephone", "Forfait téléphone et internet", 29.99, "DIRECT_DEBIT"),
  E(-28, BP, "intervenants", "Intervenante cours d'anglais", 600, "TRANSFER"),
  E(-20, BP, "voyages", "Acompte séjour Tunisie", 2_400, "TRANSFER"),
  E(-15, BP, "loyer", "Location de la salle, novembre", 450, "TRANSFER"),
  E(-14, CM, "frais_bancaires", "Frais de tenue de compte", 9.58, "DIRECT_DEBIT"),
  E(-8, BP, "transports", "Abonnement SNCF, intervenante", 79, "DIRECT_DEBIT"),
  E(-6, CAISSE, "fournitures", "Goûter des enfants", 38.4, "CASH"),
  E(-2, BP, "telephone", "Forfait téléphone et internet", 29.99, "DIRECT_DEBIT"),
];

const TRANSFERS = [
  { day: -76, from: CAISSE, to: BP, euros: 180, label: "Dépôt d'espèces à la banque" },
  { day: -40, from: BP, to: CM, euros: 1_000, label: "Virement vers le Crédit Mutuel" },
  { day: -17, from: CAISSE, to: BP, euros: 400, label: "Dépôt d'espèces à la banque" },
];

/** Remplit une application vide avec les données de démonstration. */
export async function loadDemoData(tx: Tx, today: string): Promise<void> {
  const [transactions, transfers] = await Promise.all([tx.transaction.count(), tx.transfer.count()]);
  if (transactions + transfers > 0) throw new DomainError("DEMO_NOT_EMPTY");

  const accounts = await tx.account.findMany({ where: { archivedAt: null }, select: { id: true, openingBalanceCents: true } });
  const known = new Set(accounts.map((account) => account.id));
  const pickAccount = (id: string) => (known.has(id) ? id : accounts[0]?.id);
  if (!accounts.length) throw new DomainError("ACCOUNT_UNAVAILABLE");

  const categories = await tx.category.findMany({ where: { archivedAt: null }, select: { id: true, type: true } });
  const pickCategory = (key: string, type: "INCOME" | "EXPENSE") => {
    const found = categories.find((category) => category.id === `cat_defaut_${key}` && category.type === type);
    const fallback = categories.find((category) => category.type === type);
    if (!found && !fallback) throw new DomainError("CATEGORY_UNAVAILABLE");
    return (found ?? fallback!).id;
  };

  type Step = { day: number; run: () => Promise<void> };
  const steps: Step[] = [
    ...ENTRIES.map((entry) => ({
      day: entry.day,
      run: async () => {
        const { transactionId } = await recordEntry(
          tx,
          {
            type: entry.type,
            day: addDays(today, entry.day),
            accountId: pickAccount(entry.account),
            categoryId: pickCategory(entry.category, entry.type),
            label: entry.label,
            amountCents: Math.round(entry.euros * 100),
            method: entry.method,
            chequeNumber: null,
            bank: null,
            chequeCount: entry.cheques ?? null,
            slipNumber: entry.slip ?? null,
            notes: null,
          },
          today,
        );
        if (entry.receipt) await issueReceipt(tx, transactionId, { name: entry.receipt, address: null }, addDays(today, entry.day));
      },
    })),
    ...TRANSFERS.map((transfer) => ({
      day: transfer.day,
      run: async () => {
        await recordTransfer(
          tx,
          { day: addDays(today, transfer.day), fromAccountId: pickAccount(transfer.from), toAccountId: pickAccount(transfer.to), amountCents: Math.round(transfer.euros * 100), label: transfer.label, notes: null },
          today,
        );
      },
    })),
  ];
  for (const step of steps.sort((a, b) => a.day - b.day)) await step.run();

  for (const account of accounts) {
    if (account.openingBalanceCents === 0 && DEMO_OPENING[account.id]) {
      await tx.account.update({ where: { id: account.id }, data: { openingBalanceCents: DEMO_OPENING[account.id] } });
    }
  }
  await tx.settings.upsert({ where: { id: 1 }, create: { id: 1, demoMode: true }, update: { demoMode: true } });
}

/**
 * Fin de la démonstration : efface tous les mouvements, virements et reçus, et
 * remet la numérotation des reçus à zéro. Les catégories, les comptes et les
 * informations de l'association sont conservés. Refusé hors démonstration.
 */
export async function clearDemoData(tx: Tx): Promise<void> {
  const settings = await tx.settings.findUnique({ where: { id: 1 }, select: { demoMode: true } });
  if (!settings?.demoMode) throw new DomainError("DEMO_NOT_ACTIVE");

  await tx.receipt.deleteMany();
  await tx.installment.deleteMany();
  await tx.paymentPlan.deleteMany();
  await tx.transaction.deleteMany();
  await tx.transfer.deleteMany();
  await tx.member.deleteMany();
  await tx.receiptCounter.deleteMany();
  for (const [id, cents] of Object.entries(DEMO_OPENING)) {
    await tx.account.updateMany({ where: { id, openingBalanceCents: cents }, data: { openingBalanceCents: 0 } });
  }
  await tx.settings.update({ where: { id: 1 }, data: { demoMode: false } });
}
