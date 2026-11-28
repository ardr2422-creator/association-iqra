import "server-only";
import { requireUser } from "@/lib/auth/dal";
import { fromDbDay, isIsoMonth, monthBounds, todayIsoDay, toDbDay } from "@/lib/days";
import { getDb } from "@/lib/db";
import { ACCOUNT_GROUPS, ACCOUNT_LINES, lineInfo } from "@/lib/plan-comptable";
import { methodDetail } from "@/lib/services/money";
import type { AccountView, AnnualReport, MovementView, OverviewData, ResultStatement, Totals } from "@/lib/views";

/*
 * Lectures de la comptabilité. Chaque fonction vérifie la session d'abord.
 * Les totaux ne comptent que ce qui n'est pas annulé, et les virements entre
 * comptes ne sont ni des recettes ni des dépenses.
 */

const entrySelect = {
  id: true,
  date: true,
  type: true,
  label: true,
  amountCents: true,
  method: true,
  status: true,
  chequeNumber: true,
  bank: true,
  chequeCount: true,
  slipNumber: true,
  notes: true,
  accountId: true,
  account: { select: { name: true } },
  category: { select: { id: true, name: true, color: true } },
  receipt: { select: { id: true, number: true } },
} as const;

const transferSelect = {
  id: true,
  date: true,
  label: true,
  amountCents: true,
  status: true,
  notes: true,
  fromAccountId: true,
  toAccountId: true,
  fromAccount: { select: { name: true } },
  toAccount: { select: { name: true } },
} as const;

type EntryRow = Awaited<ReturnType<typeof fetchEntries>>[number];
type TransferRow = Awaited<ReturnType<typeof fetchTransfers>>[number];

function fetchEntries(where: object, take?: number) {
  return getDb().transaction.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take, select: entrySelect });
}
function fetchTransfers(where: object, take?: number) {
  return getDb().transfer.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take, select: transferSelect });
}

function entryView(row: EntryRow): MovementView {
  return {
    kind: "entry",
    id: row.id,
    day: fromDbDay(row.date),
    type: row.type,
    label: row.label,
    categoryId: row.category.id,
    categoryName: row.category.name,
    categoryColor: row.category.color,
    accountId: row.accountId,
    accountName: row.account.name,
    toAccountId: null,
    toAccountName: null,
    method: row.method,
    methodLabel: methodDetail(row),
    amountCents: row.amountCents,
    cancelled: row.status === "CANCELLED",
    notes: row.notes,
    receipt: row.receipt,
  };
}

function transferView(row: TransferRow): MovementView {
  return {
    kind: "transfer",
    id: row.id,
    day: fromDbDay(row.date),
    type: "TRANSFER",
    label: row.label,
    categoryId: null,
    categoryName: null,
    categoryColor: null,
    accountId: row.fromAccountId,
    accountName: row.fromAccount.name,
    toAccountId: row.toAccountId,
    toAccountName: row.toAccount.name,
    method: null,
    methodLabel: `${row.fromAccount.name} → ${row.toAccount.name}`,
    amountCents: row.amountCents,
    cancelled: row.status === "CANCELLED",
    notes: row.notes,
    receipt: null,
  };
}

