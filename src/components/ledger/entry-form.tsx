"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import clsx from "clsx";
import { createChequeSlip, createEntry, createTransfer } from "@/app/(app)/mouvements/actions";
import { CheckIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FIELD_CLASSES } from "@/components/ui/field";
import { Field, FormAlert, Spinner } from "@/components/ui/form";
import { categoryTone } from "@/lib/categories";
import { formatEuros } from "@/lib/format";
import { INCOME_METHODS, METHOD_LABELS, parseAmount, PAYMENT_METHODS, type PaymentMethod } from "@/lib/payments";
import { movementsHref, type EntryKind } from "@/lib/routes";

type CategoryOption = { id: string; name: string; type: "INCOME" | "EXPENSE"; color: string };
type AccountOption = { id: string; name: string; kind: "BANK" | "CASH" };

const KINDS: { kind: EntryKind; label: string }[] = [
  { kind: "depense", label: "Dépense" },
  { kind: "recette", label: "Recette" },
  { kind: "remise", label: "Chèques" },
  { kind: "virement", label: "Virement" },
];

const EXPENSE_METHODS = PAYMENT_METHODS;

/** Pastille de choix (catégorie, compte, moyen de paiement) assez grande pour le pouce. */
function Choice({ selected, onClick, children, className }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={clsx(
        "flex min-h-11 items-center justify-center gap-1.5 rounded-control border px-3.5 py-2 text-[15px] leading-tight transition-[background-color,border-color,color,scale] duration-fast ease-soft active:scale-[0.97]",
        selected ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-ink hover:bg-primary-soft",
        className,
      )}
    >
      {selected ? <CheckIcon size={16} strokeWidth={2.4} /> : null}
      {children}
    </button>
  );
}

/** Ce qui est en cours de saisie. Partagé entre les onglets : changer d'onglet ne perd rien. */
type Draft = {
  amount: string;
  day: string;
  label: string;
  /** Une catégorie retenue par sens (dépense / recette). */
  categoryIds: { INCOME: string | null; EXPENSE: string | null };
  accountId: string | null;
  toAccountId: string | null;
  method: PaymentMethod | null;
  chequeCount: string;
  slipNumber: string;
};

const DRAFT_KEY = "iqra:brouillon-saisie";

function emptyDraft(today: string, accountId: string | null): Draft {
  return { amount: "", day: today, label: "", categoryIds: { INCOME: null, EXPENSE: null }, accountId, toAccountId: null, method: null, chequeCount: "", slipNumber: "" };
}

function isDirty(draft: Draft): boolean {
  return Boolean(draft.amount.trim() || draft.label.trim() || draft.chequeCount || draft.slipNumber.trim() || draft.categoryIds.INCOME || draft.categoryIds.EXPENSE);
}

/** Relit le brouillon gardé dans l'onglet du navigateur (perdu à la fermeture de l'onglet). */
function readDraft(today: string, categories: CategoryOption[], accounts: AccountOption[]): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Draft> & { kind?: EntryKind };
    const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
    const account = (value: unknown) => (typeof value === "string" && accounts.some((item) => item.id === value) ? value : null);
    const category = (value: unknown, type: "INCOME" | "EXPENSE") => (typeof value === "string" && categories.some((item) => item.id === value && item.type === type) ? value : null);
    const day = text(data.day, 10);
    return {
      amount: text(data.amount, 20),
      day: /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= today ? day : today,
      label: text(data.label, 80),
      categoryIds: { INCOME: category(data.categoryIds?.INCOME, "INCOME"), EXPENSE: category(data.categoryIds?.EXPENSE, "EXPENSE") },
      accountId: account(data.accountId),
      toAccountId: account(data.toAccountId),
      method: PAYMENT_METHODS.includes(data.method as PaymentMethod) ? (data.method as PaymentMethod) : null,
      chequeCount: text(data.chequeCount, 3).replace(/\D/g, ""),
      slipNumber: text(data.slipNumber, 30),
    };
  } catch {
    return null;
  }
}

