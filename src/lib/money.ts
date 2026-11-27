/** Inteiro em centavos: R$ 1.500,00 => 150000. */

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Remove o prefixo R$ e espaços (incluindo os que o Intl pode inserir). */
function stripCurrency(input: string) {
  return input
    .trim()
    .replace(/^R\$\s*/i, "")
    .replace(/[\s\u00a0\u202f]/g, "");
}

/** Milhares no padrão pt-BR: 1.500 ou 12.345.678 */
function isThousandGrouped(value: string) {
  return /^\d{1,3}(\.\d{3})+$/.test(value);
}

/**
 * Interpreta um valor em real (pt-BR) e devolve centavos.
 * Vazio ou só espaço => null. Inválido, negativo ou mais de 2 casas => null.
 * Aceita "1.500,00", "1500", "1.500" e "R$ 1.500,00".
 */
export function parseBRL(input: string): number | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  const raw = stripCurrency(trimmed);
  if (raw.length === 0) return null;
  if (raw.startsWith("-") || raw.includes("-")) return null;
  if (!/^[\d.,]+$/.test(raw)) return null;

  let integerPart: string;
  let decimalPart = "00";

  if (raw.includes(",")) {
    const parts = raw.split(",");
    if (parts.length !== 2) return null;
    const [left, right] = parts;
    if (!right || right.length > 2 || !/^\d+$/.test(right)) return null;
    if (!/^\d+$/.test(left) && !isThousandGrouped(left)) return null;
    integerPart = left.replace(/\./g, "");
    decimalPart = right.padEnd(2, "0");
  } else if (raw.includes(".")) {
    if (!isThousandGrouped(raw)) return null;
    integerPart = raw.replace(/\./g, "");
  } else {
    if (!/^\d+$/.test(raw)) return null;
    integerPart = raw;
  }

  if (!/^[\d]+$/.test(integerPart)) return null;
  const cents = Number(integerPart) * 100 + Number(decimalPart);
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  return cents;
}

/** Formata centavos como moeda pt-BR, ex.: 150000 => "R$ 1.500,00". */
export function formatBRL(cents: number): string {
  return brlFormatter.format(cents / 100);
}
