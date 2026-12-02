import { z } from "zod";
import { access } from "@/lib/gestion/access";
import { billing } from "@/lib/gestion/billing";
import { BillingError } from "@/lib/gestion/billing/model";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { session, verified } = await access();
  if (!session || !verified) return new Response("Accès privé requis.", { status: session ? 403 : 401 });
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return new Response("Document introuvable.", { status: 404 });
  const requestedVersion = new URL(request.url).searchParams.get("version");
  if (requestedVersion !== null && !/^[1-9]\d{0,6}$/.test(requestedVersion)) return new Response("Version invalide.", {status:400});
  try {
    const { bytes, filename } = await billing().pdf(id, requestedVersion === null ? undefined : Number(requestedVersion));
    const inline = new URL(request.url).searchParams.get("apercu") === "1";
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return new Response(error instanceof BillingError ? error.message : "Le PDF n’a pas pu être préparé.", { status: error instanceof BillingError ? 404 : 500 });
  }
}
