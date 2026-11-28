import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatEuros, formatMonthTitle } from "@/lib/format";
import type { AnnualReport, ResultStatement } from "@/lib/views";

/*
 * Les deux bilans en PDF, sur le modèle des documents de l'association :
 * le bilan annuel (compta intérieure) et le compte de résultat (compta
 * extérieure). Police Helvetica, intégrée au format PDF.
 */

const INK = "#2A1A1E";
const MUTED = "#6B5A5E";
const LINE = "#D9CDD0";
const BORDEAUX = "#7A1F35";
const SOFT = "#F3E9EB";

const plain = (text: string) => text.replace(/[   ]/g, " ");
const eur = (cents: number) => plain(formatEuros(cents));

const s = StyleSheet.create({
  page: { padding: 32, fontFamily: "Helvetica", fontSize: 9, color: INK },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 14 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 16 },
  sub: { fontSize: 9, color: MUTED, marginTop: 3 },
  summary: { fontSize: 9, color: MUTED, textAlign: "right", lineHeight: 1.5 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE },
  th: { backgroundColor: INK, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 8, paddingVertical: 5, paddingHorizontal: 4, textAlign: "center" },
  td: { paddingVertical: 4.5, paddingHorizontal: 4, textAlign: "right" },
  total: { backgroundColor: INK, color: "#FFFFFF", fontFamily: "Helvetica-Bold" },
  section: { marginTop: 16, fontFamily: "Helvetica-Bold", fontSize: 11, marginBottom: 6 },
  foot: { position: "absolute", bottom: 18, left: 32, right: 32, fontSize: 7.5, color: MUTED, textAlign: "center" },
});

