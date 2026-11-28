import type { ComponentType, SVGProps } from "react";
import {
  CategoriesIcon,
  ChartIcon,
  DashboardIcon,
  MoreIcon,
  ReceiptIcon,
  SettingsIcon,
  TransfersIcon,
} from "@/components/icons";

export type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
};

/** Menu de l'ordinateur (colonne de gauche). */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: DashboardIcon },
  { href: "/mouvements", label: "Mouvements", icon: TransfersIcon },
  { href: "/bilans", label: "Bilans", icon: ChartIcon },
  { href: "/categories", label: "Catégories", icon: CategoriesIcon },
  { href: "/recus", label: "Reçus", icon: ReceiptIcon },
];

/** Barre du bas sur téléphone, de part et d'autre du bouton « + ». */
export const TAB_ITEMS_LEFT: NavItem[] = [
  { href: "/", label: "Accueil", icon: DashboardIcon },
  { href: "/mouvements", label: "Mouvements", icon: TransfersIcon },
];
export const TAB_ITEMS_RIGHT: NavItem[] = [
  { href: "/bilans", label: "Bilans", icon: ChartIcon },
  { href: "/plus", label: "Plus", icon: MoreIcon },
];

export const SETTINGS_HREF = "/parametres";
export const SETTINGS_ITEM: NavItem = { href: SETTINGS_HREF, label: "Paramètres", icon: SettingsIcon };
export const LOGIN_HREF = "/connexion";
export const NEW_HREF = "/nouveau";

/** Pages rangées sous « Plus » sur téléphone. */
export const MORE_PATHS = ["/plus", "/categories", "/recus", "/parametres"];

/** Vrai si `pathname` correspond à l'entrée de menu (ou à l'une de ses sous-pages). */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/plus") return MORE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  return pathname === href || pathname.startsWith(`${href}/`);
}
