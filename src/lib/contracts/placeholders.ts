import { formatBRL } from "@/lib/money";

/** Placeholders allowed in contract clause bodies. Anything else is left untouched. */
export const CONTRACT_PLACEHOLDERS = ["cliente", "valor_total", "data_evento"] as const;

export type ContractPlaceholderKey = (typeof CONTRACT_PLACEHOLDERS)[number];

export type ContractPlaceholderSnapshot = {
  clientName: string;
  totalCents: number;
  eventDate: string | null;
};

export type ContractPlaceholderValues = Record<ContractPlaceholderKey, string>;

const ALLOWED = new Set<string>(CONTRACT_PLACEHOLDERS);

/** {{ key }} with optional spaces inside the braces. */
const PLACEHOLDER_RE = /\{\{\s*([^}]+?)\s*\}\}/g;

/**
 * Data YYYY-MM-DD -> DD/MM/AAAA by rearranging the text (no Date, no timezone shift).
 * Missing, empty or not in that format => "a definir".
 */
function formatEventDate(value: string | null): string {
  if (value == null) return "a definir";
  const trimmed = value.trim();
  if (trimmed.length === 0) return "a definir";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return "a definir";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function buildPlaceholderValues(snapshot: ContractPlaceholderSnapshot): ContractPlaceholderValues {
  return {
    cliente: snapshot.clientName,
    valor_total: formatBRL(snapshot.totalCents),
    data_evento: formatEventDate(snapshot.eventDate),
  };
}

/** Replaces known {{ key }} tokens (spaces inside braces are ignored). Unknown tokens stay as they were. */
export function renderClause(body: string, values: ContractPlaceholderValues): string {
  return body.replace(PLACEHOLDER_RE, (match, rawKey: string) => {
    const key = rawKey.trim();
    if (ALLOWED.has(key)) return values[key as ContractPlaceholderKey];
    return match;
  });
}

/** Unique unknown placeholder keys, in the order they first appear. */
export function findUnknownPlaceholders(body: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of body.matchAll(PLACEHOLDER_RE)) {
    const key = match[1]!.trim();
    if (ALLOWED.has(key) || seen.has(key)) continue;
    seen.add(key);
    found.push(key);
  }
  return found;
}
