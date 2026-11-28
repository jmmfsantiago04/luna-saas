import { Readable } from "node:stream";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { getClient } from "@/lib/clients";
import { renderQuotePdfStream } from "@/lib/pdf/quote-document";
import { toQuotePdfModel } from "@/lib/pdf/view-models";
import { getQuote } from "@/lib/quotes";

/**
 * Authenticated download of a quote PDF. Invalid or foreign IDs follow getQuote/getClient
 * and resolve to notFound(). Runs on the Node.js runtime (the app default).
 * `export const runtime` is not allowed with cacheComponents.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ org: string; quoteId: string }> },
) {
  await connection();
  const { org: slug, quoteId } = await context.params;
  await requireOrg(slug);

  const { quote, items } = await getQuote(slug, quoteId);
  const client = await getClient(slug, quote.clientId);
  const model = toQuotePdfModel(quote, client, items);
  const nodeStream = await renderQuotePdfStream(model);
  const body = Readable.toWeb(Readable.from(nodeStream)) as ReadableStream<Uint8Array>;

  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${model.filename}"`,
    },
  });
}