function merge(entries: EntryRow[], transfers: TransferRow[]): MovementView[] {
  return [...entries.map(entryView), ...transfers.map(transferView)].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

/** Les comptes actifs et leur solde (solde de départ + recettes − dépenses ± virements). */
export async function listAccounts(): Promise<AccountView[]> {
  await requireUser();
  const db = getDb();
  const [accounts, entries, outgoing, incoming] = await Promise.all([
    db.account.findMany({ where: { archivedAt: null }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
    db.transaction.groupBy({ by: ["accountId", "type"], where: { status: "COMPLETED" }, _sum: { amountCents: true } }),
    db.transfer.groupBy({ by: ["fromAccountId"], where: { status: "COMPLETED" }, _sum: { amountCents: true } }),
    db.transfer.groupBy({ by: ["toAccountId"], where: { status: "COMPLETED" }, _sum: { amountCents: true } }),
  ]);
  return accounts.map((account) => {
    const sum = (type: "INCOME" | "EXPENSE") => entries.find((row) => row.accountId === account.id && row.type === type)?._sum.amountCents ?? 0;
    const out = outgoing.find((row) => row.fromAccountId === account.id)?._sum.amountCents ?? 0;
    const inn = incoming.find((row) => row.toAccountId === account.id)?._sum.amountCents ?? 0;
    return {
      id: account.id,
      name: account.name,
      kind: account.kind,
      openingBalanceCents: account.openingBalanceCents,
      balanceCents: account.openingBalanceCents + sum("INCOME") - sum("EXPENSE") - out + inn,
    };
  });
}

async function totalsBetween(first: string, last: string): Promise<Totals> {
  const rows = await getDb().transaction.groupBy({
    by: ["type"],
    where: { status: "COMPLETED", date: { gte: toDbDay(first), lte: toDbDay(last) } },
    _sum: { amountCents: true },
  });
  const sum = (type: string) => rows.find((row) => row.type === type)?._sum.amountCents ?? 0;
  return { incomeCents: sum("INCOME"), expenseCents: sum("EXPENSE") };
}

/** Page d'accueil : soldes, totaux du mois et de l'année, derniers mouvements. */
export async function getOverview(): Promise<OverviewData> {
  await requireUser();
  const today = todayIsoDay();
  const { first, last } = monthBounds(today.slice(0, 7));
  const year = today.slice(0, 4);
  const [accounts, month, yearTotals, entries, transfers, count] = await Promise.all([
    listAccounts(),
    totalsBetween(first, last),
    totalsBetween(`${year}-01-01`, `${year}-12-31`),
    fetchEntries({}, 6),
    fetchTransfers({}, 6),
    getDb().transaction.count(),
  ]);
  return {
    today,
    accounts,
    totalCents: accounts.reduce((sum, account) => sum + account.balanceCents, 0),
    month,
    year: yearTotals,
    recent: merge(entries, transfers).slice(0, 6),
    empty: count === 0,
  };
}

/** Le journal d'un mois (« 2026-11 ») ; `null` si le mois n'est pas valide. */
export async function listMonthMovements(rawMonth: unknown): Promise<{ today: string; month: string; items: MovementView[]; totals: Totals } | null> {
  await requireUser();
  const today = todayIsoDay();
  const month = rawMonth === undefined ? today.slice(0, 7) : rawMonth;
  if (typeof month !== "string" || !isIsoMonth(month) || month < "2000-01" || month > "2100-12") return null;
  const { first, last } = monthBounds(month);
  const range = { date: { gte: toDbDay(first), lte: toDbDay(last) } };
  const [entries, transfers] = await Promise.all([fetchEntries(range), fetchTransfers(range)]);
  const items = merge(entries, transfers);
  const live = items.filter((item) => !item.cancelled);
  return {
    today,
    month,
    items,
    totals: {
      incomeCents: live.filter((item) => item.type === "INCOME").reduce((sum, item) => sum + item.amountCents, 0),
      expenseCents: live.filter((item) => item.type === "EXPENSE").reduce((sum, item) => sum + item.amountCents, 0),
    },
  };
}

/** Année demandée (« 2026 ») ou l'année en cours ; `null` si invalide. */
export function parseYear(raw: unknown, today: string): number | null {
  if (raw === undefined) return Number(today.slice(0, 4));
  if (typeof raw !== "string" || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= 2000 && year <= 2100 ? year : null;
}

/** Bilan intérieur d'une année : mois par mois, par compte, et par catégorie. */
export async function getAnnualReport(year: number): Promise<AnnualReport> {
  await requireUser();
  const db = getDb();
  const range = { gte: toDbDay(`${year}-01-01`), lte: toDbDay(`${year}-12-31`) };
  const [accounts, entries, transfers, categories] = await Promise.all([
    db.account.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, archivedAt: true } }),
    db.transaction.findMany({ where: { status: "COMPLETED", date: range }, select: { date: true, type: true, amountCents: true, accountId: true, categoryId: true } }),
    db.transfer.findMany({ where: { status: "COMPLETED", date: range }, orderBy: { date: "asc" }, select: { date: true, label: true, amountCents: true, fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } } }),
    db.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true, type: true } }),
  ]);
  const used = new Set(entries.map((row) => row.accountId));
  const shownAccounts = accounts.filter((account) => !account.archivedAt || used.has(account.id));
  const empty = (): Totals => ({ incomeCents: 0, expenseCents: 0 });
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, "0")}`,
    byAccount: Object.fromEntries(shownAccounts.map((account) => [account.id, empty()])) as Record<string, Totals>,
    totals: empty(),
  }));
  const byAccount = Object.fromEntries(shownAccounts.map((account) => [account.id, empty()])) as Record<string, Totals>;
  const totals = empty();
  const perCategory = new Map<string, number[]>();
  for (const row of entries) {
    const m = Number(fromDbDay(row.date).slice(5, 7)) - 1;
    const key = row.type === "INCOME" ? "incomeCents" : "expenseCents";
    months[m].byAccount[row.accountId][key] += row.amountCents;
    months[m].totals[key] += row.amountCents;
    byAccount[row.accountId][key] += row.amountCents;
    totals[key] += row.amountCents;
    const list = perCategory.get(row.categoryId) ?? Array(12).fill(0);
    list[m] += row.amountCents;
    perCategory.set(row.categoryId, list);
  }
  return {
    year,
    accounts: shownAccounts.map(({ id, name }) => ({ id, name })),
    months,
    byAccount,
    totals,
    categories: categories
      .filter((category) => perCategory.has(category.id))
      .map((category) => {
        const list = perCategory.get(category.id)!;
        return { id: category.id, name: category.name, color: category.color, type: category.type, months: list, totalCents: list.reduce((a, b) => a + b, 0) };
      })
      .sort((a, b) => b.totalCents - a.totalCents),
    transfers: transfers.map((row) => ({ day: fromDbDay(row.date), label: row.label, from: row.fromAccount.name, to: row.toAccount.name, amountCents: row.amountCents })),
  };
}

/** Compte de résultat d'une année, au format du modèle de l'association. */
export async function getResultStatement(year: number): Promise<ResultStatement> {
  await requireUser();
  const db = getDb();
  const [rows, settings] = await Promise.all([
    db.transaction.findMany({
      where: { status: "COMPLETED", date: { gte: toDbDay(`${year}-01-01`), lte: toDbDay(`${year}-12-31`) } },
      select: { amountCents: true, type: true, category: { select: { accountLine: true } } },
    }),
    db.settings.findUnique({ where: { id: 1 }, select: { associationName: true } }),
  ]);
  const byLine = new Map<string, number>();
  for (const row of rows) {
    const line = lineInfo(row.category.accountLine) ? row.category.accountLine : row.type === "INCOME" ? "7000" : "6110";
    byLine.set(line, (byLine.get(line) ?? 0) + row.amountCents);
  }
  const groups = ACCOUNT_GROUPS.map((group) => {
    const lines = ACCOUNT_LINES.filter((line) => line.group === group.code).map((line) => ({ id: line.id, label: line.label, amountCents: byLine.get(line.id) ?? 0 }));
    return { code: group.code, label: group.label, type: group.type, totalCents: lines.reduce((sum, line) => sum + line.amountCents, 0), lines };
  });
  const sumType = (type: "INCOME" | "EXPENSE") => groups.filter((group) => group.type === type).reduce((sum, group) => sum + group.totalCents, 0);
  return {
    year,
    associationName: settings?.associationName ?? "Association Iqra",
    groups,
    chargesCents: sumType("EXPENSE"),
    produitsCents: sumType("INCOME"),
  };
}

/** Les années qui ont des mouvements (pour le choix de l'année des bilans). */
export async function listYears(): Promise<number[]> {
  await requireUser();
  const db = getDb();
  const [first, last] = await Promise.all([
    db.transaction.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    db.transaction.findFirst({ orderBy: { date: "desc" }, select: { date: true } }),
  ]);
  const current = Number(todayIsoDay().slice(0, 4));
  const from = first ? Math.min(current, first.date.getUTCFullYear()) : current;
  const to = last ? Math.max(current, last.date.getUTCFullYear()) : current;
  return Array.from({ length: to - from + 1 }, (_, index) => to - index);
}
