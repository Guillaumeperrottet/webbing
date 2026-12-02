import { revalidatePath } from "next/cache";
import { access } from "@/lib/gestion/access";
import { validOrigin } from "@/lib/gestion/security";
import { billing } from "@/lib/gestion/billing";
import { BillingError } from "@/lib/gestion/billing/model";
import { maximumInvoicePdfBytes } from "@/lib/gestion/billing/import-pdf";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function POST(request: Request) {
  const { session, verified } = await access();
  if (!session || !verified) return Response.json({ message: "Connecte-toi avec ton second facteur avant d’importer." }, { status: session ? 403 : 401 });
  if (!validOrigin(request)) return Response.json({ message: "Requête refusée." }, { status: 403 });
  const maximum = maximumInvoicePdfBytes + 100_000;
  if (Number(request.headers.get("content-length")) > maximum || !request.body) return Response.json({ message: "Choisis un PDF de moins de 4 Mo." }, { status: 413 });
  try {
    const chunks: Uint8Array[] = [], reader = request.body.getReader();
    let length = 0;
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      length += chunk.value.length;
      if (length > maximum) { await reader.cancel(); return Response.json({ message: "Choisis un PDF de moins de 4 Mo." }, { status: 413 }); }
      chunks.push(chunk.value);
    }
    const form = await new Response(new Blob(chunks as BlobPart[]), { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
    const file = form.get("pdf"), metadata = String(form.get("metadata") || "");
    if (!(file instanceof File) || file.size > maximumInvoicePdfBytes || metadata.length > 20000) throw new BillingError("Choisis un PDF de moins de 4 Mo et vérifie les champs.");
    const id = await billing().importInvoice(JSON.parse(metadata), new Uint8Array(await file.arrayBuffer()), file.name, session.user.email);
    revalidatePath("/gestion");
    return Response.json({ ok: true, id, data: await billing().list() });
  } catch (error) {
    return Response.json({ message: error instanceof BillingError ? error.message : "L’import n’a pas pu être terminé. Vérifie la liste avant de réessayer." }, { status: error instanceof BillingError ? 400 : 500 });
  }
}