function writeDraft(draft: Draft | null) {
  try {
    if (draft && isDirty(draft)) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Stockage indisponible (navigation privée) : la saisie reste au moins en mémoire.
  }
}

export function EntryForm({ initialKind, today, categories, accounts }: { initialKind: EntryKind; today: string; categories: CategoryOption[]; accounts: AccountOption[] }) {
  const firstBank = accounts.find((account) => account.kind === "BANK") ?? accounts[0];
  const [kind, setKind] = useState<EntryKind>(initialKind);
  const [instance, setInstance] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(today, firstBank?.id ?? null));
  const restored = useRef(false);

  // Brouillon de l'onglet : relu une fois monté (le serveur ne le connaît pas), puis tenu à jour.
  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      const previous = readDraft(today, categories, accounts);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage du navigateur après le montage
      if (previous && isDirty(previous)) setDraft({ ...previous, accountId: previous.accountId ?? firstBank?.id ?? null });
      return;
    }
    writeDraft(draft);
  }, [draft, today, categories, accounts, firstBank?.id]);

  const switchKind = (next: EntryKind) => {
    setKind(next);
    setSaved(null);
    window.history.replaceState(null, "", `/nouveau?type=${next}`);
  };

  const onSaved = (message: string) => {
    setSaved(message);
    const fresh = emptyDraft(today, draft.accountId);
    setDraft(fresh);
    writeDraft(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Type de saisie" className="grid animate-rise grid-cols-4 gap-1 rounded-control bg-neutral-soft p-1 stagger-1">
        {KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            role="tab"
            aria-selected={kind === item.kind}
            onClick={() => switchKind(item.kind)}
            className={clsx(
              "min-h-11 rounded-field px-1 text-[14px] font-medium transition-[background-color,color,box-shadow] duration-fast ease-soft",
              kind === item.kind ? "bg-surface text-accent shadow-[0_1px_3px_rgb(42_26_30/0.12)]" : "text-nav hover:text-ink",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {saved ? (
        <Card className="flex animate-rise flex-col items-start gap-3" role="status">
          <p className="flex items-center gap-2 text-[17px] font-semibold text-income-strong">
            <CheckIcon size={20} strokeWidth={2.4} /> Enregistré
          </p>
          <p className="text-[15px] text-muted">{saved}</p>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row">
            <Button className="flex-1" onClick={() => { setSaved(null); setInstance((value) => value + 1); }}>
              Nouvelle saisie
            </Button>
            <Link href={movementsHref()} className={buttonClasses("secondary", "md", "flex-1")}>
              Voir les mouvements
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="animate-rise p-5! stagger-2 desk:p-7!">
          <KindForm key={`${kind}-${instance}`} kind={kind} today={today} categories={categories} accounts={accounts} draft={draft} setDraft={setDraft} onSaved={onSaved} />
        </Card>
      )}
    </div>
  );
}

function KindForm({
  kind,
  today,
  categories,
  accounts,
  draft,
  setDraft,
  onSaved,
}: {
  kind: EntryKind;
  today: string;
  categories: CategoryOption[];
  accounts: AccountOption[];
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  onSaved: (message: string) => void;
}) {
  const flow = kind === "depense" ? "EXPENSE" : "INCOME";
  const banks = accounts.filter((account) => account.kind === "BANK");
  const accountChoices = kind === "remise" ? banks : accounts;
  const firstBank = banks[0] ?? accounts[0];
  const methods: readonly PaymentMethod[] = kind === "depense" ? EXPENSE_METHODS : INCOME_METHODS;

  const [pending, startTransition] = useTransition();
  const update = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  // Valeurs vues par cet onglet : ce qui ne s'applique pas ici (carte pour une recette,
  // caisse pour une remise de chèques) prend la valeur par défaut, sans effacer le brouillon.
  const { amount, day, label, toAccountId, chequeCount, slipNumber } = draft;
  const categoryId = draft.categoryIds[flow];
  const accountId = draft.accountId && accountChoices.some((account) => account.id === draft.accountId) ? draft.accountId : (firstBank?.id ?? null);
  const accountIsCash = accounts.find((account) => account.id === accountId)?.kind === "CASH";
  const defaultMethod: PaymentMethod = accountIsCash ? "CASH" : kind === "depense" ? "CARD" : "TRANSFER";
  const method: PaymentMethod = draft.method && methods.includes(draft.method) ? draft.method : defaultMethod;

  const setAmount = (value: string) => update({ amount: value });
  const setDay = (value: string) => update({ day: value });
  const setLabel = (value: string) => update({ label: value });
  const setCategoryId = (id: string) => setDraft((current) => ({ ...current, categoryIds: { ...current.categoryIds, [flow]: id } }));
  const setAccountId = (id: string) => update({ accountId: id });
  const setToAccountId = (id: string) => update({ toAccountId: id });
  const setChequeCount = (value: string) => update({ chequeCount: value });
  const setSlipNumber = (value: string) => update({ slipNumber: value });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const cents = parseAmount(amount);
  const shownCategories = categories.filter((category) => category.type === flow);

  // La caisse, ce sont des espèces : on accorde le compte et le moyen de paiement.
  const pickAccount = (id: string) => {
    const account = accounts.find((item) => item.id === id);
    if (account?.kind === "CASH") update({ accountId: id, method: "CASH" });
    else update({ accountId: id, method: method === "CASH" ? (kind === "depense" ? "CARD" : "TRANSFER") : method });
  };
  const pickMethod = (next: PaymentMethod) => {
    const cash = accounts.find((item) => item.kind === "CASH");
    if (next === "CASH" && cash) update({ method: next, accountId: cash.id });
    else if (next !== "CASH" && accountIsCash && firstBank) update({ method: next, accountId: firstBank.id });
    else update({ method: next });
  };

  const submit = () => {
    if (pending) return;
    const local: Record<string, string> = {};
    if (cents === null || cents <= 0) local.amount = "Indiquez un montant (exemple : 45 ou 45,90).";
    if (kind !== "virement" && !categoryId) local.categoryId = "Choisissez une catégorie.";
    if (!accountId) local.accountId = "Choisissez un compte.";
    if (kind === "virement" && !toAccountId) local.toAccountId = "Choisissez le compte qui reçoit.";
    if (kind === "virement" && toAccountId && toAccountId === accountId) local.toAccountId = "Choisissez deux comptes différents.";
    if (kind === "remise" && !(Number(chequeCount) >= 1)) local.chequeCount = "Indiquez le nombre de chèques.";
    if ((kind === "depense" || kind === "recette") && !label.trim()) local.label = "Indiquez un libellé.";
    setErrors(local);
    setMessage(null);
    if (Object.keys(local).length) return;

    startTransition(async () => {
      const result =
        kind === "virement"
          ? await createTransfer({ day, fromAccountId: accountId, toAccountId, amount, label })
          : kind === "remise"
            ? await createChequeSlip({ day, accountId, categoryId, amount, chequeCount, slipNumber, label })
            : await createEntry({ type: flow, day, accountId, categoryId, label, amount, method, notes: null });
      if (result.ok) {
        const what = kind === "depense" ? "Dépense" : kind === "recette" ? "Recette" : kind === "remise" ? `Remise de ${chequeCount} chèque${Number(chequeCount) > 1 ? "s" : ""}` : "Virement";
        onSaved(`${what} de ${formatEuros(cents!)} enregistrée. Les soldes sont à jour.`);
      } else {
        setErrors(result.fieldErrors ?? {});
        setMessage(result.message);
      }
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-5"
    >
      <Field label="Montant" error={errors.amount}>
        {(control) => (
          <div className="relative">
            <input
              {...control}
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              autoFocus
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={clsx(FIELD_CLASSES, "py-4 pr-12 text-[32px] font-semibold tabular-nums")}
            />
            <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[26px] text-faint">€</span>
          </div>
        )}
      </Field>

      {kind === "remise" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre de chèques" error={errors.chequeCount}>
            {(control) => <input {...control} name="chequeCount" inputMode="numeric" value={chequeCount} onChange={(event) => setChequeCount(event.target.value.replace(/\D/g, ""))} className={FIELD_CLASSES} />}
          </Field>
          <Field label="N° du bordereau" hint="Facultatif" error={errors.slipNumber}>
            {(control) => <input {...control} name="slipNumber" autoComplete="off" maxLength={30} value={slipNumber} onChange={(event) => setSlipNumber(event.target.value)} className={FIELD_CLASSES} />}
          </Field>
        </div>
      ) : null}

      {kind !== "virement" ? (
        <fieldset>
          <legend className="text-sm text-nav">Catégorie</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {shownCategories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={categoryId === category.id}
                onClick={() => setCategoryId(category.id)}
                className={clsx("rounded-full border-2 transition-[border-color,scale] duration-fast ease-soft active:scale-[0.97]", categoryId === category.id ? "border-accent" : "border-transparent")}
              >
                <Badge tone={categoryTone(category.color)} className="gap-1 px-3.5 py-2 text-[14px]">
                  {categoryId === category.id ? <CheckIcon size={14} strokeWidth={2.6} /> : null}
                  {category.name}
                </Badge>
              </button>
            ))}
          </div>
          {shownCategories.length === 0 ? <p className="mt-2 text-sm text-muted">Aucune catégorie : ajoutez-en dans « Catégories ».</p> : null}
          {errors.categoryId ? <p role="alert" className="mt-1.5 text-sm text-accent">{errors.categoryId}</p> : null}
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="text-sm text-nav">{kind === "virement" ? "Depuis le compte" : kind === "remise" ? "Déposée sur" : "Compte"}</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {accountChoices.map((account) => (
            <Choice key={account.id} selected={accountId === account.id} onClick={() => (kind === "virement" ? setAccountId(account.id) : pickAccount(account.id))}>
              {account.name}
            </Choice>
          ))}
        </div>
        {errors.accountId ? <p role="alert" className="mt-1.5 text-sm text-accent">{errors.accountId}</p> : null}
      </fieldset>

      {kind === "virement" ? (
        <fieldset>
          <legend className="text-sm text-nav">Vers le compte</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {accounts.map((account) => (
              <Choice key={account.id} selected={toAccountId === account.id} onClick={() => setToAccountId(account.id)}>
                {account.name}
              </Choice>
            ))}
          </div>
          {errors.toAccountId ? <p role="alert" className="mt-1.5 text-sm text-accent">{errors.toAccountId}</p> : null}
        </fieldset>
      ) : null}

      {kind === "depense" || kind === "recette" ? (
        <fieldset>
          <legend className="text-sm text-nav">Payé par</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {methods.map((item) => (
              <Choice key={item} selected={method === item} onClick={() => pickMethod(item)}>
                {METHOD_LABELS[item]}
              </Choice>
            ))}
          </div>
        </fieldset>
      ) : null}

      <Field label={kind === "depense" || kind === "recette" ? "Libellé" : "Libellé (facultatif)"} error={errors.label}>
        {(control) => (
          <input
            {...control}
            name="label"
            autoComplete="off"
            maxLength={80}
            placeholder={kind === "depense" ? "Ex. Abonnement SNCF" : kind === "recette" ? "Ex. Subvention de la mairie" : kind === "remise" ? "Ex. Cours d’arabe, 2e versement" : "Ex. Dépôt d’espèces à la banque"}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className={FIELD_CLASSES}
          />
        )}
      </Field>

      <Field label="Date" error={errors.day}>
        {(control) => <input {...control} type="date" name="day" max={today} value={day} onChange={(event) => setDay(event.target.value)} className={FIELD_CLASSES} />}
      </Field>

      <FormAlert message={message} />

      <Button type="submit" size="lg" aria-disabled={pending} className="w-full py-4 text-[17px]">
        {pending ? <Spinner /> : null}
        Enregistrer{cents ? ` ${formatEuros(cents)}` : ""}
      </Button>
    </form>
  );
}
