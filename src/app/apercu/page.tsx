import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export const metadata: Metadata = { title: "Aperçu téléphone" };

/**
 * Pour présenter l'application depuis un ordinateur : l'application elle-même,
 * affichée dans un cadre à la taille d'un téléphone (390 × 844). Même origine
 * uniquement (`frame-ancestors 'self'`) ; la session est celle de l'ordinateur.
 */
export default function PhonePreviewPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-page px-4 py-6">
      <div className="flex animate-rise items-center gap-3">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-field border border-line bg-surface px-4 py-2.5 text-sm text-nav no-underline transition-[border-color,color,scale] duration-fast ease-soft hover:border-line-strong hover:text-ink active:scale-[0.97]"
        >
          <ArrowRightIcon size={16} className="rotate-180" />
          Version ordinateur
        </Link>
        <ThemeToggle compact />
      </div>
      {/* Contour fin façon téléphone, avec l'encoche en pastille en haut. */}
      <div className="relative animate-rise overflow-hidden rounded-[56px] border-[3px] border-ink bg-surface pb-4 pt-11 stagger-1">
        <span aria-hidden="true" className="absolute left-1/2 top-3 h-[26px] w-[96px] -translate-x-1/2 rounded-full bg-ink" />
        <iframe
          src="/"
          title="Ikra compta sur téléphone"
          className="block h-[min(800px,calc(100dvh-180px))] w-[390px] bg-page"
        />
      </div>
    </div>
  );
}
