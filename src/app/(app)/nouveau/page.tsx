import { Suspense } from "react";
import type { Metadata } from "next";
import { EntryForm } from "@/components/ledger/entry-form";
import { Skeleton } from "@/components/ui/skeleton";
import { listCategories } from "@/lib/data/categories";
import { listAccounts } from "@/lib/data/ledger";
import { todayIsoDay } from "@/lib/days";
import type { EntryKind } from "@/lib/routes";

export const metadata: Metadata = { title: "Nouvelle saisie" };

const KINDS: EntryKind[] = ["depense", "recette", "remise", "virement"];

export default function NewEntryPage({ searchParams }: PageProps<"/nouveau">) {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <h1 className="animate-rise text-[26px] font-semibold leading-tight tracking-[-0.5px] desk:text-[32px]">Nouvelle saisie</h1>
      <Suspense fallback={<Skeleton className="h-[640px] rounded-card" />}>
        <NewEntryContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewEntryContent({ searchParams }: Pick<PageProps<"/nouveau">, "searchParams">) {
  const [{ type }, categories, accounts] = await Promise.all([searchParams, listCategories(), listAccounts()]);
  const kind = KINDS.includes(type as EntryKind) ? (type as EntryKind) : "depense";
  return (
    <EntryForm
      initialKind={kind}
      today={todayIsoDay()}
      categories={categories.filter((category) => !category.archived).map(({ id, name, type: flow, color }) => ({ id, name, type: flow, color }))}
      accounts={accounts.map(({ id, name, kind: accountKind }) => ({ id, name, kind: accountKind }))}
    />
  );
}
