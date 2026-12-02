"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/gestion/access";
import { billing } from "@/lib/gestion/billing";
import { BillingError } from "@/lib/gestion/billing/model";

const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), data: z.unknown() }),
  z.object({ action: z.literal("client"), data: z.unknown(), previous: z.unknown() }),
  z.object({ action: z.literal("save"), id: z.uuid(), kind: z.enum(["quote", "invoice"]), revision: z.number().int().positive().nullable(), data: z.unknown() }),
  z.object({ action: z.literal("revise"), id: z.uuid(), revision: z.number().int().positive(), data: z.unknown() }),
  z.object({ action: z.literal("issue"), id: z.uuid(), revision: z.number().int().positive() }),
  z.object({ action: z.literal("transition"), id: z.uuid(), revision: z.number().int().positive(), status: z.enum(["accepted", "refused", "paid", "issued", "cancelled"]), paidDate: z.string().nullable() }),
  z.object({ action: z.literal("derive"), quote: z.uuid(), id: z.uuid(), role: z.enum(["standard", "deposit", "balance"]), amountCents: z.number().int().positive().nullable() }),
  z.object({ action: z.literal("duplicate"), source: z.uuid(), id: z.uuid() }),
]);
export type BillingCommand = z.infer<typeof commandSchema>;
export async function billingCommand(input: BillingCommand): Promise<{ ok: true; id?: string; updatedDrafts?: number; data: Awaited<ReturnType<ReturnType<typeof billing>["list"]>> } | { ok: false; message: string }> {
  const admin = await requireAdmin();
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "La demande est invalide. Vérifie les champs." };
  const command = parsed.data;
  try {
    const store = billing(), actor = admin.user.email;
    let id: string | undefined;
    let updatedDrafts: number | undefined;
    switch (command.action) {
      case "settings": await store.saveSettings(command.data, actor); break;
      case "client": updatedDrafts = await store.saveClient(command.data, command.previous, actor); break;
      case "save": id = await store.save(command.id, command.kind, command.data, command.revision, actor); break;
      case "revise": await store.revise(command.id, command.revision, command.data, actor); id = command.id; break;
      case "issue": await store.issue(command.id, command.revision, actor); id = command.id; break;
      case "transition": await store.transition(command.id, command.revision, command.status, command.paidDate, actor); id = command.id; break;
      case "derive": id = await store.derive(command.quote, command.id, command.role, command.amountCents, actor); break;
      case "duplicate": id = await store.duplicate(command.source, command.id, actor); break;
    }
    revalidatePath("/gestion");
    return { ok: true, id, updatedDrafts, data: await store.list() };
  } catch (error) {
    if (!(error instanceof BillingError)) console.error("[billing] Opération indisponible", error instanceof Error ? error.name : "unknown");
    return { ok: false, message: error instanceof BillingError ? error.message : "L’opération n’a pas pu être terminée. Actualise le suivi avant de réessayer." };
  }
}
