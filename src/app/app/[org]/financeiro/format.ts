import type { ReceivableStatus } from "@/lib/finance/status";
import type { ReceivablePaymentMethod } from "@/lib/finance/validation";

export const RECEIVABLE_STATUS_LABELS: Record<ReceivableStatus, string> = {
  pending: "Pendente",
  paid: "Paga",
  cancelled: "Cancelada",
};

export const PAYMENT_METHOD_LABELS: Record<ReceivablePaymentMethod, string> = {
  pix: "Pix",
  transfer: "Transferência",
  cash: "Dinheiro",
  other: "Outro",
};

export function receivableStatusVariant(
  status: ReceivableStatus,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "paid":
      return "default";
    case "cancelled":
      return "destructive";
    default:
      return "outline";
  }
}

export { formatDateOnly } from "../quotes/format";
