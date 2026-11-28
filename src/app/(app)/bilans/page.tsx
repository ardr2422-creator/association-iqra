import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import clsx from "clsx";
import { DownloadIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryTone } from "@/lib/categories";
import { getAnnualReport, getResultStatement, listYears, parseYear } from "@/lib/data/ledger";
import { todayIsoDay } from "@/lib/days";
import { formatDay, formatEuros, formatMonthTitle } from "@/lib/format";
import { reportsHref } from "@/lib/routes";

export const metadata: Metadata = { title: "Bilans" };

const SHORT_MONTHS = ["Janv.", "Févr.", "Mars", "Avril", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

export default function ReportsPage({ searchParams }: PageProps<"/bilans">) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="animate-rise text-[26px] font-semibold leading-tight tracking-[-0.5px] desk:text-[32px]">Bilans</h1>
      <Suspense fallback={<Skeleton className="h-[720px] rounded-card" />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReportsContent({ searchParams }: Pick<PageProps<"/bilans">, "searchParams">) {
  const params = await searchParams;
  const years = await listYears();
  const year = parseYear(params.annee, todayIsoDay()) ?? years[0];
  const view = params.vue === "resultat" ? "resultat" : "interieur";

  return (
    <>
      <div role="tablist" aria-label="Type de bilan" className="grid animate-rise grid-cols-2 gap-1 rounded-control bg-neutral-soft p-1 stagger-1">
        {(["interieur", "resultat"] as const).map((key) => (
          <Link
            key={key}
            role="tab"
            aria-selected={view === key}
            href={reportsHref(key, year)}
            className={clsx(
              "flex min-h-11 items-center justify-center rounded-field px-2 text-center text-[14px] font-medium no-underline transition-[background-color,color] duration-fast ease-soft",
              view === key ? "bg-surface text-accent shadow-[0_1px_3px_rgb(42_26_30/0.12)]" : "text-nav hover:text-ink",
            )}
          >
            {key === "interieur" ? "Compta intérieure" : "Compte de résultat"}
          </Link>
        ))}
      </div>

      <div className="flex animate-rise flex-wrap items-center gap-2 stagger-1">
        <span className="text-sm text-muted">Année</span>
        {years.map((item) => (
          <Link key={item} href={reportsHref(view, item)} aria-current={item === year ? "true" : undefined} className={buttonClasses(item === year ? "primary" : "secondary", "sm", "min-w-[72px]")}>
            {item}
          </Link>
        ))}
        <div className="flex-1" />
        <a href={`/bilans/pdf?vue=${view}&annee=${year}`} target="_blank" rel="noopener" className={buttonClasses("secondary", "sm")}>
          <DownloadIcon size={16} /> PDF
        </a>
      </div>

      {view === "interieur" ? <InternalReport year={year} /> : <ResultReport year={year} />}
    </>
  );
}

async function InternalReport({ year }: { year: number }) {
  const report = await getAnnualReport(year);
  const balance = report.totals.incomeCents - report.totals.expenseCents;
  const expenses = report.categories.filter((category) => category.type === "EXPENSE");
  const incomes = report.categories.filter((category) => category.type === "INCOME");
  const maxExpense = Math.max(1, ...expenses.map((category) => category.totalCents));

  return (
    <>
      <section aria-label={`Totaux ${year}`} className="grid animate-rise grid-cols-3 gap-2 stagger-2">
        <Card className="p-3! desk:p-5!"><p className="text-[13px] text-muted">Recettes</p><p className="mt-1 text-[15px] font-semibold tabular-nums text-income desk:text-[22px]">{formatEuros(report.totals.incomeCents)}</p></Card>
        <Card className="p-3! desk:p-5!"><p className="text-[13px] text-muted">Dépenses</p><p className="mt-1 text-[15px] font-semibold tabular-nums text-accent desk:text-[22px]">{formatEuros(report.totals.expenseCents)}</p></Card>
        <Card className="p-3! desk:p-5!"><p className="text-[13px] text-muted">Solde</p><p className={clsx("mt-1 text-[15px] font-semibold tabular-nums desk:text-[22px]", balance < 0 ? "text-accent" : "text-income")}>{formatEuros(balance)}</p></Card>
      </section>

      <Card as="section" className="animate-rise p-0! stagger-3 desk:p-0!">
        <CardTitle className="px-4 pb-2 pt-5 desk:px-6">Mois par mois</CardTitle>
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-2 border-b border-divider px-3 pb-2 text-[12px] font-medium text-muted desk:px-6 desk:text-[13px]">
          <span>Mois</span><span className="w-[76px] desk:w-[110px] text-right">Recettes</span><span className="w-[76px] desk:w-[110px] text-right">Dépenses</span><span className="w-[76px] desk:w-[110px] text-right">Solde</span>
        </div>
        {report.months.map((month) => {
          const solde = month.totals.incomeCents - month.totals.expenseCents;
          const empty = month.totals.incomeCents === 0 && month.totals.expenseCents === 0;
          return (
            <details key={month.month} className="group border-b border-divider last:border-b-0">
              <summary className={clsx("grid cursor-pointer list-none grid-cols-[1fr_auto_auto_auto] items-center gap-x-2 px-3 py-3 text-[13px] tabular-nums desk:px-6 desk:text-[15px] [&::-webkit-details-marker]:hidden", empty && "text-faint")}>
                <span className="font-medium"><span className="desk:hidden">{SHORT_MONTHS[Number(month.month.slice(5, 7)) - 1]}</span><span className="hidden capitalize desk:inline">{formatMonthTitle(month.month).split(" ")[0]}</span></span>
                <span className="w-[76px] desk:w-[110px] text-right text-income">{formatEuros(month.totals.incomeCents)}</span>
                <span className="w-[76px] desk:w-[110px] text-right text-accent">{formatEuros(month.totals.expenseCents)}</span>
                <span className={clsx("w-[76px] desk:w-[110px] text-right font-semibold", solde < 0 && "text-accent")}>{formatEuros(solde)}</span>
              </summary>
              <div className="bg-page/60 px-3 pb-3 pt-1 desk:px-6">
                {report.accounts.map((account) => (
                  <div key={account.id} className="grid grid-cols-[1fr_auto_auto] gap-x-2 py-1 text-[12px] desk:text-[13px] tabular-nums text-muted">
                    <span>{account.name}</span>
                    <span className="w-[76px] desk:w-[110px] text-right">+ {formatEuros(month.byAccount[account.id]?.incomeCents ?? 0)}</span>
                    <span className="w-[76px] desk:w-[110px] text-right">− {formatEuros(month.byAccount[account.id]?.expenseCents ?? 0)}</span>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-2 rounded-b-card bg-ink px-3 py-3.5 text-[13px] font-semibold tabular-nums text-page desk:px-6">
          <span>Total {year}</span>
          <span className="w-[76px] desk:w-[110px] text-right">{formatEuros(report.totals.incomeCents)}</span>
          <span className="w-[76px] desk:w-[110px] text-right">{formatEuros(report.totals.expenseCents)}</span>
          <span className="w-[76px] desk:w-[110px] text-right">{formatEuros(balance)}</span>
        </div>
      </Card>

      <Card as="section" className="animate-rise stagger-4">
        <CardTitle>Par compte</CardTitle>
        <ul className="mt-2">
          {report.accounts.map((account) => (
            <li key={account.id} className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-t border-divider py-2.5 text-[14px] tabular-nums">
              <span className="font-medium">{account.name}</span>
              <span className="text-income">+ {formatEuros(report.byAccount[account.id]?.incomeCents ?? 0)}</span>
              <span className="text-accent">− {formatEuros(report.byAccount[account.id]?.expenseCents ?? 0)}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card as="section" className="animate-rise stagger-4">
        <CardTitle>Dépenses par catégorie</CardTitle>
        {expenses.length === 0 ? <p className="mt-2 text-[15px] text-muted">Aucune dépense en {year}.</p> : null}
        <ul className="mt-2">
          {expenses.map((category) => (
            <li key={category.id} className="border-t border-divider py-3">
              <div className="flex items-center justify-between gap-3">
                <Badge tone={categoryTone(category.color)} className="max-w-[60%]"><span className="truncate">{category.name}</span></Badge>
                <span className="font-semibold tabular-nums">{formatEuros(category.totalCents)}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-soft">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (category.totalCents / maxExpense) * 100)}%` }} />
              </div>
              <p className="mt-1.5 text-[12px] text-muted">
                En moyenne {formatEuros(Math.round(category.totalCents / Math.max(1, category.months.filter((value) => value > 0).length)))} par mois de dépense
              </p>
            </li>
          ))}
        </ul>
      </Card>

      {incomes.length ? (
        <Card as="section" className="animate-rise stagger-4">
          <CardTitle>Recettes par catégorie</CardTitle>
          <ul className="mt-2">
            {incomes.map((category) => (
              <li key={category.id} className="flex items-center justify-between gap-3 border-t border-divider py-2.5">
                <Badge tone={categoryTone(category.color)} className="max-w-[60%]"><span className="truncate">{category.name}</span></Badge>
                <span className="font-semibold tabular-nums text-income">{formatEuros(category.totalCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {report.transfers.length ? (
        <Card as="section" className="animate-rise stagger-4">
          <CardTitle>Virements entre comptes</CardTitle>
          <p className="mt-0.5 text-sm text-muted">Ni recettes ni dépenses : l’argent change seulement de compte.</p>
          <ul className="mt-2">
            {report.transfers.map((transfer, index) => (
              <li key={index} className="flex items-center justify-between gap-3 border-t border-divider py-2.5 text-[14px]">
                <span className="min-w-0"><span className="block truncate font-medium">{transfer.label}</span><span className="text-[13px] text-muted">{formatDay(transfer.day)} · {transfer.from} → {transfer.to}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{formatEuros(transfer.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

async function ResultReport({ year }: { year: number }) {
  const statement = await getResultStatement(year);
  const result = statement.produitsCents - statement.chargesCents;
  const side = (type: "EXPENSE" | "INCOME") => statement.groups.filter((group) => group.type === type);

  return (
    <>
      <p className="animate-rise text-[15px] text-muted stagger-2">
        Le compte de résultat de l’exercice du 01/01/{year} au 31/12/{year}, rempli à partir des catégories. C’est le document à transmettre à la mairie et pour les déclarations.
      </p>
      <div className="grid gap-4 desk:grid-cols-2">
        {(["EXPENSE", "INCOME"] as const).map((type, index) => (
          <Card key={type} as="section" className={clsx("animate-rise p-0 desk:p-0", index ? "stagger-3" : "stagger-2")}>
            <CardTitle className="px-4 pb-2 pt-5 desk:px-6">{type === "EXPENSE" ? "Charges" : "Produits"}</CardTitle>
            {side(type).map((group) => (
              <div key={group.code} className="border-t border-divider">
                <div className={clsx("flex justify-between gap-3 px-4 py-2.5 text-[14px] font-semibold desk:px-6", group.totalCents === 0 && "text-faint")}>
                  <span>{group.label}</span>
                  <span className="shrink-0 tabular-nums">{group.totalCents ? formatEuros(group.totalCents) : "—"}</span>
                </div>
                {group.lines.filter((line) => line.amountCents > 0).map((line) => (
                  <div key={line.id} className="flex justify-between gap-3 px-4 pb-2 pl-7 text-[13px] text-muted desk:px-6 desk:pl-9">
                    <span>{line.label}</span>
                    <span className="shrink-0 tabular-nums">{formatEuros(line.amountCents)}</span>
                  </div>
                ))}
              </div>
            ))}
            <div className="flex justify-between gap-3 rounded-b-card bg-ink px-4 py-3.5 text-[15px] font-semibold text-page desk:px-6">
              <span>Total des {type === "EXPENSE" ? "charges" : "produits"}</span>
              <span className="tabular-nums">{formatEuros(type === "EXPENSE" ? statement.chargesCents : statement.produitsCents)}</span>
            </div>
          </Card>
        ))}
      </div>
      <Card className="flex animate-rise items-center justify-between gap-3 stagger-4">
        <span className="text-[17px] font-semibold">{result >= 0 ? `Excédent de l’exercice ${year}` : `Déficit de l’exercice ${year}`}</span>
        <span className={clsx("text-[22px] font-semibold tabular-nums", result < 0 ? "text-accent" : "text-income")}>{formatEuros(Math.abs(result))}</span>
      </Card>
    </>
  );
}
