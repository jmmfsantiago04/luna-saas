export type ClientStatus = "active" | "archived";
export type ClientListParams = {
  q: string;
  tag: string;
  sourceId: string;
  categoryId: string;
  status: ClientStatus;
  page: number;
};
export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export const CLIENT_SEARCH_MAX = 100;
export const CLIENT_TAG_FILTER_MAX = 40;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** A URL pode trazer qualquer coisa: normaliza UUID inválido para vazio. */
function optionalUuidParam(value: string | string[] | undefined) {
  const raw = (first(value) ?? "").trim();
  return UUID_RE.test(raw) ? raw : "";
}

/** A URL pode trazer qualquer coisa: normaliza para valores seguros. */
export function parseClientListParams(sp: SearchParamsRecord): ClientListParams {
  const q = (first(sp.q) ?? "").trim().slice(0, CLIENT_SEARCH_MAX);
  const tag = (first(sp.tag) ?? "").trim().slice(0, CLIENT_TAG_FILTER_MAX);
  const sourceId = optionalUuidParam(sp.sourceId);
  const categoryId = optionalUuidParam(sp.categoryId);
  const status: ClientStatus = first(sp.status) === "archived" ? "archived" : "active";
  const pageNum = Number(first(sp.page));
  const page = Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : 1;
  return { q, tag, sourceId, categoryId, status, page };
}

export function buildClientsHref(slug: string, f: Partial<ClientListParams>) {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.tag) params.set("tag", f.tag);
  if (f.sourceId) params.set("sourceId", f.sourceId);
  if (f.categoryId) params.set("categoryId", f.categoryId);
  if (f.status && f.status !== "active") params.set("status", f.status);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  const qs = params.toString();
  return `/app/${encodeURIComponent(slug)}/clients${qs ? `?${qs}` : ""}`;
}
