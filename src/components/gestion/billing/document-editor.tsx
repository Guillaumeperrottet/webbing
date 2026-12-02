"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { money, parseBody, totals, type BillingClient, type BillingDocument, type BillingSettings, type DocumentBody, type DocumentKind } from "@/lib/gestion/billing/model";

export function DocumentEditor({ document, initial, kind, clients, settings, busy, onSave, onClose, financialLocked = false }: { document?: BillingDocument; initial: DocumentBody; kind: DocumentKind; clients: BillingClient[]; settings: BillingSettings; busy: boolean; onSave: (body: DocumentBody) => void; onClose: () => void; financialLocked?: boolean }) {
  const [body, setBody] = useState(initial);
  const [error, setError] = useState("");
  const finalized = !!document?.number;
  const locked = !!document?.sourceQuote || financialLocked;
  const quote = kind === "quote";
  const set = <K extends keyof DocumentBody>(key: K, value: DocumentBody[K]) => setBody(previous => ({ ...previous, [key]: value }));
  let calculated: ReturnType<typeof totals> | null = null;
  try { calculated = totals(body); } catch { /* Invalid temporary input is reported on save. */ }
  const updateItem = (index: number, patch: Partial<DocumentBody["items"][number]>) => set("items", body.items.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <form className="ops-billing-form" onSubmit={e => { e.preventDefault(); try { const valid = parseBody(body); setError(""); onSave(valid); } catch (error) { setError(error instanceof Error ? error.message : "Vérifie les champs."); } }}>
    <div className="ops-billing-heading"><div><h2>{document ? finalized ? `Modifier ${quote ? "le devis" : "la facture"}` : "Modifier le brouillon" : quote ? "Nouveau devis" : "Nouvelle facture"}</h2><p>{finalized ? "Le numéro est conservé et le PDF précédent reste accessible dans l’historique." : "Tout reste modifiable jusqu’à la finalisation."}</p></div><button type="button" disabled={busy} className="ops-button ops-button-secondary" onClick={onClose}>Retour à la liste</button></div>
    <div className="ops-editor-section-label"><span>01</span><h3>Client et projet</h3></div>
    <fieldset disabled={busy} className="ops-panel ops-panel-padded"><legend className="ops-sr-only">Client et projet</legend>
      {!locked && clients.length > 0 && <label className="ops-billing-field"><span>Reprendre un client</span><select value={body.client.id || ""} onChange={e => { const client = clients.find(c => c.id === e.target.value); set("client", client ? { ...client } : { name: "", address: "", email: "" }); }}><option value="">Nouveau client</option>{clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>}
      <div className="ops-billing-fields"><label className="ops-billing-field"><span>Client / entreprise *</span><input required maxLength={160} readOnly={locked} value={body.client.name} onChange={e => set("client", { ...body.client, name: e.target.value })} /></label>
        <label className="ops-billing-field"><span>E-mail du client</span><input type="email" maxLength={200} readOnly={locked} value={body.client.email} onChange={e => set("client", { ...body.client, email: e.target.value })} /></label>
        <label className="ops-billing-field"><span>Adresse complète du client</span><textarea maxLength={400} readOnly={locked} value={body.client.address} onChange={e => set("client", { ...body.client, address: e.target.value })} /></label>
        <label className="ops-billing-field"><span>Projet</span><input maxLength={160} value={body.project} onChange={e => set("project", e.target.value)} /></label>
        <label className="ops-billing-field"><span>{finalized ? "Numéro conservé" : "Numéro souhaité (facultatif)"}</span><input readOnly={finalized} maxLength={60} value={document?.number || body.requestedNumber || ""} placeholder="Automatique à la finalisation" onChange={e => set("requestedNumber", e.target.value)} />{!finalized && <small>Vérifié et réservé uniquement à la finalisation.</small>}</label>
        <label className="ops-billing-field"><span>Date du {quote ? "devis" : "document"} *</span><input type="date" required value={body.date} onChange={e => set("date", e.target.value)} /></label>
        <label className="ops-billing-field"><span>{quote ? "Valable jusqu’au" : "Date d’échéance"} *</span><input type="date" required min={body.date} value={body.dueDate} onChange={e => set("dueDate", e.target.value)} /></label>
        <label className="ops-billing-field"><span>Date ou période des prestations</span><input maxLength={160} placeholder="Ex. novembre 2026" value={body.servicePeriod} onChange={e => set("servicePeriod", e.target.value)} /></label>
      </div>
      <label className="ops-billing-field"><span>Objet</span><textarea maxLength={2000} value={body.subject} onChange={e => set("subject", e.target.value)} /></label>
    </fieldset>
    <div className="ops-editor-section-label"><span>02</span><h3>Prestations</h3></div>
    <fieldset disabled={busy} className="ops-panel ops-panel-padded"><legend className="ops-sr-only">Prestations</legend>
      {locked && <p className="ops-notice">{document?.sourceQuote ? `Montants repris du devis ${document.sourceNumber}. Les acomptes sont déduits automatiquement dans le solde.` : document?.status === "paid" ? "Les prestations d’une facture payée sont conservées. Les dates et remarques restent modifiables." : "Ce devis possède des factures liées. Les montants et le client restent conservés."}</p>}
      <div className="ops-billing-lines">{body.items.map((item, index) => <div className="ops-billing-line" key={index}>
        <label className="ops-billing-field ops-billing-description"><span>Prestation {index + 1} *</span><textarea required maxLength={500} readOnly={locked} value={item.description} onChange={e => updateItem(index, { description: e.target.value })} /></label>
        <label className="ops-billing-field"><span>Quantité *</span><input type="number" required readOnly={locked} min="0.01" max="10000" step="0.01" value={item.quantity || ""} onChange={e => updateItem(index, { quantity: Number(e.target.value) })} /></label>
        <label className="ops-billing-field"><span>Unité</span><select disabled={locked} value={item.unit} onChange={e => updateItem(index, { unit: e.target.value as typeof item.unit })}>{["h", "forfait", "unité", "jour", "mois"].map(unit => <option key={unit}>{unit}</option>)}</select></label>
        <label className="ops-billing-field"><span>Prix unitaire CHF *</span><input type="number" required readOnly={locked} min="0" max="1000000" step="0.01" value={item.unitPriceCents / 100} onChange={e => updateItem(index, { unitPriceCents: Math.round(Number(e.target.value) * 100) })} /></label>
        <div className="ops-billing-line-total"><span>Total</span><strong>{money(calculated?.lines[index] ?? 0)}</strong></div>
        {!locked && <button type="button" className="ops-billing-icon" disabled={body.items.length === 1} aria-label={`Supprimer la prestation ${index + 1}`} onClick={() => set("items", body.items.filter((_, i) => i !== index))}><Trash2 size={17} aria-hidden="true" /></button>}
      </div>)}</div>
      {!locked && <button type="button" disabled={body.items.length >= 50} className="ops-button ops-button-secondary" onClick={() => set("items", [...body.items, { description: "", quantity: 1, unit: "forfait", unitPriceCents: 0 }])}><Plus size={16} aria-hidden="true" />Ajouter une prestation</button>}
    </fieldset>
    <div className="ops-billing-bottom"><fieldset disabled={busy} className="ops-panel ops-panel-padded"><legend>Remarques et conditions</legend>
      <label className="ops-billing-field"><span>Remarques</span><textarea maxLength={3000} value={body.notes} onChange={e => set("notes", e.target.value)} /></label>
      <label className="ops-billing-field"><span>Conditions de paiement</span><textarea maxLength={1500} value={body.terms} onChange={e => set("terms", e.target.value)} /></label>
      <p className="ops-hint">Émetteur : {settings.name}. Les coordonnées bancaires viennent des paramètres.</p>
    </fieldset><section className="ops-panel ops-panel-padded ops-billing-total" aria-label="Total du document"><dl><div><dt>Sous-total</dt><dd>{money(calculated?.subtotal ?? 0)}</dd></div></dl>
      <label className="ops-billing-field"><span>Rabais CHF</span><input type="number" min="0" max="1000000" step="0.01" disabled={busy} readOnly={locked} value={body.discountCents / 100} onChange={e => set("discountCents", Math.round(Number(e.target.value) * 100))} /></label>
      {body.deductions.map(deduction => <p key={deduction.number}>Acompte {deduction.number}<strong>− {money(deduction.amountCents)}</strong></p>)}
      <p className="ops-hint">Non assujetti à la TVA</p><div className="ops-billing-grand-total"><span>{quote ? "Montant du devis" : "Montant à payer"}</span><strong>{calculated ? money(calculated.total) : "Vérifie le rabais"}</strong></div>
    </section></div>
    {error && <p className="ops-error" role="alert">{error}</p>}
    <div className="ops-billing-savebar"><span>{calculated ? money(calculated.total) : "Total à vérifier"} · {finalized ? "Nouvelle version" : "Brouillon"}</span><button disabled={busy} className="ops-button ops-button-primary">{busy ? "Enregistrement…" : finalized ? "Enregistrer les modifications" : "Enregistrer le brouillon"}</button></div>
  </form>;
}
