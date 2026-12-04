"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveSettings } from "@/app/(app)/parametres/actions";
import { DemoSection } from "@/components/settings/demo-section";
import { Card, CardTitle } from "@/components/ui/card";
import { FIELD_CLASSES } from "@/components/ui/field";
import { CheckIcon } from "@/components/icons";
import { Field, FormAlert, Spinner } from "@/components/ui/form";
import { amountInputValue } from "@/lib/payments";
import type { SettingsView } from "@/lib/views";

/** Solde de départ tel qu'on le saisit : « 1500 », « 1500,50 », « -200 ». */
function balanceText(cents: number): string {
  if (cents === 0) return "";
  return cents < 0 ? `-${amountInputValue(-cents)}` : amountInputValue(cents);
}

type Status = "idle" | "waiting" | "saving" | "saved" | "error";

/** Délai après la dernière frappe avant l'enregistrement automatique. */
const AUTOSAVE_DELAY = 700;

export function SettingsBoard({ settings }: { settings: SettingsView }) {
  const [values, setValues] = useState({
    associationName: settings.associationName,
    address: settings.address ?? "",
    postalCode: settings.postalCode ?? "",
    city: settings.city ?? "",
    email: settings.email ?? "",
    phone: settings.phone ?? "",
    rna: settings.rna ?? "",
    treasurerName: settings.treasurerName ?? "",
  });
  const [accounts, setAccounts] = useState(settings.accounts.map((account) => ({ id: account.id, name: account.name, openingBalance: balanceText(account.openingBalanceCents) })));
  const [changes, setChanges] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  /** Modifications pas encore envoyées au serveur. */
  const pendingRef = useRef<Parameters<typeof saveSettings>[0] | null>(null);
  const sequence = useRef(0);

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setChanges((count) => count + 1);
    setStatus("waiting");
  };
  const setAccount = (index: number, key: "name" | "openingBalance") => (event: { target: { value: string } }) => {
    setAccounts((current) => current.map((account, i) => (i === index ? { ...account, [key]: event.target.value } : account)));
    setChanges((count) => count + 1);
    setStatus("waiting");
  };

  const save = useCallback((payload: Parameters<typeof saveSettings>[0]) => {
    const id = ++sequence.current;
    setStatus("saving");
    saveSettings(payload).then(
      (result) => {
        if (id !== sequence.current) return; // une saisie plus récente est déjà partie
        if (result.ok) {
          setStatus("saved");
          setError(null);
          setFieldErrors({});
        } else {
          setStatus("error");
          setError(result.message);
          setFieldErrors(result.fieldErrors ?? {});
        }
      },
      () => {
        if (id !== sequence.current) return;
        setStatus("error");
        setError("Enregistrement impossible : vérifiez la connexion, puis modifiez un champ pour réessayer.");
      },
    );
  }, []);

  // Enregistrement automatique : peu après la dernière frappe, sans bouton à chercher.
  useEffect(() => {
    if (changes === 0) return;
    pendingRef.current = { ...values, accounts: accounts.map((account) => ({ ...account, openingBalance: account.openingBalance.trim() || "0" })) };
    const timer = window.setTimeout(() => {
      const payload = pendingRef.current;
      pendingRef.current = null;
      if (payload) save(payload);
    }, AUTOSAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [changes, values, accounts, save]);

  // On change de page (ou l'onglet se ferme) avant la fin du délai : on enregistre tout de suite.
  useEffect(() => {
    const flush = () => {
      const payload = pendingRef.current;
      pendingRef.current = null;
      if (payload) void saveSettings(payload);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // Un champ refusé reçoit le focus, une fois par refus.
  useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) return;
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field && document.activeElement !== field && !formRef.current?.contains(document.activeElement)) field.focus();
  }, [fieldErrors]);

  const cityLine = [values.postalCode.trim(), values.city.trim()].filter(Boolean).join(" ");
  const contactLine = [values.email.trim(), values.phone.trim()].filter(Boolean).join(" · ");
  const addressLines = [...values.address.split("\n").map((line) => line.trim()), cityLine].filter(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-5"
      >
        <SaveStatus status={status} />
        <Card as="section" className="animate-rise stagger-1" aria-labelledby="titre-association">
          <CardTitle id="titre-association">L&apos;association</CardTitle>
          <p className="mt-1 text-[15px] text-muted">
            Ces informations sont reprises en tête des prochains reçus. Les reçus déjà émis ne
            changent pas.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Nom de l'association" error={fieldErrors.associationName} className="sm:col-span-2">
              {(control) => (
                <input {...control} name="associationName" type="text" required maxLength={80} autoComplete="organization" value={values.associationName} onChange={set("associationName")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="Adresse" error={fieldErrors.address} className="sm:col-span-2">
              {(control) => (
                <textarea {...control} name="address" rows={2} maxLength={200} autoComplete="street-address" value={values.address} onChange={set("address")} className={`${FIELD_CLASSES} resize-y`} />
              )}
            </Field>
            <Field label="Code postal" error={fieldErrors.postalCode}>
              {(control) => (
                <input {...control} name="postalCode" type="text" inputMode="numeric" maxLength={10} autoComplete="postal-code" value={values.postalCode} onChange={set("postalCode")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="Ville" error={fieldErrors.city}>
              {(control) => (
                <input {...control} name="city" type="text" maxLength={60} autoComplete="address-level2" value={values.city} onChange={set("city")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="Email de l'association" error={fieldErrors.email}>
              {(control) => (
                <input {...control} name="email" type="email" maxLength={120} autoComplete="off" value={values.email} onChange={set("email")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="Téléphone" error={fieldErrors.phone}>
              {(control) => (
                <input {...control} name="phone" type="tel" maxLength={30} autoComplete="off" value={values.phone} onChange={set("phone")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="N° RNA" hint="Ex. W691234567" error={fieldErrors.rna}>
              {(control) => (
                <input {...control} name="rna" type="text" maxLength={20} autoComplete="off" value={values.rna} onChange={set("rna")} className={FIELD_CLASSES} />
              )}
            </Field>
            <Field label="Nom du trésorier ou de la trésorière" hint="Imprimé sous la signature des reçus." error={fieldErrors.treasurerName}>
              {(control) => (
                <input {...control} name="treasurerName" type="text" maxLength={80} autoComplete="off" value={values.treasurerName} onChange={set("treasurerName")} className={FIELD_CLASSES} />
              )}
            </Field>
          </div>

          <div className="mt-5 rounded-field border border-line bg-page px-5 py-4" aria-label="Aperçu de l'en-tête des reçus">
            <p className="text-[13px] text-muted">Aperçu de l&apos;en-tête des reçus</p>
            <p className="mt-2 break-words border-b-2 border-accent pb-2 text-[22px] font-semibold leading-tight tracking-[-0.3px] text-accent">
              {values.associationName.trim() || "Nom de l'association"}
            </p>
            <p className="mt-2 break-words text-[13px] leading-relaxed text-nav">
              {addressLines.length === 0 && !contactLine && !values.rna.trim() ? (
                <span className="text-faint">Adresse, email, téléphone et n° RNA apparaîtront ici.</span>
              ) : null}
              {addressLines.map((line, index) => (
                <span key={index} className="block">
                  {line}
                </span>
              ))}
              {contactLine ? <span className="block">{contactLine}</span> : null}
              {values.rna.trim() ? <span className="block">N° RNA : {values.rna.trim()}</span> : null}
            </p>
          </div>
        </Card>

        <Card as="section" id="comptes" className="animate-rise scroll-mt-20 stagger-2" aria-labelledby="titre-comptes">
          <CardTitle id="titre-comptes">Les comptes</CardTitle>
          <p className="mt-1 text-[15px] text-muted">
            Le solde de chaque compte au moment où vous commencez à utiliser l’application (par exemple au 1er janvier).
            Les mouvements saisis s’ajoutent ensuite pour donner le solde actuel. Tout est enregistré
            automatiquement.
          </p>
          <div className="mt-5 flex flex-col gap-4">
            {accounts.map((account, index) => (
              <div key={account.id} className="grid grid-cols-[1fr_150px] gap-3">
                <Field label="Nom du compte" error={fieldErrors[`accounts.${index}.name`]}>
                  {(control) => <input {...control} type="text" maxLength={40} autoComplete="off" value={account.name} onChange={setAccount(index, "name")} className={FIELD_CLASSES} />}
                </Field>
                <Field label="Solde de départ" error={fieldErrors[`accounts.${index}.openingBalance`]}>
                  {(control) => <input {...control} type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" value={account.openingBalance} onChange={setAccount(index, "openingBalance")} className={FIELD_CLASSES} />}
                </Field>
              </div>
            ))}
          </div>
        </Card>

        <FormAlert message={error} />
      </form>

      <DemoSection demoMode={settings.demoMode} empty={settings.empty} />
    </div>
  );
}

/** Toujours visible en haut de l'écran : on sait si ce qu'on vient de taper est enregistré. */
function SaveStatus({ status }: { status: Status }) {
  const text =
    status === "waiting" || status === "saving"
      ? "Enregistrement…"
      : status === "saved"
        ? "Modifications enregistrées"
        : status === "error"
          ? "Pas enregistré : voir le message en bas"
          : "Les modifications sont enregistrées automatiquement";
  return (
    <p
      role="status"
      className="sticky top-[68px] z-10 desk:top-4 flex min-h-10 items-center gap-2 self-start rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-muted shadow-[0_1px_3px_rgb(42_26_30/0.10)]"
    >
      {status === "waiting" || status === "saving" ? <Spinner /> : status === "saved" ? <CheckIcon size={16} strokeWidth={2.4} className="text-income-strong" /> : null}
      <span className={status === "saved" ? "text-income-strong" : status === "error" ? "text-accent" : undefined}>{text}</span>
    </p>
  );
}
