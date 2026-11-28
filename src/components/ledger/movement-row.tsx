import clsx from "clsx";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { categoryTone } from "@/lib/categories";
import { formatDay, formatEuros } from "@/lib/format";
import type { MovementView } from "@/lib/views";

/** Pastille de couleur de la catégorie (version réduite à un point). */
const TONE_DOT: Record<BadgeTone, string> = {
  amber: "bg-amber-line",
  late: "bg-accent",
  income: "bg-income",
  neutral: "bg-faint",
  primary: "bg-primary",
  sand: "bg-tag-sand-ink",
  violet: "bg-tag-violet-ink",
};

/** Montant signé : « + 120,00 € » en vert, « − 45,00 € » en bordeaux, « 400,00 € » pour un virement. */
export function MovementAmount({ item, className }: { item: MovementView; className?: string }) {
  const sign = item.type === "INCOME" ? "+ " : item.type === "EXPENSE" ? "− " : "";
  return (
    <span
      className={clsx(
        "whitespace-nowrap font-semibold tabular-nums",
        item.cancelled ? "text-faint line-through" : item.type === "INCOME" ? "text-income" : item.type === "EXPENSE" ? "text-accent" : "text-nav",
        className,
      )}
    >
      {sign}
      {formatEuros(item.amountCents)}
    </span>
  );
}

/** Le contenu d'une ligne du journal (sans le conteneur cliquable). */
export function MovementRowContent({ item, showDay = false }: { item: MovementView; showDay?: boolean }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={clsx(
          "flex size-10 shrink-0 items-center justify-center rounded-full text-[17px] font-semibold",
          item.type === "INCOME" ? "bg-income-soft text-income-strong" : item.type === "EXPENSE" ? "bg-late-soft text-accent" : "bg-neutral-soft text-nav",
        )}
      >
        {item.type === "INCOME" ? "+" : item.type === "EXPENSE" ? "−" : "⇄"}
      </span>
      <span className="min-w-0 flex-1">
        <span className={clsx("line-clamp-2 font-medium leading-snug", item.cancelled && "text-faint line-through")}>{item.label}</span>
        <span className="mt-0.5 block truncate text-[13px] leading-snug text-muted">
          {item.categoryName ? (
            <span className={clsx("mr-1.5 inline-block size-2 rounded-full align-middle", TONE_DOT[categoryTone(item.categoryColor ?? "")])} aria-hidden="true" />
          ) : null}
          {[showDay ? formatDay(item.day) : null, item.categoryName, item.kind === "transfer" ? item.methodLabel : item.accountName].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <MovementAmount item={item} />
        {item.cancelled ? <Badge tone="neutral" className="px-2 py-0.5 text-[12px]">Annulé</Badge> : null}
        {item.receipt && !item.cancelled ? <span className="text-[12px] text-muted">Reçu {item.receipt.number}</span> : null}
      </span>
    </>
  );
}
