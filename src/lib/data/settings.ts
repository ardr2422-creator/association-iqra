import "server-only";
import { requireUser } from "@/lib/auth/dal";
import { getDb } from "@/lib/db";
import type { SettingsView } from "@/lib/views";

/** Les paramètres de l'association et ses comptes (valeurs par défaut tant que rien n'a été enregistré). */
export async function getSettings(): Promise<SettingsView> {
  await requireUser();
  const db = getDb();
  const [row, accounts, transactions, transfers] = await Promise.all([
    db.settings.findUnique({ where: { id: 1 } }),
    db.account.findMany({ where: { archivedAt: null }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true, openingBalanceCents: true } }),
    db.transaction.count(),
    db.transfer.count(),
  ]);

  return {
    associationName: row?.associationName ?? "Association Ikra",
    address: row?.address ?? null,
    postalCode: row?.postalCode ?? null,
    city: row?.city ?? null,
    email: row?.email ?? null,
    phone: row?.phone ?? null,
    rna: row?.rna ?? null,
    treasurerName: row?.treasurerName ?? null,
    accounts,
    demoMode: row?.demoMode ?? false,
    empty: transactions === 0 && transfers === 0,
  };
}

/** Vrai tant que la base contient les données de démonstration (bandeau d'avertissement). */
export async function isDemoMode(): Promise<boolean> {
  await requireUser();
  const row = await getDb().settings.findUnique({ where: { id: 1 }, select: { demoMode: true } });
  return row?.demoMode ?? false;
}
