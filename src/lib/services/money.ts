import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { amountInWords } from "@/lib/amount-words";
import { toDbDay, yearOf } from "@/lib/days";
import { METHOD_LABELS, type PaymentMethod } from "@/lib/payments";
import { DomainError } from "@/lib/services/errors";
import type { ReceiptRef, ReceiptSnapshot } from "@/lib/views";

/*
 * Écritures comptables. Ces fonctions ne vérifient PAS la session : elles sont
 * appelées par les actions serveur, après `requireUser()` et la validation
 * zod, à l'intérieur d'une transaction Prisma (`runMoney`). Une `DomainError`
 * annule tout. Aucune valeur n'est collée dans du SQL.
 */

export type Tx = Prisma.TransactionClient;

export const RECEIPT_NOTICE = "Ce reçu atteste du paiement et ne vaut pas reçu fiscal.";

/** Une seule écriture comptable à la fois (double clic, deux onglets). */
export async function lockMoney(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('iqra:money'))`;
}

/** « Chèque n° 1234567 · Banque Postale », « Remise de 5 chèques · bordereau 0042 », « Espèces »… */
export function methodDetail(input: {
  method: PaymentMethod;
  chequeNumber: string | null;
  bank: string | null;
  chequeCount?: number | null;
  slipNumber?: string | null;
}): string {
  if (input.method !== "CHEQUE") return METHOD_LABELS[input.method];
  if (input.chequeCount) {
    return [`Remise de ${input.chequeCount} chèque${input.chequeCount > 1 ? "s" : ""}`, input.slipNumber ? `bordereau ${input.slipNumber}` : null]
      .filter(Boolean)
      .join(" · ");
  }
  return ["Chèque" + (input.chequeNumber ? ` n° ${input.chequeNumber}` : ""), input.bank].filter(Boolean).join(" · ");
}

async function requireCategory(tx: Tx, id: string, type: "INCOME" | "EXPENSE") {
  const category = await tx.category.findUnique({ where: { id }, select: { name: true, type: true, archivedAt: true } });
  if (!category || category.type !== type || category.archivedAt) throw new DomainError("CATEGORY_UNAVAILABLE");
  return category;
}

async function requireAccount(tx: Tx, id: string) {
  const account = await tx.account.findUnique({ where: { id }, select: { archivedAt: true } });
  if (!account || account.archivedAt) throw new DomainError("ACCOUNT_UNAVAILABLE");
}

export type EntryInput = {
  type: "INCOME" | "EXPENSE";
  day: string;
  accountId: string;
  categoryId: string;
  label: string;
  amountCents: number;
  method: PaymentMethod;
  chequeNumber: string | null;
  bank: string | null;
  /** Remise de chèques : nombre de chèques et n° du bordereau. */
  chequeCount: number | null;
  slipNumber: string | null;
  notes: string | null;
};

/** Enregistre une recette ou une dépense (dont une remise de chèques par bordereau). */
export async function recordEntry(tx: Tx, input: EntryInput, today: string): Promise<{ transactionId: string }> {
  await requireCategory(tx, input.categoryId, input.type);
  await requireAccount(tx, input.accountId);
  if (input.day > today) throw new DomainError("FUTURE_DAY");
  if (input.method === "CARD" && input.type === "INCOME") throw new DomainError("CARD_FOR_EXPENSE");
  const cheque = input.method === "CHEQUE";
  const transaction = await tx.transaction.create({
    data: {
      date: toDbDay(input.day),
      type: input.type,
      accountId: input.accountId,
      categoryId: input.categoryId,
      label: input.label,
      amountCents: input.amountCents,
      method: input.method,
      chequeNumber: cheque && !input.chequeCount ? input.chequeNumber : null,
      bank: cheque && !input.chequeCount ? input.bank : null,
      chequeCount: cheque ? input.chequeCount : null,
      slipNumber: cheque && input.chequeCount ? input.slipNumber : null,
      notes: input.notes,
    },
    select: { id: true },
  });
  return { transactionId: transaction.id };
}

export type TransferInput = {
  day: string;
  fromAccountId: string;
  toAccountId: string;
  amountCents: number;
  label: string;
  notes: string | null;
};

/** Virement entre deux comptes de l'association (ni recette, ni dépense). */
export async function recordTransfer(tx: Tx, input: TransferInput, today: string): Promise<{ transferId: string }> {
  if (input.fromAccountId === input.toAccountId) throw new DomainError("SAME_ACCOUNT");
  await requireAccount(tx, input.fromAccountId);
  await requireAccount(tx, input.toAccountId);
  if (input.day > today) throw new DomainError("FUTURE_DAY");
  const transfer = await tx.transfer.create({
    data: {
      date: toDbDay(input.day),
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amountCents: input.amountCents,
      label: input.label,
      notes: input.notes,
    },
    select: { id: true },
  });
  return { transferId: transfer.id };
}

/** Annule une recette ou une dépense : elle reste visible (barrée) mais sort des totaux. */
export async function cancelTransaction(tx: Tx, transactionId: string): Promise<void> {
  const row = await tx.transaction.findUnique({ where: { id: transactionId }, select: { status: true } });
  if (!row) throw new DomainError("TRANSACTION_GONE");
  if (row.status === "CANCELLED") throw new DomainError("ALREADY_CANCELLED");
  await tx.transaction.update({ where: { id: transactionId }, data: { status: "CANCELLED" } });
}

/** Annule un virement entre comptes. */
export async function cancelTransfer(tx: Tx, transferId: string): Promise<void> {
  const row = await tx.transfer.findUnique({ where: { id: transferId }, select: { status: true } });
  if (!row) throw new DomainError("TRANSACTION_GONE");
  if (row.status === "CANCELLED") throw new DomainError("ALREADY_CANCELLED");
  await tx.transfer.update({ where: { id: transferId }, data: { status: "CANCELLED" } });
}

type SettingsRow = {
  associationName: string;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  email: string | null;
  phone: string | null;
  rna: string | null;
  treasurerName: string | null;
};

export function buildReceiptSnapshot(input: {
  settings: SettingsRow | null;
  payer: { name: string; address: string | null };
  designation: string;
  paidDay: string;
  amountCents: number;
  methodLabel: string;
}): ReceiptSnapshot {
  const settings = input.settings;
  const cityLine = [settings?.postalCode, settings?.city].filter(Boolean).join(" ");
  return {
    version: 1,
    association: {
      name: settings?.associationName || "Association Ikra",
      addressLines: [...(settings?.address?.split("\n") ?? []), cityLine].filter(Boolean),
      email: settings?.email ?? null,
      phone: settings?.phone ?? null,
      rna: settings?.rna ?? null,
      treasurerName: settings?.treasurerName ?? null,
    },
    payer: input.payer,
    designation: input.designation,
    paidDay: input.paidDay,
    amountCents: input.amountCents,
    amountWords: amountInWords(input.amountCents),
    methodLabel: input.methodLabel,
    schedule: null,
    notice: RECEIPT_NOTICE,
  };
}

/** Numéro suivant de l'année (« 2026-0001 »…), sans trou : l'incrément est annulé avec la transaction. */
async function nextReceiptNumber(tx: Tx, year: number): Promise<{ sequence: number; number: string }> {
  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "receipt_counters" ("year", "last") VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE SET "last" = "receipt_counters"."last" + 1
    RETURNING "last"`;
  const sequence = Number(rows[0].last);
  return { sequence, number: `${year}-${String(sequence).padStart(4, "0")}` };
}

