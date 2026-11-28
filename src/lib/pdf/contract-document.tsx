import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer, renderToStream } from "@react-pdf/renderer";
import path from "node:path";
import { formatPdfGeneratedAt } from "@/lib/pdf/datetime";
import type { PdfCommercialTerms, PdfMoneySummary, ContractPdfModel } from "@/lib/pdf/view-models";

const FONT_FAMILY = "SourceSans3";
const FONT_PATH = path.join(process.cwd(), "src/assets/fonts/SourceSans3-Regular.ttf");

let fontRegistered = false;

function ensureFont() {
  if (fontRegistered) return;
  Font.register({ family: FONT_FAMILY, src: FONT_PATH });
  fontRegistered = true;
}

const colors = {
  text: "#1a1a1a",
  muted: "#555555",
  line: "#cccccc",
  lineStrong: "#222222",
  badgeBorder: "#1a1a1a",
  badgeBg: "#f4f4f4",
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingHorizontal: 44,
    paddingBottom: 62,
    fontFamily: FONT_FAMILY,
    fontSize: 10,
    color: colors.text,
    // Do not set lineHeight on Page: it prevents fixed footer `render` text from painting.
  },
  orgName: {
    fontSize: 16,
    marginBottom: 4,
  },
  kickerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 4,
  },
  docTitle: {
    fontSize: 14,
  },
  status: {
    fontSize: 10,
    color: colors.muted,
  },
  docSubtitle: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 4,
  },
  referente: {
    fontSize: 10,
    color: colors.muted,
    marginBottom: 8,
  },
  badge: {
    marginTop: 6,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: colors.badgeBorder,
    backgroundColor: colors.badgeBg,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  badgeText: {
    fontSize: 12,
    letterSpacing: 1.2,
  },
  section: {
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 9,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.muted,
    marginBottom: 6,
    paddingBottom: 3,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.line,
  },
  fieldRow: {
    flexDirection: "row",
    marginBottom: 3,
  },
  fieldLabel: {
    width: 110,
    color: colors.muted,
  },
  fieldValue: {
    flex: 1,
  },
  notes: {
    marginTop: 6,
    fontSize: 10,
  },
  clause: {
    marginBottom: 12,
  },
  clauseTitle: {
    fontSize: 11,
    marginBottom: 4,
  },
  clauseBody: {
    fontSize: 10,
  },
  signedBox: {
    marginTop: 16,
    paddingTop: 10,
    borderTopWidth: 0.8,
    borderTopColor: colors.lineStrong,
  },
  signedLine: {
    fontSize: 10,
    marginBottom: 4,
  },
  signedNotice: {
    fontSize: 9,
    color: colors.muted,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 44,
    width: 507,
    height: 26,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderTopWidth: 0.5,
    borderTopColor: colors.line,
    paddingTop: 6,
  },
  footerText: {
    fontSize: 8,
    color: colors.muted,
  },
  footerPage: {
    fontSize: 8,
    color: colors.muted,
    width: 90,
    textAlign: "right",
  },
});

function daysLabel(value: number, singular: string, plural: string) {
  return value === 1 ? `1 ${singular}` : `${value} ${plural}`;
}

function commercialSummary(
  eventDate: string,
  money: PdfMoneySummary,
  commercial: PdfCommercialTerms,
): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  rows.push({ label: "Data do evento", value: eventDate });
  rows.push({ label: "Total", value: money.total });
  if (money.reservation) {
    const label =
      money.reservationPercent !== null ? `Reserva (${money.reservationPercent}%)` : "Reserva";
    rows.push({ label, value: money.reservation });
  }
  if (money.travel) {
    rows.push({ label: "Deslocamento", value: money.travel });
  }
  if (commercial.storiesDeliveryDays !== null) {
    rows.push({ label: "Stories", value: daysLabel(commercial.storiesDeliveryDays, "dia", "dias") });
  }
  if (commercial.galleryDeliveryDays !== null) {
    rows.push({ label: "Galeria", value: daysLabel(commercial.galleryDeliveryDays, "dia", "dias") });
  }
  if (commercial.alignmentDaysBefore !== null) {
    rows.push({
      label: "Alinhamento",
      value: daysLabel(commercial.alignmentDaysBefore, "dia antes", "dias antes"),
    });
  }
  return rows;
}

function statusBadgeLabel(model: ContractPdfModel): string | null {
  if (model.isDraft) return "Rascunho";
  if (model.status === "cancelled") return "Cancelado";
  return null;
}

export function ContractPdfDocument({
  model,
  generatedAt = new Date(),
}: {
  model: ContractPdfModel;
  generatedAt?: Date;
}) {
  const generatedLabel = formatPdfGeneratedAt(generatedAt);
  const badge = statusBadgeLabel(model);
  const summary = commercialSummary(model.eventDate, model.money, model.commercial);

  return (
    <Document title={`Contrato nº ${model.number}`} author={model.orgName} language="pt-BR">
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.footer} fixed wrap={false}>
          <Text style={styles.footerText}>{generatedLabel}</Text>
          <Text
            style={styles.footerPage}
            fixed
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages ?? "—"}`}
          />
        </View>

        <View>
          <Text style={styles.orgName}>{model.orgName}</Text>
          <View style={styles.kickerRow}>
            <Text style={styles.docTitle}>Contrato nº {model.number}</Text>
            <Text style={styles.status}>{model.statusLabel}</Text>
          </View>
          {model.title ? <Text style={styles.docSubtitle}>{model.title}</Text> : null}
          {model.sourceQuoteNumber !== null ? (
            <Text style={styles.referente}>Referente ao orçamento nº {model.sourceQuoteNumber}</Text>
          ) : null}
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>Partes</Text>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Contratada</Text>
            <Text style={styles.fieldValue}>{model.orgName}</Text>
          </View>
          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Contratante</Text>
            <Text style={styles.fieldValue}>{model.client.name}</Text>
          </View>
        </View>

        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>Resumo comercial</Text>
          {summary.map((row) => (
            <View key={row.label} style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>{row.label}</Text>
              <Text style={styles.fieldValue}>{row.value}</Text>
            </View>
          ))}
          {model.commercial.notes ? <Text style={styles.notes}>{model.commercial.notes}</Text> : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cláusulas</Text>
          {model.clauses.map((clause) => (
            <View key={clause.number} style={styles.clause}>
              <Text style={styles.clauseTitle} minPresenceAhead={36}>
                Cláusula {clause.number} – {clause.title}
              </Text>
              <Text style={styles.clauseBody}>{clause.body}</Text>
            </View>
          ))}
        </View>

        {model.signedLine ? (
          <View style={styles.signedBox} wrap={false}>
            <Text style={styles.signedLine}>{model.signedLine}</Text>
            {model.signedNotice ? <Text style={styles.signedNotice}>{model.signedNotice}</Text> : null}
          </View>
        ) : null}

        {model.notes ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Notas</Text>
            <Text style={styles.notes}>{model.notes}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}

export async function renderContractPdfBuffer(
  model: ContractPdfModel,
  generatedAt?: Date,
): Promise<Buffer> {
  ensureFont();
  return renderToBuffer(<ContractPdfDocument model={model} generatedAt={generatedAt} />);
}

export async function renderContractPdfStream(
  model: ContractPdfModel,
  generatedAt?: Date,
): Promise<NodeJS.ReadableStream> {
  ensureFont();
  return renderToStream(<ContractPdfDocument model={model} generatedAt={generatedAt} />);
}
