import { z } from "zod";

export class BillingError extends Error {}
const text = (max: number) => z.string().trim().max(max);
export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
const date = z.string().refine(validDate, "Date invalide.");
const cents = z.number().int().min(0).max(100_000_000);
export const clientSchema = z.object({
  id: z.string().uuid().optional(), name: text(160).min(1), address: text(400), email: text(200).refine(v => !v || z.email().safeParse(v).success, "Adresse e-mail invalide."),
});
export const settingsSchema = z.object({
  name: text(160).min(1), address: text(400).min(1), phone: text(60), email: z.email().max(200),
  website: text(120), payee: text(160), payeeAddress: text(400),
  iban: text(40).transform(v => v.replace(/\s/g, "").toUpperCase()).refine(v => !v || validIban(v), "IBAN invalide."),
  paymentTerms: text(1500),
});
export const itemSchema = z.object({
  description: text(500).min(1), quantity: z.number().min(0.01).max(10000).refine(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-7, "Deux décimales maximum pour la quantité."),
  unit: z.enum(["h", "forfait", "unité", "jour", "mois"]), unitPriceCents: cents,
});
export const bodySchema = z.object({
  requestedNumber: text(60).refine(v => !v || /^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/.test(v), "Numéro invalide.").optional(),
  client: clientSchema, project: text(160), subject: text(2000), date, dueDate: date,
  servicePeriod: text(160), items: z.array(itemSchema).min(1).max(50), discountCents: cents,
  notes: text(3000), terms: text(1500),
  deductions: z.array(z.object({ number: text(60).min(1), amountCents: cents })).max(50),
}).refine(body => body.dueDate >= body.date, "L’échéance ou la validité doit suivre la date du document.");
export type BillingSettings = z.infer<typeof settingsSchema>;
export type BillingClient = z.infer<typeof clientSchema>;
export type DocumentBody = z.infer<typeof bodySchema>;
export type DocumentKind = "quote" | "invoice";
export type DocumentStatus = "unknown" | "draft" | "issued" | "accepted" | "refused" | "paid" | "cancelled";
export type DocumentRole = "standard" | "deposit" | "balance";
export type BillingDocument = {
  id: string; kind: DocumentKind; status: DocumentStatus; role: DocumentRole; number: string | null;
  origin?: "imported"; sourceFilename?: string;
  pdfVersion?: number; revision: number; body: DocumentBody; issuer: BillingSettings; totalCents: number;
  sourceQuote: string | null; sourceNumber: string | null; issuedAt: string | null; paidDate: string | null;
};
export type BillingVersion = { documentId: string; version: number; date: string; totalCents: number; archivedAt: string };
export type BillingData = { settings: BillingSettings; clients: BillingClient[]; documents: BillingDocument[]; versions?: BillingVersion[] };
export const defaultSettings: BillingSettings = {
  name: "Webbing · Guillaume Perrottet", address: "Rue de Battentin 1\n1630 Bulle\nSuisse", phone: "079 341 40 74", email: "gp@webbing.ch", website: "www.webbing.ch",
  payee: "Guillaume Perrottet", payeeAddress: "", iban: "", paymentTerms: "Paiement à 30 jours par virement bancaire.",
};
export const statusLabels: Record<DocumentStatus, string> = { unknown: "Paiement à renseigner", draft: "Brouillon", issued: "Émise", accepted: "Accepté", refused: "Refusé", paid: "Payée", cancelled: "Annulé" };
export function documentStatusLabel(document: BillingDocument, today: string) {
  if (document.status === "issued" && document.body.dueDate < today) return document.kind === "quote" ? "Validité dépassée" : "En retard";
  return document.kind === "quote" && document.status === "issued" ? "Finalisé" : statusLabels[document.status];
}
export function validIban(value: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  const numeric = (value.slice(4) + value.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let remainder = 0;
  for (const c of numeric) remainder = (remainder * 10 + Number(c)) % 97;
  return remainder === 1 && (!/^(CH|LI)/.test(value) || value.length === 21);
}
export function money(cents: number) { return `CHF ${(cents / 100).toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[’\u202f\u00a0]/g, "'")}`; }
export function displayDate(value: string) { return value ? value.split("-").reverse().join(".") : ""; }
export function swissToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function addDays(value: string, days: number) { const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function emptyBody(today: string, settings: BillingSettings): DocumentBody {
  return { client: { name: "", address: "", email: "" }, project: "", subject: "", date: today, dueDate: addDays(today, 30), servicePeriod: "", items: [{ description: "", quantity: 1, unit: "forfait", unitPriceCents: 0 }], discountCents: 0, notes: "", terms: settings.paymentTerms, deductions: [] };
}
export function totals(body: DocumentBody) {
  const lines = body.items.map(item => Math.round(Math.round(item.quantity * 100) * item.unitPriceCents / 100));
  const subtotal = lines.reduce((sum, n) => sum + n, 0);
  const deductions = body.deductions.reduce((sum, item) => sum + item.amountCents, 0);
  const total = subtotal - body.discountCents - deductions;
  if (!Number.isSafeInteger(total) || subtotal > 100_000_000 || body.discountCents > subtotal || total < 0) throw new BillingError("Le rabais et les acomptes ne peuvent pas dépasser le montant des prestations.");
  return { lines, subtotal, deductions, total };
}
export function parseBody(input: unknown) {
  const parsed = bodySchema.safeParse(input);
  if (!parsed.success) throw new BillingError("Vérifie les champs du document : " + parsed.error.issues[0].message);
  totals(parsed.data);
  return parsed.data;
}
export function assertTransition(kind: DocumentKind, current: DocumentStatus, next: DocumentStatus) {
  const transitions: Partial<Record<DocumentStatus, DocumentStatus[]>> = kind === "quote"
    ? { draft: ["cancelled"], issued: ["accepted", "refused", "cancelled"], accepted: ["cancelled"] }
    : { unknown: ["issued", "paid", "cancelled"], draft: ["cancelled"], issued: ["paid", "cancelled"], paid: ["issued", "paid"] };
  if (!transitions[current]?.includes(next)) throw new BillingError("Ce changement d’état n’est pas disponible pour ce document.");
}
export function assertIssuable(document: BillingDocument) {
  const body = parseBody(document.body);
  if (!body.client.address) throw new BillingError("Renseigne l’adresse complète du client avant de finaliser.");
  if (totals(body).total <= 0) throw new BillingError("Le montant du document doit être supérieur à zéro.");
  if (document.kind === "invoice" && (!document.issuer.iban || !document.issuer.payee || !document.issuer.payeeAddress)) throw new BillingError("Complète les coordonnées bancaires dans les paramètres, puis enregistre le brouillon.");
}

export const importedInvoiceSchema = z.object({
  id: z.uuid(), number: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/, "Numéro invalide."),
  clientName: text(160).min(1), clientAddress: text(400), project: text(160), subject: text(2000),
  date, dueDate: date, totalCents: cents.min(1),
  payment: z.enum(["unknown", "unpaid", "paid"]), paidDate: date.nullable(),
}).refine(value => value.dueDate >= value.date, "Vérifie la date d’échéance.")
  .refine(value => value.payment === "paid" || value.paidDate === null, "La date de paiement exige une facture payée.")
  .refine(value => !value.paidDate || (value.paidDate >= value.date && value.paidDate <= swissToday()), "Vérifie la date de paiement.");
export type ImportedInvoiceInput = z.infer<typeof importedInvoiceSchema>;
export function pdfFilename(number: string) { return number.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 60) + ".pdf"; }
export function statusTone(document: BillingDocument, today: string) {
  if (document.status === "paid" || document.status === "accepted") return "success";
  if (document.status === "issued" && document.body.dueDate < today) return "late";
  return document.status === "cancelled" || document.status === "refused" ? "muted" : document.status === "issued" ? "open" : "draft";
}