export function InternalReportPdf({ report, associationName }: { report: AnnualReport; associationName: string }) {
  const balance = report.totals.incomeCents - report.totals.expenseCents;
  const accounts = report.accounts;
  const monthCol = 70;
  const cell = (n: number) => ({ width: `${100 / n}%` });
  const valueCols = accounts.length * 2 + 3;
  return (
    <Document title={`Bilan ${report.year}`} author={associationName} creator="Iqra Compta" producer="Iqra Compta" language="fr-FR">
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.title}>BILAN COMPTABLE ANNUEL — {plain(associationName).toUpperCase()} {report.year}</Text>
            <Text style={s.sub}>Compta intérieure · recettes et dépenses par compte, mois par mois · virements entre comptes exclus</Text>
          </View>
          <Text style={s.summary}>
            Total recettes : {eur(report.totals.incomeCents)} | Total dépenses : {eur(report.totals.expenseCents)}{"\n"}Solde : {eur(balance)}
          </Text>
        </View>

        <View style={{ flexDirection: "row" }}>
          <Text style={[s.th, { width: monthCol }]}> </Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {accounts.map((account) => (
              <Text key={account.id} style={[s.th, { width: `${(200 / valueCols)}%`, borderLeftWidth: 1, borderLeftColor: "#FFFFFF" }]}>{plain(account.name).toUpperCase()}</Text>
            ))}
            <Text style={[s.th, { width: `${300 / valueCols}%`, borderLeftWidth: 1, borderLeftColor: "#FFFFFF" }]}>TOTAUX</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row" }}>
          <Text style={[s.th, { width: monthCol }]}>MOIS</Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {accounts.flatMap((account) => [
              <Text key={`${account.id}-r`} style={[s.th, cell(valueCols), { borderLeftWidth: 1, borderLeftColor: "#FFFFFF" }]}>Recettes</Text>,
              <Text key={`${account.id}-d`} style={[s.th, cell(valueCols)]}>Dépenses</Text>,
            ])}
            <Text style={[s.th, cell(valueCols), { borderLeftWidth: 1, borderLeftColor: "#FFFFFF" }]}>Recettes</Text>
            <Text style={[s.th, cell(valueCols)]}>Dépenses</Text>
            <Text style={[s.th, cell(valueCols)]}>Solde</Text>
          </View>
        </View>
        {report.months.map((month) => {
          const solde = month.totals.incomeCents - month.totals.expenseCents;
          return (
            <View key={month.month} style={s.row} wrap={false}>
              <Text style={[s.td, { width: monthCol, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>{formatMonthTitle(month.month).split(" ")[0]}</Text>
              <View style={{ flex: 1, flexDirection: "row" }}>
                {accounts.flatMap((account) => [
                  <Text key={`${account.id}-r`} style={[s.td, cell(valueCols)]}>{eur(month.byAccount[account.id]?.incomeCents ?? 0)}</Text>,
                  <Text key={`${account.id}-d`} style={[s.td, cell(valueCols)]}>{eur(month.byAccount[account.id]?.expenseCents ?? 0)}</Text>,
                ])}
                <Text style={[s.td, cell(valueCols), { fontFamily: "Helvetica-Bold" }]}>{eur(month.totals.incomeCents)}</Text>
                <Text style={[s.td, cell(valueCols), { fontFamily: "Helvetica-Bold" }]}>{eur(month.totals.expenseCents)}</Text>
                <Text style={[s.td, cell(valueCols), { fontFamily: "Helvetica-Bold", color: solde < 0 ? BORDEAUX : INK }]}>{eur(solde)}</Text>
              </View>
            </View>
          );
        })}
        <View style={[{ flexDirection: "row" }, s.total]}>
          <Text style={[s.td, { width: monthCol, textAlign: "left" }]}>TOTAL {report.year}</Text>
          <View style={{ flex: 1, flexDirection: "row" }}>
            {accounts.flatMap((account) => [
              <Text key={`${account.id}-r`} style={[s.td, cell(valueCols)]}>{eur(report.byAccount[account.id]?.incomeCents ?? 0)}</Text>,
              <Text key={`${account.id}-d`} style={[s.td, cell(valueCols)]}>{eur(report.byAccount[account.id]?.expenseCents ?? 0)}</Text>,
            ])}
            <Text style={[s.td, cell(valueCols)]}>{eur(report.totals.incomeCents)}</Text>
            <Text style={[s.td, cell(valueCols)]}>{eur(report.totals.expenseCents)}</Text>
            <Text style={[s.td, cell(valueCols)]}>{eur(balance)}</Text>
          </View>
        </View>

        <View wrap={false}>
          <Text style={s.section}>Dépenses et recettes par catégorie ({report.year})</Text>
          {report.categories.map((category) => (
            <View key={category.id} style={s.row}>
              <Text style={[s.td, { flex: 1, textAlign: "left" }]}>{plain(category.name)}</Text>
              <Text style={[s.td, { width: 90, color: MUTED, textAlign: "left" }]}>{category.type === "EXPENSE" ? "Dépense" : "Recette"}</Text>
              <Text style={[s.td, { width: 110, fontFamily: "Helvetica-Bold" }]}>{eur(category.totalCents)}</Text>
            </View>
          ))}
        </View>

        {report.transfers.length ? (
          <View wrap={false}>
            <Text style={s.section}>Virements entre comptes (non comptés en recettes ni en dépenses)</Text>
            {report.transfers.map((transfer, index) => (
              <View key={index} style={s.row}>
                <Text style={[s.td, { width: 70, textAlign: "left" }]}>{transfer.day.split("-").reverse().join("/")}</Text>
                <Text style={[s.td, { flex: 1, textAlign: "left" }]}>{plain(transfer.label)} · {plain(transfer.from)} → {plain(transfer.to)}</Text>
                <Text style={[s.td, { width: 110 }]}>{eur(transfer.amountCents)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Text style={s.foot} fixed render={({ pageNumber, totalPages }) => `${plain(associationName)} · Bilan ${report.year} · page ${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  );
}

const VOLUNTARY_LEFT = ["86- Emplois des contributions volontaires en nature", "860 Secours en nature", "861 Mise à disposition gratuite de biens et services", "862 Prestations", "864 Personnel bénévole"];
const VOLUNTARY_RIGHT = ["87- Contributions volontaires en nature", "870 Bénévolat et personnel mis à disposition", "871 Mise à disposition de biens", "872 Prestations", "875 Dons en nature"];

export function ResultStatementPdf({ statement }: { statement: ResultStatement }) {
  const result = statement.produitsCents - statement.chargesCents;
  const column = (type: "EXPENSE" | "INCOME") => (
    <View style={{ flex: 1, borderWidth: 0.75, borderColor: INK }}>
      <View style={[s.row, { backgroundColor: SOFT }]}>
        <Text style={[s.td, { flex: 1, textAlign: "center", fontFamily: "Helvetica-Bold" }]}>{type === "EXPENSE" ? "CHARGES en euros" : "PRODUITS en euros"}</Text>
      </View>
      <View style={s.row}>
        <Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>{type === "EXPENSE" ? "Charges d’exploitation" : "Produits d’exploitation"}</Text>
        <Text style={[s.td, { width: 70, fontFamily: "Helvetica-Bold" }]}>Montant</Text>
      </View>
      {statement.groups.filter((group) => group.type === type).map((group) => (
        <View key={group.code}>
          <View style={s.row}>
            <Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>{group.label}</Text>
            <Text style={[s.td, { width: 70 }]}>{group.totalCents ? eur(group.totalCents) : ""}</Text>
          </View>
          {group.lines.filter((line) => line.amountCents > 0 || group.lines.length > 1).map((line) => (
            <View key={line.id} style={s.row}>
              <Text style={[s.td, { flex: 1, textAlign: "left", paddingLeft: 10, color: line.amountCents ? INK : MUTED }]}>{line.label}</Text>
              <Text style={[s.td, { width: 70 }]}>{line.amountCents ? eur(line.amountCents) : ""}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );

  return (
    <Document title={`Compte de résultat ${statement.year}`} author={statement.associationName} creator="Iqra Compta" producer="Iqra Compta" language="fr-FR">
      <Page size="A4" style={[s.page, { fontSize: 8 }]}>
        <View style={{ alignItems: "center", marginBottom: 12 }}>
          <Text style={[s.title, { fontSize: 14 }]}>COMPTE DE RÉSULTAT DE L’ASSOCIATION</Text>
          <Text style={s.sub}>Nom de l’association : {plain(statement.associationName)}</Text>
          <Text style={s.sub}>Année de l’exercice : 01/01/{statement.year} — 31/12/{statement.year}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {column("EXPENSE")}
          {column("INCOME")}
        </View>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }} wrap={false}>
          <View style={{ flex: 1 }}>
            <View style={[s.row, { backgroundColor: SOFT }]}><Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>TOTAL DES CHARGES</Text><Text style={[s.td, { width: 80, fontFamily: "Helvetica-Bold" }]}>{eur(statement.chargesCents)}</Text></View>
            <View style={s.row}><Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>{result >= 0 ? `EXCÉDENT DE L’EXERCICE ${statement.year}` : `DÉFICIT DE L’EXERCICE ${statement.year}`}</Text><Text style={[s.td, { width: 80, fontFamily: "Helvetica-Bold", color: result < 0 ? BORDEAUX : INK }]}>{eur(Math.abs(result))}</Text></View>
          </View>
          <View style={{ flex: 1 }}>
            <View style={[s.row, { backgroundColor: SOFT }]}><Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: "Helvetica-Bold" }]}>TOTAL DES PRODUITS</Text><Text style={[s.td, { width: 80, fontFamily: "Helvetica-Bold" }]}>{eur(statement.produitsCents)}</Text></View>
          </View>
        </View>
        <View style={{ marginTop: 14 }} wrap={false}>
          <Text style={[s.section, { textAlign: "center", fontSize: 10 }]}>CONTRIBUTIONS VOLONTAIRES</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[VOLUNTARY_LEFT, VOLUNTARY_RIGHT].map((rows, index) => (
              <View key={index} style={{ flex: 1, borderWidth: 0.75, borderColor: INK }}>
                {rows.map((row, i) => (
                  <View key={row} style={s.row}>
                    <Text style={[s.td, { flex: 1, textAlign: "left", fontFamily: i === 0 ? "Helvetica-Bold" : "Helvetica" }]}>{row}</Text>
                    <Text style={[s.td, { width: 60 }]}>{i === 0 ? "Montant" : ""}</Text>
                  </View>
                ))}
                <View style={s.row}><Text style={[s.td, { flex: 1, textAlign: "center", fontFamily: "Helvetica-Bold" }]}>TOTAL</Text><Text style={[s.td, { width: 60 }]} /></View>
              </View>
            ))}
          </View>
        </View>
        <Text style={s.foot} fixed>Établi avec Iqra Compta à partir des recettes et dépenses enregistrées (virements entre comptes exclus).</Text>
      </Page>
    </Document>
  );
}

export function renderInternalReport(report: AnnualReport, associationName: string): Promise<Buffer> {
  return renderToBuffer(<InternalReportPdf report={report} associationName={associationName} />);
}

export function renderResultStatement(statement: ResultStatement): Promise<Buffer> {
  return renderToBuffer(<ResultStatementPdf statement={statement} />);
}
