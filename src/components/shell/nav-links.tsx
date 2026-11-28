"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { motion } from "motion/react";
import { PlusIcon } from "@/components/icons";
import { isActivePath, NAV_ITEMS, NEW_HREF, SETTINGS_ITEM, TAB_ITEMS_LEFT, TAB_ITEMS_RIGHT, type NavItem } from "@/lib/navigation";

const PILL = { type: "spring", visualDuration: 0.34, bounce: 0.16 } as const;

/** Menu de l'ordinateur : une pastille glisse d'une entrée à l'autre. */
export function SideNav() {
  const pathname = usePathname();
  return (
    <>
      <Link
        href={NEW_HREF}
        className="mb-4 flex items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[15px] font-medium text-on-primary no-underline transition-[background-color,scale] duration-fast ease-soft hover:bg-primary-hover hover:text-on-primary active:scale-[0.97]"
      >
        <PlusIcon size={18} /> Nouvelle saisie
      </Link>
      {NAV_ITEMS.map((item) => (
        <SideLink key={item.href} item={item} active={isActivePath(pathname, item.href)} />
      ))}
      <SideLink item={SETTINGS_ITEM} active={isActivePath(pathname, SETTINGS_ITEM.href)} className="mt-auto" />
    </>
  );
}

function SideLink({ item, active, className }: { item: NavItem; active: boolean; className?: string }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "group relative flex items-center gap-3 rounded-field px-4 py-3 text-[15px] leading-tight no-underline transition-colors duration-fast ease-soft",
        active ? "font-medium text-accent" : "text-nav hover:text-ink",
        className,
      )}
    >
      {active ? (
        <motion.span layoutId="side-pill" aria-hidden="true" className="absolute inset-0 rounded-field bg-primary-soft" transition={PILL} />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 rounded-field bg-primary-soft opacity-0 transition-opacity duration-fast ease-soft group-hover:opacity-60" />
      )}
      <Icon className="relative shrink-0" />
      <span className="relative">{item.label}</span>
    </Link>
  );
}

/** Barre du bas sur téléphone : 4 onglets et le bouton « + » au centre. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Menu principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur desk:hidden"
    >
      <div className="mx-auto grid max-w-[560px] grid-cols-5 items-end px-2 pt-1.5">
        {TAB_ITEMS_LEFT.map((item) => (
          <Tab key={item.href} item={item} active={isActivePath(pathname, item.href)} />
        ))}
        <div className="flex justify-center pb-2">
          <Link
            href={NEW_HREF}
            aria-label="Nouvelle saisie"
            className="-mt-6 flex size-[60px] items-center justify-center rounded-full bg-primary text-on-primary no-underline shadow-float ring-4 ring-surface transition-[background-color,scale] duration-fast ease-soft hover:bg-primary-hover hover:text-on-primary active:scale-[0.94]"
          >
            <PlusIcon size={28} strokeWidth={2.2} />
          </Link>
        </div>
        {TAB_ITEMS_RIGHT.map((item) => (
          <Tab key={item.href} item={item} active={isActivePath(pathname, item.href)} />
        ))}
      </div>
    </nav>
  );
}

function Tab({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "relative flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-field text-[12px] leading-tight no-underline transition-colors duration-fast ease-soft",
        active ? "font-medium text-accent" : "text-nav",
      )}
    >
      {active ? (
        <motion.span layoutId="tab-pill" aria-hidden="true" className="absolute inset-x-2 inset-y-1 rounded-field bg-primary-soft" transition={PILL} />
      ) : null}
      <Icon size={22} className="relative" />
      <span className="relative">{item.label}</span>
    </Link>
  );
}
