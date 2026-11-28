import { Readable } from "node:stream";
import { connection } from "next/server";
import { requireOrg } from "@/lib/auth/org";
import { getContract, getSourceQuoteNumber } from "@/lib/contracts";
import { renderContractPdfStream } from "@/lib/pdf/contract-document";
import { toContractPdfModel } from "@/lib/pdf/view-models";

/**
 * Authenticated download of a contract PDF. Invalid or foreign IDs follow getContract
 * and resolve to notFound(). Runs on the Node.js runtime (the app default).
 * `export const runtime` is not allowed with cacheComponents.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ org: string; contractId: string }> },
) {
  await connection();
  const { org: slug, contractId } = await context.params;
  await requireOrg(slug);

  const { contract, clauses } = await getContract(slug, contractId);
  const sourceQuoteNumber = await getSourceQuoteNumber(slug, contract.quoteId);
  const model = toContractPdfModel(contract, clauses, sourceQuoteNumber);
  const nodeStream = await renderContractPdfStream(model);
  const body = Readable.toWeb(Readable.from(nodeStream)) as ReadableStream<Uint8Array>;

  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${model.filename}"`,
    },
  });
}
