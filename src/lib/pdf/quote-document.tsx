import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer, renderToStream } from "@react-pdf/renderer";
import path from "node:path";
import { formatPdfGeneratedAt } from "@/lib/pdf/datetime";
import type {
  PdfClientContact,
  PdfCommercialTerms,
  PdfMoneySummary,
  QuotePdfItemModel,
  QuotePdfModel,
} from "@/lib/pdf/view-models";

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
  headerBg: "#f3f3f3",
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingHorizontal: 44,
    paddingBottom: 62,
    fontFamily: FONT_FAMILY,
    fontSize: 10,
    color: colors.text,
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
  quoteTitle: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 8,
  },
  draftBadge: {
    marginTop: 6,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: colors.badgeBorder,
    backgroundColor: colors.badgeBg,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  draftBadgeText: {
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
    width: 90,
    color: colors.muted,
  },
  fieldValue: {
    flex: 1,
  },
  datesRow: {
    flexDirection: "row",
    gap: 28,
    marginTop: 12,
  },
  dateBlock: {
    flexGrow: 1,
  },
  dateLabel: {
    fontSize: 9,
    color: colors.muted,
    marginBottom: 2,
  },
  dateValue: {
    fontSize: 11,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: colors.headerBg,
    borderTopWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: colors.line,
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  tableHeaderText: {
    fontSize: 8,
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: colors.line,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  colItem: { width: "42%", paddingRight: 6 },
  colQty: { width: "8%", textAlign: "right" },
  colUnit: { width: "16%", textAlign: "right" },
  colExtra: { width: "18%", textAlign: "right" },
  colTotal: { width: "16%", textAlign: "right" },
  itemName: { fontSize: 10 },
  itemMeta: { fontSize: 8, color: colors.muted, marginTop: 2 },
  totalsBox: {
    marginTop: 14,
    marginLeft: "42%",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  totalsLabel: { color: colors.muted },
  totalsValue: { textAlign: "right" },
  totalsTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 0.8,
    borderTopColor: colors.lineStrong,
  },
  totalsTotalLabel: { fontSize: 11 },
  totalsTotalValue: { fontSize: 11, textAlign: "right" },
  notes: {
    marginTop: 6,
    fontSize: 10,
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

function hoursLabel(minutes: number) {
  const hours = minutes / 60;
  const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(".", ",");
  return value === "1" ? "1 hora" : `${value} horas`;
}

function clientFields(client: PdfClientContact): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (client.name) rows.push({ label: "Nome", value: client.name });
  if (client.email) rows.push({ label: "E-mail", value: client.email });
  if (client.phone) rows.push({ label: "Telefone", value: client.phone });
  if (client.document) rows.push({ label: "Documento", value: client.document });
  if (client.contact) rows.push({ label: "Contato", value: client.contact });
  if (client.address) rows.push({ label: "Endereço", value: client.address });
  return rows;
}

function commercialRows(commercial: PdfCommercialTerms): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (commercial.reservationPercent !== null) {
    rows.push({ label: "Reserva", value: `${commercial.reservationPercent}%` });
  }
  if (commercial.cashDiscountPercent !== null) {
    rows.push({
      label: "Desconto à vista",
      value: commercial.cashDiscountApplied
        ? `${commercial.cashDiscountPercent}% (aplicado)`
        : `${commercial.cashDiscountPercent}% (não aplicado)`,
    });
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

function ItemRow({ item }: { item: QuotePdfItemModel }) {
  const extra = item.extraHours > 0 ? `${item.extraHours} × ${item.extraHourPrice ?? "—"}` : "—";

  return (
    <View style={styles.tableRow} wrap={false}>
      <View style={styles.colItem}>
        <Text style={styles.itemName}>{item.name}</Text>
        {item.description ? <Text style={styles.itemMeta}>{item.description}</Text> : null}
        {item.durationMinutes !== null ? (
          <Text style={styles.itemMeta}>{hoursLabel(item.durationMinutes)}</Text>
        ) : null}
        {item.plusTravel ? <Text style={styles.itemMeta}>+ deslocamento</Text> : null}
        {item.deliverables.map((line) => (
          <Text key={line} style={styles.itemMeta}>
            • {line}
          </Text>
        ))}
      </View>
      <Text style={styles.colQty}>{item.quantity}</Text>
      <Text style={styles.colUnit}>{item.unitPrice}</Text>
      <Text style={styles.colExtra}>{extra}</Text>
      <Text style={styles.colTotal}>{item.lineTotal}</Text>
    </View>
  );
}

function Totals({ money }: { money: PdfMoneySummary }) {
  const discountLabel =
    money.discountPercent !== null ? `Desconto à vista (${money.discountPercent}%)` : "Desconto à vista";
  const reservationLabel =
    money.reservationPercent !== null ? `Reserva (${money.reservationPercent}%)` : "Reserva";

  return (
    <View style={styles.totalsBox} wrap={false}>
      {money.itemsSubtotal ? (
        <View style={styles.totalsRow}>
          <Text style={styles.totalsLabel}>Subtotal dos itens</Text>
          <Text style={styles.totalsValue}>{money.itemsSubtotal}</Text>
        </View>
      ) : null}
      {money.travel ? (
        <View style={styles.totalsRow}>
          <Text style={styles.totalsLabel}>Deslocamento</Text>
          <Text style={styles.totalsValue}>{money.travel}</Text>
        </View>
      ) : null}
      <View style={styles.totalsRow}>
        <Text style={styles.totalsLabel}>Subtotal</Text>
        <Text style={styles.totalsValue}>{money.subtotal}</Text>
      </View>
      {money.discount ? (
        <View style={styles.totalsRow}>
          <Text style={styles.totalsLabel}>{discountLabel}</Text>
          <Text style={styles.totalsValue}>− {money.discount}</Text>
        </View>
      ) : null}
      <View style={styles.totalsTotalRow}>
        <Text style={styles.totalsTotalLabel}>Total</Text>
        <Text style={styles.totalsTotalValue}>{money.total}</Text>
      </View>
      {money.reservation ? (
        <View style={styles.totalsRow}>
          <Text style={styles.totalsLabel}>{reservationLabel}</Text>
          <Text style={styles.totalsValue}>{money.reservation}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function QuotePdfDocument({
  model,
  generatedAt = new Date(),
}: {
  model: QuotePdfModel;
  generatedAt?: Date;
}) {
  const filledClient = clientFields(model.client);
  const terms = commercialRows(model.commercial);
  const showCommercial = terms.length > 0 || !!model.commercial.notes;
  const generatedLabel = formatPdfGeneratedAt(generatedAt);

  return (
    <Document title={`Orçamento nº ${model.number}`} author={model.orgName} language="pt-BR">
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.footer} fixed wrap={false}>
          <Text style={styles.footerText}>{generatedLabel}</Text>
          <Text
            style={styles.footerPage}
            fixed
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages ?? "—"}`
            }
          />
        </View>
        <View>
          <Text style={styles.orgName}>{model.orgName}</Text>
          <View style={styles.kickerRow}>
            <Text style={styles.docTitle}>Orçamento nº {model.number}</Text>
            <Text style={styles.status}>{model.statusLabel}</Text>
          </View>
          {model.title ? <Text style={styles.quoteTitle}>{model.title}</Text> : null}
          {model.isDraft ? (
            <View style={styles.draftBadge}>
              <Text style={styles.draftBadgeText}>Rascunho</Text>
            </View>
          ) : null}
        </View>

        {filledClient.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cliente</Text>
            {filledClient.map((row) => (
              <View key={row.label} style={styles.fieldRow} wrap={false}>
                <Text style={styles.fieldLabel}>{row.label}</Text>
                <Text style={styles.fieldValue}>{row.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.datesRow} wrap={false}>
          <View style={styles.dateBlock}>
            <Text style={styles.dateLabel}>Data do evento</Text>
            <Text style={styles.dateValue}>{model.eventDate}</Text>
          </View>
          <View style={styles.dateBlock}>
            <Text style={styles.dateLabel}>Válido até</Text>
            <Text style={styles.dateValue}>{model.validUntil}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Itens</Text>
          <View>
            <View style={styles.tableHeader} wrap={false} fixed>
              <Text style={[styles.tableHeaderText, styles.colItem]}>Item</Text>
              <Text style={[styles.tableHeaderText, styles.colQty]}>Qtd.</Text>
              <Text style={[styles.tableHeaderText, styles.colUnit]}>Unitário</Text>
              <Text style={[styles.tableHeaderText, styles.colExtra]}>Horas extras</Text>
              <Text style={[styles.tableHeaderText, styles.colTotal]}>Total</Text>
            </View>
            {model.items.map((item, index) => (
              <ItemRow key={`${index}-${item.name}`} item={item} />
            ))}
          </View>
        </View>

        <Totals money={model.money} />

        {showCommercial ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Condições comerciais</Text>
            {terms.map((row) => (
              <View key={row.label} style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>{row.label}</Text>
                <Text style={styles.fieldValue}>{row.value}</Text>
              </View>
            ))}
            {model.commercial.notes ? <Text style={styles.notes}>{model.commercial.notes}</Text> : null}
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

export async function renderQuotePdfBuffer(model: QuotePdfModel, generatedAt?: Date): Promise<Buffer> {
  ensureFont();
  return renderToBuffer(<QuotePdfDocument model={model} generatedAt={generatedAt} />);
}

export async function renderQuotePdfStream(model: QuotePdfModel, generatedAt?: Date): Promise<NodeJS.ReadableStream> {
  ensureFont();
  return renderToStream(<QuotePdfDocument model={model} generatedAt={generatedAt} />);
}
