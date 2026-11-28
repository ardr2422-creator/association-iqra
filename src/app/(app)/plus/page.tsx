import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, CategoriesIcon, ReceiptIcon, SettingsIcon } from "@/components/icons";
import { LogoutButton } from "@/components/shell/logout-button";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Plus" };

const LINKS = [
  { href: "/categories", label: "Catégories", hint: "Les postes de dépenses et de recettes", icon: CategoriesIcon },
  { href: "/recus", label: "Reçus", hint: "Les reçus faits pour les dons et cotisations", icon: ReceiptIcon },
  { href: "/parametres", label: "Paramètres", hint: "L’association, les comptes, la démonstration", icon: SettingsIcon },
];

export default function MorePage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="animate-rise text-[26px] font-semibold leading-tight tracking-[-0.5px]">Plus</h1>
      <Card className="animate-rise p-0! stagger-1">
        <ul>
          {LINKS.map(({ href, label, hint, icon: Icon }) => (
            <li key={href} className="border-b border-divider last:border-b-0">
              <Link href={href} className="flex items-center gap-4 px-5 py-4 text-ink no-underline hover:bg-primary-soft/40 hover:text-ink">
                <span className="flex size-10 items-center justify-center rounded-field bg-primary-soft text-accent"><Icon size={20} /></span>
                <span className="flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="text-[13px] text-muted">{hint}</span>
                </span>
                <ArrowRightIcon size={18} className="text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex animate-rise flex-col gap-2 stagger-2">
        <ThemeToggle />
        <LogoutButton className="border border-line bg-surface" />
      </div>
    </div>
  );
}
