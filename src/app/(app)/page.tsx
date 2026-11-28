import type { CSSProperties } from "react";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { MovementRowContent } from "@/components/ledger/movement-row";
import { CountUp } from "@/components/motion/count-up";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getOverview } from "@/lib/data/ledger";
import { formatEuros, formatLongDate, formatMonthTitle } from "@/lib/format";
import { movementsHref, newEntryHref, reportsHref, type EntryKind } from "@/lib/routes";

export const metadata: Metadata = { title: "Accueil" };

export default function HomePage() {
  return (
    <div className="flex flex-col gap-5 desk:gap-6">
      <header className="animate-rise">
        <p className="min-h-[22px] text-[15px] text-muted">
          <Suspense fallback={<Skeleton className="mt-0.5 h-[18px] w-48" />}>
            <Today />
          </Suspense>
        </p>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.5px] desk:text-[32px]">Les comptes de l’asso</h1>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </div>
  );
}

async function Today() {
  await connection();
  return formatLongDate(new Date());
}

const cascade = (index: number, base: number) => ({ "--i": index, "--stagger-base": `${base}ms` }) as CSSProperties;

const QUICK: { kind: EntryKind; label: string; hint: string }[] = [
  { kind: "depense", label: "Dépense", hint: "Facture, achat, abonnement" },
  { kind: "remise", label: "Remise de chèques", hint: "Un bordereau à la banque" },
  { kind: "recette", label: "Recette", hint: "Virement, espèces, subvention" },
  { kind: "virement", label: "Virement", hint: "D’un compte à l’autre" },
];

async function HomeContent() {
  const data = await getOverview();
  const monthBalance = data.month.incomeCents - data.month.expenseCents;

  return (
    <>
      {data.empty ? (
        <Card as="section" className="animate-rise border-dashed">
          <CardTitle>Bienvenue</CardTitle>
          <p className="mt-1.5 text-[15px] text-muted">
            Commencez par indiquer le solde de chaque compte dans les Paramètres, puis saisissez les mouvements avec le
            bouton « + ». Vous pouvez aussi essayer l’application avec des données de démonstration.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink href="/parametres#comptes" size="sm">Soldes de départ</ButtonLink>
            <ButtonLink href="/parametres#demonstration" variant="secondary" size="sm">Essayer avec la démo</ButtonLink>
          </div>
        </Card>
      ) : null}

      <section aria-label="Soldes" className="flex flex-col gap-3">
        <Card tone="primary" className="@container animate-rise">
          <p className="text-[15px] text-on-primary-muted">Solde total</p>
          <p className="mb-1 mt-2 text-[clamp(34px,13cqw,48px)] font-semibold leading-[1.15] tracking-[-1px]">
            <CountUp value={data.totalCents} format="euros" />
          </p>
          <p className="text-sm text-on-primary-muted">Tous les comptes, mis à jour à chaque saisie</p>
        </Card>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] desk:mx-0 desk:grid desk:grid-cols-3 desk:overflow-visible desk:px-0 [&::-webkit-scrollbar]:hidden">
          {data.accounts.map((account, index) => (
            <Card key={account.id} style={cascade(index, 80)} className="min-w-[200px] shrink-0 snap-start animate-rise p-5! stagger-i desk:min-w-0 desk:p-6!">
              <p className="text-sm text-muted">{account.name}</p>
              <p className={`mt-1.5 text-[24px] font-semibold tabular-nums ${account.balanceCents < 0 ? "text-accent" : ""}`}>{formatEuros(account.balanceCents)}</p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-label={`${formatMonthTitle(data.today.slice(0, 7))} et année`} className="grid grid-cols-2 gap-3 desk:grid-cols-4">
        <Card className="animate-rise p-5! stagger-2 desk:p-6!">
          <p className="text-sm text-muted">Recettes du mois</p>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-income">{formatEuros(data.month.incomeCents)}</p>
        </Card>
        <Card className="animate-rise p-5! stagger-2 desk:p-6!">
          <p className="text-sm text-muted">Dépenses du mois</p>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums text-accent">{formatEuros(data.month.expenseCents)}</p>
        </Card>
        <Card className="animate-rise p-5! stagger-3 desk:p-6!">
          <p className="text-sm text-muted">Dépenses de l’année</p>
          <p className="mt-1.5 text-[22px] font-semibold tabular-nums">{formatEuros(data.year.expenseCents)}</p>
        </Card>
        <Card className="animate-rise p-5! stagger-3 desk:p-6!">
          <p className="text-sm text-muted">Résultat du mois</p>
          <p className={`mt-1.5 text-[22px] font-semibold tabular-nums ${monthBalance < 0 ? "text-accent" : "text-income"}`}>
            {monthBalance < 0 ? "− " : "+ "}
            {formatEuros(Math.abs(monthBalance))}
          </p>
        </Card>
      </section>

      <section aria-label="Saisir" className="grid animate-rise grid-cols-2 gap-3 stagger-3 desk:grid-cols-4">
        {QUICK.map((item) => (
          <Link
            key={item.kind}
            href={newEntryHref(item.kind)}
            className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4 text-ink no-underline transition-[border-color,background-color,scale] duration-fast ease-soft hover:border-line-strong hover:bg-primary-soft/40 hover:text-ink active:scale-[0.98]"
          >
            <span className="font-semibold text-accent">+ {item.label}</span>
            <span className="text-[13px] text-muted">{item.hint}</span>
          </Link>
        ))}
      </section>

      <Card as="section" className="animate-rise stagger-4">
        <div className="mb-1 flex items-center justify-between gap-4">
          <CardTitle>Derniers mouvements</CardTitle>
          <Link href={movementsHref()} className="-my-2.5 inline-flex min-h-10 items-center text-sm underline underline-offset-2">
            Tout voir
          </Link>
        </div>
        {data.recent.length === 0 ? <p className="border-t border-divider py-4 text-[15px] text-muted">Rien n’est encore saisi.</p> : null}
        <ul>
          {data.recent.map((item, index) => (
            <li key={`${item.kind}-${item.id}`} style={cascade(index, 260)} className="flex animate-rise items-center gap-3 border-t border-divider py-3 stagger-i">
              <MovementRowContent item={item} showDay />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm">
          <Link href={reportsHref()} className="underline underline-offset-2">Voir le bilan de l’année</Link>
        </p>
      </Card>
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <span role="status" className="sr-only">Chargement des comptes…</span>
      <Skeleton className="h-[150px] rounded-card" />
      <div className="flex gap-3">
        <Skeleton className="h-[94px] flex-1 rounded-card" />
        <Skeleton className="h-[94px] flex-1 rounded-card" />
      </div>
      <Skeleton className="h-[200px] rounded-card" />
      <Skeleton className="h-[360px] rounded-card" />
    </div>
  );
}
