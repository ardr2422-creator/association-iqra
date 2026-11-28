import { Suspense } from "react";
import type { Metadata } from "next";
import { MovementsBoard } from "@/components/ledger/movements-board";
import { Skeleton } from "@/components/ui/skeleton";
import { listMonthMovements } from "@/lib/data/ledger";

export const metadata: Metadata = { title: "Mouvements" };

export default function MovementsPage({ searchParams }: PageProps<"/mouvements">) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="animate-rise text-[26px] font-semibold leading-tight tracking-[-0.5px] desk:text-[32px]">Mouvements</h1>
      <Suspense fallback={<Skeleton className="h-[620px] rounded-card" />}>
        <MovementsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MovementsContent({ searchParams }: Pick<PageProps<"/mouvements">, "searchParams">) {
  const { mois } = await searchParams;
  const data = (typeof mois === "string" ? await listMonthMovements(mois) : null) ?? (await listMonthMovements(undefined));
  if (!data) return null;
  return <MovementsBoard key={data.month} month={data.month} today={data.today} items={data.items} totals={data.totals} />;
}
