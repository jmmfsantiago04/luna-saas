export const BAHIA_TIME_ZONE = "America/Bahia";

const BAHIA_OFFSET = "-03:00";
const BAHIA_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const bahiaDateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: BAHIA_TIME_ZONE,
});

const bahiaDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: BAHIA_TIME_ZONE,
});

/** Data e hora no relógio da Bahia, ex.: 25/11/2026, 15:30 (o pt-BR pode incluir uma vírgula). */
export function formatBahiaDateTime(date: Date): string {
  return bahiaDateTime.format(date);
}

/** Só a data no relógio da Bahia, ex.: 25/11/2026. Para instantes (ingresso, vencimento de convite). */
export function formatBahiaDate(date: Date): string {
  return bahiaDate.format(date);
}

/** Preenche um input datetime-local com o relógio da Bahia: YYYY-MM-DDTHH:mm. */
export function toBahiaDateTimeLocal(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BAHIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * Lê um valor datetime-local (YYYY-MM-DDTHH:mm) como America/Bahia (UTC-3).
 * Rejeita texto malformado e datas impossíveis (ex.: 2026-02-30), conferindo
 * os componentes do calendário no offset fixo -03:00.
 */
export function parseBahiaDateTime(value: string): Date | null {
  const match = BAHIA_DATETIME_RE.exec(value);
  if (!match) return null;

  const [year, month, day, hour, minute] = match.slice(1).map(Number);

  const date = new Date(`${value}:00${BAHIA_OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;

  const bahiaAsUtc = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  if (
    bahiaAsUtc.getUTCFullYear() !== year ||
    bahiaAsUtc.getUTCMonth() + 1 !== month ||
    bahiaAsUtc.getUTCDate() !== day ||
    bahiaAsUtc.getUTCHours() !== hour ||
    bahiaAsUtc.getUTCMinutes() !== minute
  ) {
    return null;
  }

  return date;
}
