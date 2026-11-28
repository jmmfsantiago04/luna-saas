const FILENAME_SLUG_MAX = 60;
const FALLBACK_SLUG = "cliente";

/**
 * Turns a client name into a filename-safe slug:
 * strip accents, lowercase, non-alphanumerics become hyphens,
 * collapse/trim hyphens, cap at 60 characters. Empty result => "cliente".
 */
export function slugifyName(name: string): string {
  const stripped = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const trimmed = stripped.slice(0, FILENAME_SLUG_MAX).replace(/-$/g, "");
  return trimmed.length > 0 ? trimmed : FALLBACK_SLUG;
}

export type PdfFilenameKind = "contrato" | "orcamento";

/** e.g. maria-souza-contrato-3.pdf / maria-souza-orcamento-5.pdf */
export function buildPdfFilename(kind: PdfFilenameKind, clientName: string, number: number): string {
  return `${slugifyName(clientName)}-${kind}-${number}.pdf`;
}
