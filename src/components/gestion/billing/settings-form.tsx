"use client";
import { useState } from "react";
import type { BillingSettings } from "@/lib/gestion/billing/model";
export function BillingSettingsForm({ initial, busy, onSave, onClose }: { initial: BillingSettings; busy: boolean; onSave: (settings: BillingSettings) => void; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const field = (key: keyof BillingSettings, label: string, multiline = false, required = false) => <label className="ops-billing-field" key={key}><span>{label}</span>{multiline ? <textarea value={value[key]} required={required} maxLength={key === "paymentTerms" ? 1500 : 400} onChange={e => setValue({ ...value, [key]: e.target.value })} /> : <input type={key === "email" ? "email" : "text"} value={value[key]} required={required} maxLength={key === "iban" ? 40 : 160} onChange={e => setValue({ ...value, [key]: e.target.value })} />}</label>;
  return <form className="ops-panel ops-panel-padded ops-billing-form" onSubmit={e => { e.preventDefault(); onSave(value); }}>
    <div className="ops-billing-heading"><div><h2>Coordonnées des documents</h2><p>Ces informations seront reprises lors du prochain enregistrement d’un brouillon.</p></div><button type="button" className="ops-button ops-button-secondary" onClick={onClose} disabled={busy}>Fermer</button></div>
    <fieldset disabled={busy}><legend>Webbing</legend><div className="ops-billing-fields">{field("name", "Nom de facturation", false, true)}{field("address", "Adresse de facturation", true, true)}{field("phone", "Téléphone")}{field("email", "E-mail", false, true)}{field("website", "Site internet")}</div></fieldset>
    <fieldset disabled={busy}><legend>Paiement par virement</legend><p className="ops-hint">Vérifie ces coordonnées avant ta première facture.</p><div className="ops-billing-fields">{field("iban", "IBAN")}{field("payee", "Titulaire du compte")}{field("payeeAddress", "Adresse du titulaire", true)}{field("paymentTerms", "Conditions proposées par défaut", true)}</div></fieldset>
    <p className="ops-hint">Facturation en CHF · Non assujetti à la TVA · Numérotation distincte D-AAAA-001 et F-AAAA-001.</p>
    <button className="ops-button ops-button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer les coordonnées"}</button>
  </form>;
}
