"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, FileUp, Settings2 } from "lucide-react";
import { billingCommand, type BillingCommand } from "@/app/gestion/billing-actions";
import { emptyBody, type BillingData, type BillingDocument, type DocumentBody, type DocumentKind } from "@/lib/gestion/billing/model";
import { DocumentEditor } from "./document-editor";
import { BillingSettingsForm } from "./settings-form";
import { DocumentList } from "./document-list";
import { DocumentDetail } from "./document-detail";
import { ImportInvoiceForm } from "./import-form";

export function BillingWorkspace({ initial, kind, today, initialDocumentId }: { initial: BillingData; kind: DocumentKind; today: string; initialDocumentId?: string }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [selectedId, setSelectedId] = useState<string | null>(initial.documents.some(doc => doc.id === initialDocumentId && doc.kind === kind) ? initialDocumentId! : null);
  const [editor, setEditor] = useState<{ id: string; body: DocumentBody; revision: number | null } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const idempotency = useRef(new Map<string, string>());
  const document = data.documents.find(item => item.id === selectedId);
  const quote = kind === "quote";
  const requestId = (key: string) => { if (!idempotency.current.has(key)) idempotency.current.set(key, crypto.randomUUID()); return idempotency.current.get(key)!; };
  const run = (command: BillingCommand, success: string, done?: () => void) => {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await billingCommand(command);
        if (!result.ok) { setFeedback({ error: true, message: result.message }); return; }
        setData(result.data); idempotency.current.clear();
        if (result.id) { setSelectedId(result.id); setEditor(null); }
        setFeedback({ error: false, message: success }); done?.();
        if (command.action === "derive" && result.id && kind === "quote") router.push(`/gestion?vue=factures&document=${result.id}`);
      } catch { setFeedback({ error: true, message: "La réponse n’a pas pu être reçue. Recharge la page pour vérifier l’état du document avant de réessayer." }); }
    });
  };
  const create = () => { setSelectedId(null); setEditor({ id: crypto.randomUUID(), body: emptyBody(today, data.settings), revision: null }); setImportOpen(false); setFeedback(null); };
  const select = (doc: BillingDocument) => {
    setSelectedId(doc.id); setEditor(null); setFeedback(null);
    if (doc.kind !== kind) router.push(`/gestion?vue=${doc.kind === "quote" ? "devis" : "factures"}&document=${doc.id}`);
  };
  const close = () => { setSelectedId(null); setEditor(null); setImportOpen(false); setFeedback(null); router.replace(`/gestion?vue=${quote ? "devis" : "factures"}`,{scroll:false}); };
  const selectedKind = document?.kind || kind;
  return <div className="ops-billing">
    {!editor && !importOpen && <div className="ops-billing-toolbar-top"><p>{quote ? "Une proposition, un accord, puis la facture." : "Tes prestations, leurs factures et les paiements reçus."}</p><div className="ops-billing-actions"><button disabled={pending} className="ops-button ops-button-secondary" onClick={() => { setSettingsOpen(!settingsOpen); setFeedback(null); }}><Settings2 size={16} aria-hidden="true" /><span>Coordonnées</span></button>{!quote && !document && <button disabled={pending} className="ops-button ops-button-secondary" onClick={() => setImportOpen(true)}><FileUp size={17} aria-hidden="true" />Importer</button>}{!document && <button disabled={pending} className="ops-button ops-button-primary" onClick={create}><FilePlus2 size={17} aria-hidden="true" />{quote ? "Nouveau devis" : "Nouvelle facture"}</button>}</div></div>}
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "ops-error" : "ops-feedback"}>{feedback.message}</p>}
    {settingsOpen && <BillingSettingsForm initial={data.settings} busy={pending} onClose={() => setSettingsOpen(false)} onSave={settings => run({ action: "settings", data: settings }, "Coordonnées enregistrées. Enregistre à nouveau un brouillon existant pour les y reprendre.", () => setSettingsOpen(false))} />}
    {importOpen ? <ImportInvoiceForm today={today} onClose={() => setImportOpen(false)} onImported={(result,id) => { setData(result); setSelectedId(id); setImportOpen(false); setFeedback({error:false,message:"Facture ajoutée à l’historique. Seule la page 1 a été conservée."}); }} />
    : editor ? <DocumentEditor key={`${editor.id}:${editor.revision}`} initial={editor.body} document={document} kind={selectedKind} clients={data.clients} settings={document?.number ? document.issuer : data.settings} busy={pending} financialLocked={document?.status === "paid" || document?.kind === "quote" && data.documents.some(doc => doc.sourceQuote === document.id && doc.status !== "cancelled")} onClose={() => setEditor(null)} onSave={body => document?.number ? run({ action: "revise", id: document.id, revision: document.revision, data: body }, "Modifications enregistrées. La version précédente du PDF reste accessible.") : run({ action: "save", id: editor.id, kind: selectedKind, revision: editor.revision, data: body }, "Brouillon enregistré. Vérifie le PDF avant de finaliser.")} />
    : document ? <DocumentDetail key={`${document.id}:${document.revision}`} document={document} documents={data.documents} versions={data.versions?.filter(version => version.documentId === document.id)} today={today} busy={pending} onClose={close} onSelect={select}
      onEdit={() => setEditor({id:document.id,body:document.body,revision:document.revision})}
      onDuplicate={() => run({action:"duplicate",source:document.id,id:requestId(`duplicate:${document.id}`)},"Copie créée en brouillon, avec de nouvelles dates.")}
      onIssue={() => run({action:"issue",id:document.id,revision:document.revision},"Document finalisé. Le PDF est prêt à être envoyé et conservé dans Wisp.")}
      onTransition={(status,paidDate) => { if (status !== "draft" && status !== "unknown") run({action:"transition",id:document.id,revision:document.revision,status,paidDate},status === "paid" ? "Paiement enregistré." : "État du document mis à jour."); }}
      onDerive={(role,amountCents) => run({action:"derive",quote:document.id,id:requestId(`${document.id}:${role}`),role,amountCents},"Brouillon de facture préparé. Tu peux le vérifier et ajuster ses dates.")}
    /> : <DocumentList documents={data.documents.filter(doc => doc.kind === kind)} kind={kind} today={today} busy={pending} onSelect={select} onCreate={create} />}
  </div>;
}
