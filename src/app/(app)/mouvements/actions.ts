"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { MAX_SLIP_CHEQUES, PAYMENT_METHODS } from "@/lib/payments";
import {
  cancelTransaction as cancelTransactionInTx,
  cancelTransfer as cancelTransferInTx,
  issueReceipt,
  recordEntry,
  recordTransfer,
} from "@/lib/services/money";
import { runMoney } from "@/lib/services/run";
import {
  amountSchema,
  daySchema,
  fieldErrorsOf,
  idSchema,
  INVALID_FORM,
  optionalLine,
  optionalText,
  requiredLine,
  type ActionResult,
} from "@/lib/validation";
import type { ReceiptRef } from "@/lib/views";

/*
 * Saisies. Sécurité : session, validation zod de tout ce qui vient du
 * navigateur, puis écriture dans une transaction verrouillée (`runMoney`).
 */

const entrySchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  day: daySchema,
  accountId: idSchema,
  categoryId: idSchema,
  label: requiredLine(80, { required: "Indiquez un libellé (ex. « Assurance MAIF »)." }),
  amount: amountSchema,
  method: z.enum(PAYMENT_METHODS),
  notes: optionalText(500),
});

/** Enregistre une recette ou une dépense. */
export async function createEntry(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID_FORM, fieldErrors: fieldErrorsOf(parsed.error) };
  const { amount, ...data } = parsed.data;
  return runMoney("saisies", async (tx, today) => {
    await recordEntry(tx, { ...data, amountCents: amount, chequeNumber: null, bank: null, chequeCount: null, slipNumber: null }, today);
    return {};
  });
}

const slipSchema = z.object({
  day: daySchema,
  accountId: idSchema,
  categoryId: idSchema,
  label: optionalLine(80),
  amount: amountSchema,
  chequeCount: z
    .union([z.number(), z.string()])
    .transform((value) => (typeof value === "string" ? Number(value.trim() || NaN) : value))
    .pipe(z.number({ error: "Indiquez le nombre de chèques." }).int("Nombre entier, s'il vous plaît.").min(1, "Au moins un chèque.").max(MAX_SLIP_CHEQUES, "Trop de chèques pour un bordereau.")),
  slipNumber: optionalLine(30),
});

/** Enregistre une remise de chèques (un bordereau = une seule ligne). */
export async function createChequeSlip(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = slipSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID_FORM, fieldErrors: fieldErrorsOf(parsed.error) };
  const { amount, label, chequeCount, slipNumber, ...data } = parsed.data;
  return runMoney("saisies", async (tx, today) => {
    await recordEntry(
      tx,
      {
        ...data,
        type: "INCOME",
        label: label ?? `Remise de ${chequeCount} chèque${chequeCount > 1 ? "s" : ""}`,
        amountCents: amount,
        method: "CHEQUE",
        chequeNumber: null,
        bank: null,
        chequeCount,
        slipNumber,
        notes: null,
      },
      today,
    );
    return {};
  });
}

const transferSchema = z.object({
  day: daySchema,
  fromAccountId: idSchema,
  toAccountId: idSchema,
  amount: amountSchema,
  label: optionalLine(80),
});

/** Enregistre un virement entre deux comptes de l'association. */
export async function createTransfer(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID_FORM, fieldErrors: fieldErrorsOf(parsed.error) };
  const { amount, label, ...data } = parsed.data;
  return runMoney("saisies", async (tx, today) => {
    await recordTransfer(tx, { ...data, amountCents: amount, label: label ?? "Virement entre comptes", notes: null }, today);
    return {};
  });
}

const cancelSchema = z.object({ kind: z.enum(["entry", "transfer"]), id: idSchema });

/** Annule un mouvement : il reste visible (barré) mais sort des totaux. Rien n'est effacé. */
export async function cancelMovement(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Ce mouvement n'existe plus. Rechargez la page." };
  const { kind, id } = parsed.data;
  return runMoney("saisies", async (tx) => {
    if (kind === "entry") await cancelTransactionInTx(tx, id);
    else await cancelTransferInTx(tx, id);
    return {};
  });
}

const receiptSchema = z.object({
  id: idSchema,
  payerName: requiredLine(80, { required: "Indiquez le nom de la personne qui a payé." }),
  payerAddress: optionalText(200),
});

/** Fait le reçu d'une recette (don, cotisation…), à la demande. */
export async function createReceipt(input: unknown): Promise<ActionResult<{ receipt: ReceiptRef }>> {
  await requireUser();
  const parsed = receiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID_FORM, fieldErrors: fieldErrorsOf(parsed.error) };
  const { id, payerName, payerAddress } = parsed.data;
  return runMoney("reçus", async (tx, today) => ({
    receipt: await issueReceipt(tx, id, { name: payerName, address: payerAddress }, today),
  }));
}
