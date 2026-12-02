"use client";
import { useRef, useState } from "react";
import { FileUp, FileCheck2, ArrowLeft } from "lucide-react";
import { importedInvoiceSchema, swissToday, type BillingData, type ImportedInvoiceInput } from "@/lib/gestion/billing/model";

export function ImportInvoiceForm({ today, onClose, onImported }: { today: string; onClose: () => void; onImported: (data: BillingData, id: string) => void }) {
  const id = useRef(crypto.randomUUID());
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [value, setValue] = useState<ImportedInvoiceInput>({ id: id.current, number: "", clientName: "", clientAddress: "", project: "", subject: "", date: today, dueDate: today, totalCents: 0, payment: "unknown", paidDate: null });
  const set = <K extends keyof ImportedInvoiceInput>(key: K, data: ImportedInvoiceInput[K]) => setValue(previous => ({ ...previous, [key]: data }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    const metadata = importedInvoiceSchema.safeParse(value);
    if (!metadata.success) { setError(metadata.error.issues[0].message); return; }
    if (!file || file.size > 4 * 1024 * 1024) { setError("Choisis un PDF de moins de 4 Mo."); return; }
    const form = new FormData(); form.set("pdf", file); form.set("metadata", JSON.stringify(metadata.data));
    setBusy(true);
    try {
      const response = await fetch("/api/gestion/documents/import", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.ok) { setError(result.message || "L’import n’a pas pu être terminé."); return; }
      onImported(result.data, result.id);
    } catch { setError("La réponse n’a pas pu être reçue. Vérifie la liste avant de réessayer."); }
    finally { setBusy(false); }
  };
  return <form className="ops-billing-form ops-import-form" onSubmit={save}>
    <div className="ops-billing-heading"><div><p className="ops-eyebrow">HISTORIQUE</p><h2>Ajouter une facture existante</h2><p>Son numéro et son document d’origine sont conservés.</p></div><button type="button" disabled={busy} className="ops-button ops-button-secondary" onClick={onClose}><ArrowLeft size={16} aria-hidden="true" />Retour</button></div>
    <fieldset disabled={busy} className="ops-panel ops-panel-padded"><legend>Document d’origine</legend>
      <label className="ops-import-drop"><FileUp size={28} aria-hidden="true" /><strong>{file?.name || "Choisir le PDF de la facture"}</strong><span>PDF · 4 Mo maximum · seule la page 1 sera conservée</span><input type="file" accept="application/pdf,.pdf" required onChange={e => setFile(e.target.files?.[0] || null)} /></label>
      <p className="ops-import-note"><FileCheck2 size={17} aria-hidden="true" />L’import ajoute une facture à ton historique. Il ne crée pas une nouvelle facture à envoyer.</p>
    </fieldset>
    <fieldset disabled={busy} className="ops-panel ops-panel-padded"><legend>Informations de la facture</legend><div className="ops-billing-fields">
      <label className="ops-billing-field"><span>Numéro d’origine *</span><input required maxLength={60} value={value.number} onChange={e => set("number", e.target.value)} placeholder="20260915-1" /></label>
      <label className="ops-billing-field"><span>Client *</span><input required maxLength={160} value={value.clientName} onChange={e => set("clientName", e.target.value)} /></label>
      <label className="ops-billing-field"><span>Projet</span><input maxLength={160} value={value.project} onChange={e => set("project", e.target.value)} /></label>
      <label className="ops-billing-field"><span>Montant total CHF *</span><input type="number" min="0.01" step="0.01" max="1000000" required value={value.totalCents ? value.totalCents / 100 : ""} onChange={e => set("totalCents", Math.round(Number(e.target.value) * 100))} /></label>
      <label className="ops-billing-field"><span>Date de facture *</span><input type="date" required value={value.date} onChange={e => set("date", e.target.value)} /></label>
      <label className="ops-billing-field"><span>Échéance *</span><input type="date" required min={value.date} value={value.dueDate} onChange={e => set("dueDate", e.target.value)} /></label>
      <label className="ops-billing-field"><span>État du paiement</span><select value={value.payment} onChange={e => setValue({ ...value, payment: e.target.value as typeof value.payment, paidDate: null })}><option value="unknown">À renseigner</option><option value="paid">Payée</option><option value="unpaid">À payer</option></select></label>
      {value.payment === "paid" && <label className="ops-billing-field"><span>Date du paiement, si connue</span><input type="date" min={value.date} max={swissToday()} value={value.paidDate || ""} onChange={e => set("paidDate", e.target.value || null)} /><small className="ops-hint">Tu peux laisser cette date vide.</small></label>}
      <label className="ops-billing-field"><span>Adresse du client, si disponible</span><textarea maxLength={400} value={value.clientAddress} onChange={e => set("clientAddress", e.target.value)} /></label>
      <label className="ops-billing-field"><span>Objet</span><textarea maxLength={2000} value={value.subject} onChange={e => set("subject", e.target.value)} /></label>
    </div></fieldset>
    {error && <p className="ops-error" role="alert">{error}</p>}
    <div className="ops-billing-savebar"><span>Le PDF enregistré contiendra une seule page.</span><button className="ops-button ops-button-primary" disabled={busy}>{busy ? "Import en cours…" : "Ajouter à l’historique"}</button></div>
  </form>;
}