/** Fait le reçu d'une recette, à la demande (don, cotisation…). */
export async function issueReceipt(
  tx: Tx,
  transactionId: string,
  payer: { name: string; address: string | null },
  issuedDay: string,
): Promise<ReceiptRef> {
  const transaction = await tx.transaction.findUnique({
    where: { id: transactionId },
    select: {
      type: true,
      status: true,
      date: true,
      label: true,
      amountCents: true,
      method: true,
      chequeNumber: true,
      bank: true,
      chequeCount: true,
      slipNumber: true,
      category: { select: { name: true } },
      receipt: { select: { id: true } },
    },
  });
  if (!transaction || transaction.status === "CANCELLED") throw new DomainError("TRANSACTION_GONE");
  if (transaction.type !== "INCOME") throw new DomainError("RECEIPT_ONLY_INCOME");
  if (transaction.receipt) throw new DomainError("RECEIPT_EXISTS");

  const settings = await tx.settings.findUnique({ where: { id: 1 } });
  const snapshot = buildReceiptSnapshot({
    settings,
    payer,
    designation: transaction.label === transaction.category.name ? transaction.label : `${transaction.category.name} · ${transaction.label}`,
    paidDay: transaction.date.toISOString().slice(0, 10),
    amountCents: transaction.amountCents,
    methodLabel: methodDetail(transaction),
  });
  const year = yearOf(issuedDay);
  const { sequence, number } = await nextReceiptNumber(tx, year);
  return tx.receipt.create({
    data: {
      number,
      year,
      sequence,
      transactionId,
      issuedOn: toDbDay(issuedDay),
      payerName: payer.name,
      payerAddress: payer.address,
      snapshot,
    },
    select: { id: true, number: true },
  });
}
