/** Overdue computation and allowed receivable status transitions. Pure: no I/O. */
import { BAHIA_TIME_ZONE } from "@/lib/dates";

export const RECEIVABLE_STATUSES = ["pending", "paid", "cancelled"] as const;
export type ReceivableStatus = (typeof RECEIVABLE_STATUSES)[number];

export const RECEIVABLE_ACTIONS = ["markPaid", "undoPaid", "cancel"] as const;
export type ReceivableAction = (typeof RECEIVABLE_ACTIONS)[number];

export class ReceivableStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReceivableStatusError";
  }
}

/**
 * Pending and due before today, compared as YYYY-MM-DD strings (no Date, no timezone).
 * Paid or cancelled is never overdue. Due today is not overdue.
 */
export function isOverdue(input: {
  status: ReceivableStatus;
  dueDate: string;
  today: string;
}): boolean {
  return input.status === "pending" && input.dueDate < input.today;
}

/** Calendar date in America/Bahia as YYYY-MM-DD. Pass `now` in tests. */
export function todayDateOnly(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BAHIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Início inclusivo e fim exclusivo do mês civil em America/Bahia (UTC-3, sem horário de verão). */
export function currentMonthBoundsBahia(now: Date = new Date()): {
  start: Date;
  endExclusive: Date;
} {
  const today = todayDateOnly(now);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  const start = new Date(`${year}-${pad(month)}-01T00:00:00-03:00`);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const endExclusive = new Date(`${nextYear}-${pad(nextMonth)}-01T00:00:00-03:00`);
  return { start, endExclusive };
}

export function canMarkPaid(status: ReceivableStatus): boolean {
  return status === "pending";
}

export function canUndoPaid(status: ReceivableStatus): boolean {
  return status === "paid";
}

export function canCancel(status: ReceivableStatus): boolean {
  return status === "pending";
}

const TRANSITION_ERRORS: Record<ReceivableAction, string> = {
  markPaid: "Só é possível marcar como paga uma parcela pendente",
  undoPaid: "Só é possível desfazer a baixa de uma parcela paga",
  cancel: "Só é possível cancelar uma parcela pendente",
};

/** Allowed: pending→paid, paid→pending (undo), pending→cancelled. */
export function assertTransition(status: ReceivableStatus, action: ReceivableAction): void {
  const allowed =
    action === "markPaid" ? canMarkPaid(status) : action === "undoPaid" ? canUndoPaid(status) : canCancel(status);
  if (!allowed) {
    throw new ReceivableStatusError(TRANSITION_ERRORS[action]);
  }
}
