/** Build snapshotted installment rows from a contract/quote total. Pure: no I/O. */

export type BuildInstallmentsInput = {
  totalCents: number;
  /** null or 0 means no reservation (single "Total" installment). */
  reservationCents: number | null;
  /** YYYY-MM-DD — used for the Reserva installment (and ignored for "Total"). */
  reservationDueDate: string;
  /** YYYY-MM-DD — used for the Saldo installment, or for a single "Total". */
  balanceDueDate: string;
};

export type InstallmentPlanItem = {
  position: number;
  label: "Reserva" | "Saldo" | "Total";
  amountCents: number;
  dueDate: string;
};

export class InstallmentPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstallmentPlanError";
  }
}

function assertPositiveInt(value: number, message: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new InstallmentPlanError(message);
  }
}

function assertNonNegativeInt(value: number, message: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new InstallmentPlanError(message);
  }
}

/**
 * Builds the installment plan for a receivable generation.
 * - No reservation (null or 0): one "Total" installment of totalCents.
 * - Reservation equal to the total: one "Reserva" installment (never a 0 Saldo).
 * - Otherwise: "Reserva" + "Saldo", summing exactly to totalCents.
 */
export function buildInstallments(input: BuildInstallmentsInput): InstallmentPlanItem[] {
  const { totalCents, reservationCents, reservationDueDate, balanceDueDate } = input;
  assertPositiveInt(totalCents, "O valor total deve ser maior que zero");

  const reservation = reservationCents ?? 0;
  assertNonNegativeInt(reservation, "O valor da reserva é inválido");
  if (reservation > totalCents) {
    throw new InstallmentPlanError("O valor da reserva não pode ser maior que o total");
  }

  if (reservation === 0) {
    return [{ position: 1, label: "Total", amountCents: totalCents, dueDate: balanceDueDate }];
  }

  if (reservation === totalCents) {
    return [{ position: 1, label: "Reserva", amountCents: totalCents, dueDate: reservationDueDate }];
  }

  const balanceCents = totalCents - reservation;
  return [
    { position: 1, label: "Reserva", amountCents: reservation, dueDate: reservationDueDate },
    { position: 2, label: "Saldo", amountCents: balanceCents, dueDate: balanceDueDate },
  ];
}

/**
 * Due dates when a contract is marked signed.
 * Reserva: the signing calendar day. Saldo/Total: the event date, or the signing day if there is none.
 */
export function signingDueDates(
  signedOnDateOnly: string,
  eventDate: string | null,
): { reservationDueDate: string; balanceDueDate: string } {
  return {
    reservationDueDate: signedOnDateOnly,
    balanceDueDate: eventDate ?? signedOnDateOnly,
  };
}
