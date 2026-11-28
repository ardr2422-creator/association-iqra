import { renderInternalReport, renderResultStatement } from "@/components/reports/report-pdf";
import { getAnnualReport, getResultStatement, parseYear } from "@/lib/data/ledger";
import { todayIsoDay } from "@/lib/days";

/*
 * Les bilans en PDF. Les lectures vérifient la session (sans session : retour à
 * la connexion). Jamais mis en cache.
 */
const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const view = params.get("vue") === "resultat" ? "resultat" : "interieur";
  const year = parseYear(params.get("annee") ?? undefined, todayIsoDay());
  if (!year) return new Response("Année invalide.", { status: 400, headers: { ...NO_STORE, "content-type": "text/plain; charset=utf-8" } });

  let pdf: Buffer;
  try {
    if (view === "resultat") {
      pdf = await renderResultStatement(await getResultStatement(year));
    } else {
      const statement = await getResultStatement(year);
      pdf = await renderInternalReport(await getAnnualReport(year), statement.associationName);
    }
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error; // redirection vers la connexion
    console.error("[bilans] génération du PDF impossible", error);
    return new Response("Le bilan n'a pas pu être généré. Réessayez dans un instant.", { status: 500, headers: { ...NO_STORE, "content-type": "text/plain; charset=utf-8" } });
  }
  const name = view === "resultat" ? `compte-de-resultat-${year}.pdf` : `bilan-${year}.pdf`;
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      ...NO_STORE,
      "content-type": "application/pdf",
      "content-length": String(pdf.byteLength),
      "content-disposition": `inline; filename="${name}"`,
      "x-content-type-options": "nosniff",
    },
  });
}
