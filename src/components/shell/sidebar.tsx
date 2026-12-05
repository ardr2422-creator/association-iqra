import { Suspense } from "react";
import Link from "next/link";
import { PhoneIcon } from "@/components/icons";
import { LogoutButton } from "./logout-button";
import { SideNav, TabBar } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

/**
 * Sur téléphone (l'usage principal) : un bandeau fin en haut et une barre
 * d'onglets en bas, avec le bouton « + » au centre. Sur ordinateur : une
 * colonne fixe à gauche.
 */
export function Sidebar() {
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur desk:hidden">
        <Wordmark />
        <ThemeToggle compact />
      </header>

      <aside className="hidden desk:fixed desk:inset-y-0 desk:left-0 desk:z-20 desk:flex desk:w-[260px] desk:flex-col desk:gap-1.5 desk:overflow-y-auto desk:border-r desk:border-line desk:bg-surface desk:px-5 desk:py-8">
        <div className="px-4 pb-7">
          <Wordmark />
        </div>
        <nav aria-label="Menu" className="flex flex-1 flex-col gap-1.5">
          <Suspense fallback={null}>
            <SideNav />
          </Suspense>
        </nav>
        <div className="flex flex-col gap-1.5 pt-1.5">
          <Link
            href="/apercu"
            className="flex items-center gap-3 rounded-field border border-line bg-page px-4 py-3 text-sm leading-tight text-nav no-underline transition-[background-color,border-color,color,scale] duration-fast ease-soft hover:border-line-strong hover:text-ink active:scale-[0.97]"
          >
            <PhoneIcon size={18} className="shrink-0" />
            Aperçu téléphone
          </Link>
          <ThemeToggle />
          <LogoutButton />
        </div>
      </aside>

      <Suspense fallback={null}>
        <TabBar />
      </Suspense>
    </>
  );
}

function Wordmark() {
  return (
    <Link href="/" className="-my-2 rounded-md py-2 text-[26px] font-semibold leading-none tracking-[-0.5px] text-accent no-underline">
      Ikra
      <span className="ml-2 text-[15px] font-normal tracking-normal text-faint">compta</span>
    </Link>
  );
}
