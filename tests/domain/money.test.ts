/*
 * Tests des règles comptables, directement sur une base Postgres locale
 * (sans navigateur) : `npm run test:domain`.
 *
 *   E2E_DATABASE_URL  base de test, migrations appliquées (défaut : iqra_dev en local)
 *
 * ATTENTION : ces tests vident les tables métier de la base indiquée.
 */
import assert from "node:assert/strict";
import { amountInWords } from "../../src/lib/amount-words";
import { addMonths, daysBetween, isIsoDay, monthBounds } from "../../src/lib/days";
import { parseAmount } from "../../src/lib/payments";
import { amountSchema, daySchema, optionalLine, optionalText, requiredLine } from "../../src/lib/validation";

process.env.DATABASE_URL = process.env.E2E_DATABASE_URL || "postgresql://iqra:iqra@localhost:5432/iqra_dev";
if (!/localhost|127\.0\.0\.1|iqra-db\.test/.test(process.env.DATABASE_URL)) {
  throw new Error("Ces tests vident la base : ils ne tournent que sur une base locale.");
}

let passed = 0;
const failures: string[] = [];
async function check(name: string, run: () => void | Promise<void>) {
  try {
    await run();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message.split("\n")[0] : error}`);
  }
}

async function main() {
  const { getDb } = await import("../../src/lib/db");
  const money = await import("../../src/lib/services/money");
  const demo = await import("../../src/lib/services/demo");
  const { DomainError } = await import("../../src/lib/services/errors");
  const db = getDb();
  const TODAY = "2026-11-23";
  const BP = "acc_banque_postale", CM = "acc_credit_mutuel", CAISSE = "acc_caisse";

  const wipe = async () => {
    await db.receipt.deleteMany();
    await db.installment.deleteMany();
    await db.paymentPlan.deleteMany();
    await db.transaction.deleteMany();
    await db.transfer.deleteMany();
    await db.member.deleteMany();
    await db.receiptCounter.deleteMany();
    await db.settings.deleteMany();
    await db.account.updateMany({ data: { openingBalanceCents: 0, archivedAt: null } });
  };
  const inTx = <T>(work: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<T>) =>
    db.$transaction(async (tx) => {
      await money.lockMoney(tx);
      return work(tx);
    }, { timeout: 60_000 });
  const refuses = async (code: string, work: () => Promise<unknown>) => {
    await assert.rejects(work, (error: unknown) => error instanceof DomainError && error.code === code);
  };
  /** Solde d'un compte, calculé indépendamment de l'application. */
  const balance = async (accountId: string) => {
    const account = await db.account.findUniqueOrThrow({ where: { id: accountId } });
    const rows = await db.transaction.findMany({ where: { accountId, status: "COMPLETED" } });
    const out = await db.transfer.findMany({ where: { fromAccountId: accountId, status: "COMPLETED" } });
    const inn = await db.transfer.findMany({ where: { toAccountId: accountId, status: "COMPLETED" } });
    return account.openingBalanceCents
      + rows.reduce((sum, row) => sum + (row.type === "INCOME" ? row.amountCents : -row.amountCents), 0)
      - out.reduce((sum, row) => sum + row.amountCents, 0)
      + inn.reduce((sum, row) => sum + row.amountCents, 0);
  };
  const entry = (overrides: Record<string, unknown> = {}) => ({
    type: "EXPENSE" as const,
    day: "2026-11-20",
    accountId: BP,
    categoryId: "cat_defaut_assurance",
    label: "Assurance MAIF",
    amountCents: 5767,
    method: "DIRECT_DEBIT" as const,
    chequeNumber: null,
    bank: null,
    chequeCount: null,
    slipNumber: null,
    notes: null,
    ...overrides,
  });

  // ---------------------------------------------------------------- fonctions pures
  await check("montant en lettres : cas usuels et pièges du français", () => {
    const cases: [number, string][] = [
      [100, "un euro"],
      [200, "deux euros"],
      [2100, "vingt et un euros"],
      [7100, "soixante et onze euros"],
      [8000, "quatre-vingts euros"],
      [8100, "quatre-vingt-un euros"],
      [9100, "quatre-vingt-onze euros"],
      [9900, "quatre-vingt-dix-neuf euros"],
      [10000, "cent euros"],
      [12000, "cent vingt euros"],
      [20000, "deux cents euros"],
      [20100, "deux cent un euros"],
      [100000, "mille euros"],
      [123456, "mille deux cent trente-quatre euros et cinquante-six centimes"],
      [8000000, "quatre-vingt mille euros"],
      [20000000, "deux cent mille euros"],
      [100000000, "un million d'euros"],
      [12050, "cent vingt euros et cinquante centimes"],
      [101, "un euro et un centime"],
      [50, "cinquante centimes"],
      [0, "zéro euro"],
    ];
    for (const [cents, words] of cases) assert.equal(amountInWords(cents), words, `${cents}`);
  });

  await check("dates : mois suivants, fin de mois, jours réels", () => {
    assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
    assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
    assert.equal(daysBetween("2026-11-23", "2026-11-20"), -3);
    assert.deepEqual(monthBounds("2028-02"), { first: "2028-02-01", last: "2028-02-29" });
    assert.equal(isIsoDay("2026-02-30"), false);
    assert.equal(isIsoDay("2026-2-3"), false);
    assert.equal(isIsoDay("2026-02-28"), true);
  });

  await check("lecture d'un montant saisi", () => {
    assert.equal(parseAmount("12"), 1200);
    assert.equal(parseAmount("12,5"), 1250);
    assert.equal(parseAmount("1 234,56 €"), 123456);
    assert.equal(parseAmount("12.50"), 1250);
    for (const bad of ["", "abc", "12,345", "-5", "1e3", "12,", "0x10", "1,2,3"]) assert.equal(parseAmount(bad), null, bad);
    assert.equal(amountSchema.safeParse("0").success, false);
    assert.equal(amountSchema.safeParse(-100).success, false);
    assert.equal(amountSchema.safeParse(12.5).success, false);
    assert.equal(amountSchema.safeParse("1000000,01").success, false);
    assert.equal(amountSchema.parse("120,50"), 12050);
  });

  await check("validation des textes : normalisation, caractères trompeurs, longueurs", () => {
    const name = requiredLine(20, { required: "requis" });
    assert.equal(name.parse("  Famille   Benali "), "Famille Benali");
    assert.equal(name.parse("Café"), "Café");
    assert.equal(name.safeParse("   ").success, false);
    assert.equal(name.safeParse("a​b").success, false);
    assert.equal(name.safeParse("x".repeat(21)).success, false);
    assert.equal(name.safeParse(42).success, false);
    assert.equal(optionalLine(10).parse("   "), null);
    assert.equal(optionalLine(10).parse(undefined), null);
    assert.equal(optionalText(50).parse(" 12 rue  des Lilas \r\n 69100 Villeurbanne "), "12 rue des Lilas\n69100 Villeurbanne");
    assert.equal(optionalText(50).safeParse("a\u0007b").success, false);
    assert.equal(daySchema.safeParse("1999-12-31").success, false);
    assert.equal(daySchema.safeParse("2026-13-01").success, false);
  });

  await wipe();
  await db.account.update({ where: { id: BP }, data: { openingBalanceCents: 1_000_000 } });
  await db.account.update({ where: { id: CAISSE }, data: { openingBalanceCents: 20_000 } });

  await check("une dépense sort du bon compte, une recette y entre", async () => {
    await inTx((tx) => money.recordEntry(tx, entry(), TODAY));
    await inTx((tx) => money.recordEntry(tx, entry({ type: "INCOME", categoryId: "cat_defaut_subvention_mairie", label: "Subvention", amountCents: 1_069_000, method: "TRANSFER" }), TODAY));
    assert.equal(await balance(BP), 1_000_000 - 5767 + 1_069_000);
    assert.equal(await balance(CM), 0);
  });

  await check("une remise de chèques : une seule ligne, avec le nombre de chèques et le n° de bordereau", async () => {
    const { transactionId } = await inTx((tx) => money.recordEntry(tx, entry({ type: "INCOME", accountId: CM, categoryId: "cat_defaut_cours_arabe", label: "Remise de 5 chèques", amountCents: 60_000, method: "CHEQUE", chequeCount: 5, slipNumber: "0042", chequeNumber: "ignoré" }), TODAY));
    const row = await db.transaction.findUniqueOrThrow({ where: { id: transactionId } });
    assert.equal(row.chequeCount, 5);
    assert.equal(row.slipNumber, "0042");
    assert.equal(row.chequeNumber, null, "pas de n° de chèque individuel sur un bordereau");
    assert.equal(money.methodDetail(row), "Remise de 5 chèques · bordereau 0042");
    assert.equal(await balance(CM), 60_000);
  });

  await check("un virement entre comptes déplace l'argent sans être une recette ni une dépense", async () => {
    const before = (await balance(BP)) + (await balance(CM)) + (await balance(CAISSE));
    const incomes = await db.transaction.count({ where: { type: "INCOME" } });
    await inTx((tx) => money.recordTransfer(tx, { day: "2026-11-21", fromAccountId: CAISSE, toAccountId: BP, amountCents: 15_000, label: "Dépôt d'espèces", notes: null }, TODAY));
    assert.equal(await balance(CAISSE), 5_000);
    assert.equal((await balance(BP)) + (await balance(CM)) + (await balance(CAISSE)), before, "le total ne bouge pas");
    assert.equal(await db.transaction.count({ where: { type: "INCOME" } }), incomes);
  });

  await check("refus : date future, même compte, catégorie du mauvais sens, carte en recette, compte archivé", async () => {
    await refuses("FUTURE_DAY", () => inTx((tx) => money.recordEntry(tx, entry({ day: "2026-11-24" }), TODAY)));
    await refuses("FUTURE_DAY", () => inTx((tx) => money.recordTransfer(tx, { day: "2026-11-24", fromAccountId: BP, toAccountId: CM, amountCents: 100, label: "x", notes: null }, TODAY)));
    await refuses("SAME_ACCOUNT", () => inTx((tx) => money.recordTransfer(tx, { day: TODAY, fromAccountId: BP, toAccountId: BP, amountCents: 100, label: "x", notes: null }, TODAY)));
    await refuses("CATEGORY_UNAVAILABLE", () => inTx((tx) => money.recordEntry(tx, entry({ categoryId: "cat_defaut_dons" }), TODAY)));
    await refuses("CATEGORY_UNAVAILABLE", () => inTx((tx) => money.recordEntry(tx, entry({ categoryId: "inconnue" }), TODAY)));
    await refuses("CARD_FOR_EXPENSE", () => inTx((tx) => money.recordEntry(tx, entry({ type: "INCOME", categoryId: "cat_defaut_dons", method: "CARD" }), TODAY)));
    await refuses("ACCOUNT_UNAVAILABLE", () => inTx((tx) => money.recordEntry(tx, entry({ accountId: "inconnu" }), TODAY)));
    await db.account.update({ where: { id: CM }, data: { archivedAt: new Date() } });
    await refuses("ACCOUNT_UNAVAILABLE", () => inTx((tx) => money.recordEntry(tx, entry({ accountId: CM }), TODAY)));
    await db.account.update({ where: { id: CM }, data: { archivedAt: null } });
  });

  await check("annuler : le mouvement reste, mais sort du solde ; pas deux fois", async () => {
    const before = await balance(BP);
    const { transactionId } = await inTx((tx) => money.recordEntry(tx, entry({ label: "Erreur de saisie", amountCents: 999 }), TODAY));
    assert.equal(await balance(BP), before - 999);
    await inTx((tx) => money.cancelTransaction(tx, transactionId));
    assert.equal(await balance(BP), before);
    assert.equal((await db.transaction.findUniqueOrThrow({ where: { id: transactionId } })).status, "CANCELLED");
    await refuses("ALREADY_CANCELLED", () => inTx((tx) => money.cancelTransaction(tx, transactionId)));
    const { transferId } = await inTx((tx) => money.recordTransfer(tx, { day: TODAY, fromAccountId: BP, toAccountId: CM, amountCents: 500, label: "x", notes: null }, TODAY));
    await inTx((tx) => money.cancelTransfer(tx, transferId));
    assert.equal(await balance(BP), before);
    await refuses("ALREADY_CANCELLED", () => inTx((tx) => money.cancelTransfer(tx, transferId)));
  });

  await check("reçu à la demande : recettes seulement, numéros qui se suivent, un seul par mouvement", async () => {
    const don = await inTx((tx) => money.recordEntry(tx, entry({ type: "INCOME", categoryId: "cat_defaut_dons", label: "Don", amountCents: 15_000, method: "TRANSFER" }), TODAY));
    const first = await inTx((tx) => money.issueReceipt(tx, don.transactionId, { name: "M. et Mme Roussel", address: "1 rue du Test" }, TODAY));
    assert.equal(first.number, "2026-0001");
    const snapshot = (await db.receipt.findUniqueOrThrow({ where: { id: first.id } })).snapshot as Record<string, any>;
    assert.equal(snapshot.amountWords, "cent cinquante euros");
    assert.equal(snapshot.payer.name, "M. et Mme Roussel");
    await refuses("RECEIPT_EXISTS", () => inTx((tx) => money.issueReceipt(tx, don.transactionId, { name: "x", address: null }, TODAY)));
    const depense = await inTx((tx) => money.recordEntry(tx, entry(), TODAY));
    await refuses("RECEIPT_ONLY_INCOME", () => inTx((tx) => money.issueReceipt(tx, depense.transactionId, { name: "x", address: null }, TODAY)));
    const autre = await inTx((tx) => money.recordEntry(tx, entry({ type: "INCOME", categoryId: "cat_defaut_adhesions", label: "Cotisation", amountCents: 3_000, method: "CASH", accountId: CAISSE }), TODAY));
    assert.equal((await inTx((tx) => money.issueReceipt(tx, autre.transactionId, { name: "Famille Test", address: null }, TODAY))).number, "2026-0002");
  });

  await check("la base refuse elle-même : montant nul, virement vers le même compte, bordereau de 0 chèque", async () => {
    await assert.rejects(() => db.transaction.create({ data: { date: new Date(), type: "EXPENSE", accountId: BP, categoryId: "cat_defaut_loyer", label: "x", amountCents: 0, method: "CARD" } }));
    await assert.rejects(() => db.transfer.create({ data: { date: new Date(), fromAccountId: BP, toAccountId: BP, amountCents: 100, label: "x" } }));
    await assert.rejects(() => db.transaction.create({ data: { date: new Date(), type: "INCOME", accountId: BP, categoryId: "cat_defaut_dons", label: "x", amountCents: 100, method: "CHEQUE", chequeCount: 0 } }));
  });

  await check("chaque catégorie par défaut est rattachée à une ligne du compte de résultat du bon sens", async () => {
    const { ACCOUNT_LINES, groupOf } = await import("../../src/lib/plan-comptable");
    const categories = await db.category.findMany();
    for (const category of categories) {
      const line = ACCOUNT_LINES.find((item) => item.id === category.accountLine);
      assert.ok(line, `${category.name} : ligne ${category.accountLine}`);
      assert.equal(groupOf(line!).type, category.type, category.name);
    }
  });

  await check("données de démonstration : refusées si l'application n'est pas vide", async () => {
    await refuses("DEMO_NOT_EMPTY", () => inTx((tx) => demo.loadDemoData(tx, TODAY)));
    await refuses("DEMO_NOT_ACTIVE", () => inTx((tx) => demo.clearDemoData(tx)));
  });

  await check("données de démonstration : chargées, soldes cohérents, reçu fait, rien dans le futur", async () => {
    await wipe();
    await inTx((tx) => demo.loadDemoData(tx, TODAY));
    assert.ok((await db.transaction.count()) > 30);
    assert.ok((await db.transfer.count()) >= 3);
    assert.ok((await db.transaction.count({ where: { chequeCount: { not: null } } })) >= 5, "des remises par bordereau");
    assert.equal(await db.receipt.count(), 1);
    assert.equal(await db.transaction.count({ where: { date: { gt: new Date(`${TODAY}T00:00:00Z`) } } }), 0);
    for (const id of [BP, CM, CAISSE]) assert.ok((await balance(id)) > 0, `solde positif ${id}`);
    assert.equal((await db.settings.findUniqueOrThrow({ where: { id: 1 } })).demoMode, true);
  });

  await check("fin de la démonstration : tout est effacé, soldes de départ remis à zéro, catégories et comptes conservés", async () => {
    const categories = await db.category.count();
    await inTx((tx) => demo.clearDemoData(tx));
    assert.equal(await db.transaction.count(), 0);
    assert.equal(await db.transfer.count(), 0);
    assert.equal(await db.receipt.count(), 0);
    assert.equal(await db.category.count(), categories);
    assert.equal(await db.account.count({ where: { archivedAt: null } }), 3);
    for (const id of [BP, CM, CAISSE]) assert.equal(await balance(id), 0);
    await refuses("DEMO_NOT_ACTIVE", () => inTx((tx) => demo.clearDemoData(tx)));
  });

  await wipe();
  await db.$disconnect();
  console.log(`\n${passed} réussis, ${failures.length} en échec`);
  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
