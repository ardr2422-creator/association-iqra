/**
 * Lignes du compte de résultat, reprises du modèle utilisé par l'association
 * (plan comptable associatif). Chaque catégorie de recette ou de dépense est
 * rattachée à une ligne : le compte de résultat se remplit tout seul.
 */
import type { FlowType } from "@/lib/categories";

export type AccountGroup = { code: string; label: string; type: FlowType };
export type AccountLine = { id: string; label: string; group: string };

export const ACCOUNT_GROUPS: AccountGroup[] = [
  { code: "60", label: "60 - Achats", type: "EXPENSE" },
  { code: "61", label: "61 - Services extérieurs", type: "EXPENSE" },
  { code: "62", label: "62 - Autres services extérieurs", type: "EXPENSE" },
  { code: "63", label: "63 - Impôts et taxes", type: "EXPENSE" },
  { code: "64", label: "64 - Charges de personnel", type: "EXPENSE" },
  { code: "65", label: "65 - Autres charges de gestion courante", type: "EXPENSE" },
  { code: "66", label: "66 - Charges financières", type: "EXPENSE" },
  { code: "67", label: "67 - Charges exceptionnelles", type: "EXPENSE" },
  { code: "68", label: "68 - Dotation aux amortissements", type: "EXPENSE" },
  { code: "70", label: "70 - Vente de produits finis, de marchandises, prestations de services", type: "INCOME" },
  { code: "74", label: "74 - Subventions d’exploitation", type: "INCOME" },
  { code: "75", label: "75 - Autres produits de gestion courante", type: "INCOME" },
  { code: "76", label: "76 - Produits financiers", type: "INCOME" },
  { code: "77", label: "77 - Produits exceptionnels", type: "INCOME" },
  { code: "78", label: "78 - Reprises sur amortissements et provisions", type: "INCOME" },
];

export const ACCOUNT_LINES: AccountLine[] = [
  { id: "6040", label: "6040 - Prestations de services", group: "60" },
  { id: "6010", label: "6010-6050 - Achats matières premières et fournitures", group: "60" },
  { id: "6130", label: "6130 - Locations (salles, matériel)", group: "61" },
  { id: "6160", label: "6160 - Assurance", group: "61" },
  { id: "6110", label: "6110-6180 - Téléphone / Divers", group: "61" },
  { id: "6211", label: "6211-6226 - Rémunérations intermédiaires et honoraires", group: "62" },
  { id: "6251", label: "6251-6256 - Déplacements, missions", group: "62" },
  { id: "6260", label: "6260-6280 - Services bancaires, autres", group: "62" },
  { id: "6064", label: "Fournitures de bureau", group: "62" },
  { id: "6300", label: "63 - Impôts et taxes", group: "63" },
  { id: "6411", label: "6411 - Salaires et traitements", group: "64" },
  { id: "6450", label: "6450 - Charges sociales", group: "64" },
  { id: "6500", label: "65 - Autres charges de gestion courante", group: "65" },
  { id: "6600", label: "66 - Charges financières", group: "66" },
  { id: "6700", label: "67 - Charges exceptionnelles", group: "67" },
  { id: "6800", label: "68 - Dotation aux amortissements", group: "68" },
  { id: "7000", label: "70 - Ventes, prestations de services (cours, sorties…)", group: "70" },
  { id: "7442", label: "7442 - Département", group: "74" },
  { id: "7410", label: "7410-7417-7419 - État (DRAC…)", group: "74" },
  { id: "7441", label: "7441 - Région", group: "74" },
  { id: "7443", label: "7443 - Commune(s) / Mairie", group: "74" },
  { id: "7450", label: "Europe (FSE, FEADER, FEDER, FEAMP)", group: "74" },
  { id: "7445", label: "7445 - Intercommunalités (EPCI, Métropole)", group: "74" },
  { id: "7451", label: "Organismes sociaux CAF-MSA", group: "74" },
  { id: "7418", label: "7418 - Agence de services et de paiement (emplois aidés)", group: "74" },
  { id: "7480", label: "Autres financements publics (ex. FSL)", group: "74" },
  { id: "7460", label: "7460 - Autres financements privés (don, mécénat…)", group: "74" },
  { id: "7500", label: "75 - Cotisations, dons manuels ou legs", group: "75" },
  { id: "7600", label: "76 - Produits financiers", group: "76" },
  { id: "7700", label: "77 - Versements / dépôts exceptionnels", group: "77" },
  { id: "7800", label: "78 - Reprises sur amortissements et provisions", group: "78" },
];

export const ACCOUNT_LINE_IDS = ACCOUNT_LINES.map((line) => line.id);

export function lineInfo(id: string): AccountLine | undefined {
  return ACCOUNT_LINES.find((line) => line.id === id);
}

export function groupOf(line: AccountLine): AccountGroup {
  return ACCOUNT_GROUPS.find((group) => group.code === line.group)!;
}

/** Les lignes possibles pour une catégorie d'entrée ou de sortie. */
export function linesFor(type: FlowType): AccountLine[] {
  return ACCOUNT_LINES.filter((line) => groupOf(line).type === type);
}

/** Ligne par défaut d'une nouvelle catégorie. */
export function defaultLine(type: FlowType): string {
  return type === "INCOME" ? "7000" : "6110";
}
