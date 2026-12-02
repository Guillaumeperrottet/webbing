"use client";
import { useState } from "react";
import { clientSchema, type BillingClient } from "@/lib/gestion/billing/model";

export function ClientForm({ initial, busy, onSave, onClose }: { initial: BillingClient; busy: boolean; onSave: (client: BillingClient) => void; onClose: () => void }) {
  const [client, setClient] = useState(initial);
  const [error, setError] = useState("");
  return <form className="ops-panel ops-panel-padded ops-billing-form ops-client-form" onSubmit={event => {
    event.preventDefault();
    const parsed = clientSchema.safeParse(client);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setError(""); onSave(parsed.data);
  }}>
    <div className="ops-billing-heading"><div><h2>Modifier les coordonnées</h2><p>Renseigne ici les informations à reprendre dans tes documents.</p></div><button type="button" disabled={busy} className="ops-button ops-button-secondary" onClick={onClose}>Annuler</button></div>
    <fieldset disabled={busy}><legend className="ops-sr-only">Coordonnées du client</legend><div className="ops-billing-fields">
      <label className="ops-billing-field"><span>Client / entreprise *</span><input required maxLength={160} autoComplete="organization" value={client.name} onChange={event => setClient(previous => ({ ...previous, name: event.target.value }))} /></label>
      <label className="ops-billing-field"><span>E-mail du client</span><input type="email" maxLength={200} autoComplete="email" value={client.email} onChange={event => setClient(previous => ({ ...previous, email: event.target.value }))} /></label>
      <label className="ops-billing-field ops-client-address"><span>Adresse complète du client</span><textarea maxLength={400} autoComplete="street-address" placeholder="Rue et numéro&#10;NPA et localité&#10;Pays si nécessaire" value={client.address} onChange={event => setClient(previous => ({ ...previous, address: event.target.value }))} /><small>Cette adresse est nécessaire pour finaliser un devis ou une facture.</small></label>
    </div></fieldset>
    <p className="ops-hint">La fiche et les brouillons sont mis à jour ensemble. Les factures liées à un devis accepté conservent les coordonnées de ce devis. Les documents finalisés gardent leur contenu et leur PDF.</p>
    {error && <p className="ops-error" role="alert">{error}</p>}
    <button className="ops-button ops-button-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer le client"}</button>
  </form>;
}
