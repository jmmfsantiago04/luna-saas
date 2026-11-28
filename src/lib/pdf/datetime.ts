import { BAHIA_TIME_ZONE } from "@/lib/dates";

/** Date and time in America/Bahia as DD/MM/AAAA HH:mm, without a comma. */
export function formatPdfDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BAHIA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

export function formatPdfGeneratedAt(date: Date): string {
  return `Gerado em ${formatPdfDateTime(date)} (horário de Brasília)`;
}
