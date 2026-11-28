export type QuoteStatusValue = "draft" | "sent" | "accepted" | "rejected" | "expired";

export const QUOTE_STATUS_LABELS: Record<QuoteStatusValue, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  accepted: "Aceito",
  rejected: "Recusado",
  expired: "Expirado",
};

export function quoteStatusVariant(
  status: QuoteStatusValue,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "accepted":
      return "default";
    case "rejected":
      return "destructive";
    case "sent":
      return "secondary";
    default:
      return "outline";
  }
}

/**
 * Data do evento / validade é só "YYYY-MM-DD" (sem hora): formatamos o texto direto,
 * sem converter por fuso (assim não "anda um dia"). Exibe dd/mm/aaaa.
 */
export function formatDateOnly(value: string | null): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export const PENDING_CONTRACT_LABEL = "Contrato pendente";
