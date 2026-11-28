"use client";

import { useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import clsx from "clsx";
import { cancelMovement, createReceipt } from "@/app/(app)/mouvements/actions";
import { MovementAmount, MovementRowContent } from "@/components/ledger/movement-row";
import { TransfersIcon } from "@/components/icons";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FIELD_CLASSES } from "@/components/ui/field";
import { Field, FormAlert, Spinner } from "@/components/ui/form";
import { SearchField } from "@/components/ui/search-field";
import { shiftMonth } from "@/lib/days";
import { formatEuros, formatFullDay, formatMonthTitle, formatShortDay, parseIsoDay, plural } from "@/lib/format";
import { movementsHref, newEntryHref, receiptPdfHref } from "@/lib/routes";
import { matchesSearch } from "@/lib/search";
import type { MovementView, ReceiptRef, Totals } from "@/lib/views";

type Filter = "all" | "INCOME" | "EXPENSE" | "TRANSFER";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Tout" },
  { key: "EXPENSE", label: "Dépenses" },
  { key: "INCOME", label: "Recettes" },
  { key: "TRANSFER", label: "Virements" },
];

export function MovementsBoard({ month, today, items, totals }: { month: string; today: string; items: MovementView[]; totals: Totals }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MovementView | null>(null);
  const [open, setOpen] = useState(false);
  const [instance, setInstance] = useState(0);

  const shown = items.filter((item) => (filter === "all" || item.type === filter) && matchesSearch(query, item.label, item.categoryName, item.accountName, item.toAccountName, item.methodLabel));
  const days = [...new Set(shown.map((item) => item.day))];
  const balance = totals.incomeCents - totals.expenseCents;

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Changer de mois" className="flex animate-rise items-center justify-between gap-2 stagger-1">
        <Link href={movementsHref(shiftMonth(month, -1))} aria-label={`Mois précédent : ${formatMonthTitle(shiftMonth(month, -1))}`} className={buttonClasses("secondary", "sm", "min-w-11")}>‹</Link>
        <h2 aria-live="polite" className="text-[19px] font-semibold">{formatMonthTitle(month)}</h2>
        <Link
          href={movementsHref(shiftMonth(month, 1))}
          aria-label={`Mois suivant : ${formatMonthTitle(shiftMonth(month, 1))}`}
          aria-disabled={month >= today.slice(0, 7)}
          className={buttonClasses("secondary", "sm", "min-w-11")}
        >
          ›
        </Link>
      </nav>

      <section aria-label="Totaux du mois" className="grid animate-rise grid-cols-3 gap-2 stagger-1">
        <Card className="p-3! desk:p-5!">
          <p className="text-[13px] text-muted">Recettes</p>
          <p className="mt-1 text-[15px] font-semibold tabular-nums text-income desk:text-[20px]">{formatEuros(totals.incomeCents)}</p>
        </Card>
        <Card className="p-3! desk:p-5!">
          <p className="text-[13px] text-muted">Dépenses</p>
          <p className="mt-1 text-[15px] font-semibold tabular-nums text-accent desk:text-[20px]">{formatEuros(totals.expenseCents)}</p>
        </Card>
        <Card className="p-3! desk:p-5!">
          <p className="text-[13px] text-muted">Résultat</p>
          <p className={clsx("mt-1 text-[15px] font-semibold tabular-nums desk:text-[20px]", balance < 0 ? "text-accent" : "text-income")}>{formatEuros(balance)}</p>
        </Card>
      </section>

      <div className="flex animate-rise flex-col gap-3 stagger-2 desk:flex-row desk:items-center">
        <div role="group" aria-label="Filtrer" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] desk:mx-0 desk:px-0 [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((item) => (
            <Chip key={item.key} selected={filter === item.key} onClick={() => setFilter(item.key)}>
              {item.label}
            </Chip>
          ))}
        </div>
        <div className="hidden flex-1 desk:block" />
        <SearchField label="Rechercher un mouvement" placeholder="Rechercher…" value={query} onChange={setQuery} />
      </div>

      <Card as="section" aria-label="Liste des mouvements" className="animate-rise p-0! stagger-3 desk:p-0!">
        {items.length === 0 ? (
          <EmptyState
            icon={TransfersIcon}
            title="Rien de saisi ce mois-ci"
            description="Ajoutez une dépense, une recette ou une remise de chèques avec le bouton « + »."
            action={<ButtonLink href={newEntryHref()}>+ Nouvelle saisie</ButtonLink>}
          />
        ) : shown.length === 0 ? (
          <EmptyState title="Aucun résultat" description="Changez de filtre ou effacez la recherche." />
        ) : (
          days.map((day, dayIndex) => (
            <div key={day} style={{ "--i": Math.min(dayIndex, 10), "--stagger-base": "120ms" } as CSSProperties} className="animate-rise stagger-i">
              <h3 className="border-b border-divider bg-page/60 px-4 py-2 text-[13px] font-medium text-muted desk:px-6">{formatShortDay(parseIsoDay(day))}</h3>
              <ul>
                {shown.filter((item) => item.day === day).map((item) => (
                  <li key={`${item.kind}-${item.id}`} className="border-b border-divider last:border-b-0">
                    <button
                      type="button"
                      onClick={() => { setSelected(item); setInstance((value) => value + 1); setOpen(true); }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fast ease-soft hover:bg-primary-soft/40 desk:px-6"
                    >
                      <MovementRowContent item={item} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </Card>
      {items.length > 0 ? <p className="text-center text-[13px] text-muted">{plural(items.length, "mouvement")} en {formatMonthTitle(month).toLocaleLowerCase("fr")}</p> : null}

      <Dialog open={open} onClose={() => setOpen(false)} title={selected?.label ?? ""}>
        {selected ? <MovementDetail key={instance} item={selected} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </div>
  );
}

function MovementDetail({ item, onDone }: { item: MovementView; onDone: () => void }) {
  const [mode, setMode] = useState<"view" | "cancel" | "receipt">("view");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [payerName, setPayerName] = useState("");
  const [payerAddress, setPayerAddress] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<ReceiptRef | null>(item.receipt);

  const rows: [string, string][] = [
    ["Date", formatFullDay(item.day)],
    item.kind === "transfer" ? ["Virement", item.methodLabel] : ["Compte", item.accountName],
    ...(item.categoryName ? [["Catégorie", item.categoryName] as [string, string]] : []),
    ...(item.kind === "entry" ? [["Paiement", item.methodLabel] as [string, string]] : []),
  ];

  const cancel = () => startTransition(async () => {
    const result = await cancelMovement({ kind: item.kind, id: item.id });
    if (result.ok) onDone(); else setError(result.message);
  });
  const makeReceipt = () => startTransition(async () => {
    setFieldErrors({});
    const result = await createReceipt({ id: item.id, payerName, payerAddress });
    if (result.ok) { setReceipt(result.receipt); setMode("view"); }
    else { setFieldErrors(result.fieldErrors ?? {}); setError(result.fieldErrors ? null : result.message); }
  });

  return (
    <div className="mt-4 flex flex-col gap-5">
      <p className="text-[30px] font-semibold"><MovementAmount item={item} /></p>
      <dl className="flex flex-col">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-4 border-t border-divider py-2.5 text-[15px]">
            <dt className="text-muted">{term}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      {mode === "cancel" ? (
        <p className="text-[15px] text-muted">
          Le mouvement restera visible, barré, mais ne comptera plus dans les soldes ni dans les bilans. Rien n’est effacé.
        </p>
      ) : null}

      {mode === "receipt" ? (
        <div className="flex flex-col gap-4">
          <Field label="Reçu au nom de" error={fieldErrors.payerName}>
            {(control) => <input {...control} data-autofocus autoComplete="off" maxLength={80} value={payerName} onChange={(event) => setPayerName(event.target.value)} className={FIELD_CLASSES} />}
          </Field>
          <Field label="Adresse (facultatif)" error={fieldErrors.payerAddress}>
            {(control) => <textarea {...control} rows={2} maxLength={200} value={payerAddress} onChange={(event) => setPayerAddress(event.target.value)} className={`${FIELD_CLASSES} resize-y`} />}
          </Field>
        </div>
      ) : null}

      <FormAlert message={error} />

      <div className="flex flex-col gap-2.5">
        {mode === "view" ? (
          <>
            {receipt ? (
              <a href={receiptPdfHref(receipt.id)} target="_blank" rel="noopener" className={buttonClasses("primary")}>Ouvrir le reçu n° {receipt.number}</a>
            ) : item.type === "INCOME" && !item.cancelled ? (
              <Button onClick={() => setMode("receipt")}>Faire un reçu</Button>
            ) : null}
            {!item.cancelled ? <Button variant="secondary" onClick={() => setMode("cancel")}>Annuler ce mouvement</Button> : null}
            <Button variant="ghost" onClick={onDone}>Fermer</Button>
          </>
        ) : (
          <>
            <Button aria-disabled={pending} onClick={mode === "cancel" ? cancel : makeReceipt}>
              {pending ? <Spinner /> : null}
              {mode === "cancel" ? "Oui, annuler" : "Créer le reçu"}
            </Button>
            <Button variant="secondary" onClick={() => { setMode("view"); setError(null); }}>Retour</Button>
          </>
        )}
      </div>
    </div>
  );
}
