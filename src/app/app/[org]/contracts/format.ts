export type ContractStatusValue = "draft" | "sent" | "signed" | "cancelled";

export const CONTRACT_STATUS_LABELS: Record<ContractStatusValue, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  signed: "Assinado",
  cancelled: "Cancelado",
};

export function contractStatusVariant(
  status: ContractStatusValue,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "signed":
      return "default";
    case "sent":
      return "secondary";
    case "cancelled":
      return "destructive";
    default:
      return "outline";
  }
}

/** Datas "YYYY-MM-DD" (sem hora) são formatadas pelo texto, sem fuso: o mesmo helper dos orçamentos. */
export { formatDateOnly } from "../quotes/format";
