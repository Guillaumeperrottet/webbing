"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { billingCommand } from "@/app/gestion/billing-actions";
import { ClientForm } from "./client-form";
import { ArrowLeft, ArrowUpRight, CalendarDays, Download, PencilLine, Search, UsersRound } from "lucide-react";
import { annualReport, clientReports, reportYears, type ReportYear, type Totals } from "@/lib/gestion/billing/reports";
import { displayDate, documentStatusLabel, money, statusTone, type BillingClient, type BillingData, type BillingDocument } from "@/lib/gestion/billing/model";

const documentHref=(doc:BillingDocument) => `/gestion?vue=${doc.kind === "quote" ? "devis" : "factures"}&document=${doc.id}`;
const documentLabel=(doc:BillingDocument) => doc.number || `Brouillon${doc.body.requestedNumber ? ` · ${doc.body.requestedNumber}` : ""}`;
function YearPicker({value,onChange,years}:{value:ReportYear;onChange:(year:ReportYear)=>void;years:string[]}) {
  return <label className="ops-report-year"><CalendarDays size={16} aria-hidden="true" /><span className="ops-sr-only">Année de facturation</span><select value={value} onChange={e=>onChange(e.target.value)}><option value="all">Toutes les années</option>{[...new Set([...(value !== "all" ? [value] : []),...years])].sort().reverse().map(year=><option key={year} value={year}>{year}</option>)}</select></label>;
}
function ExportMenu({year,client}:{year:ReportYear;client?:string}) {
  const [type,setType]=useState("factures");
  const query=new URLSearchParams({annee:year,type});if(client)query.set("client",client);
  return <div className="ops-report-export"><label><span className="ops-sr-only">Contenu du CSV</span><select value={type} onChange={e=>setType(e.target.value)}><option value="factures">Factures</option><option value="clients">Totaux clients</option><option value="paiements">Paiements datés</option></select></label><a href={`/api/gestion/documents/export?${query}`} className="ops-button ops-button-secondary"><Download size={16} aria-hidden="true" />Exporter CSV</a></div>;
}
function ReportMetrics({totals}:{totals:Totals}) {
  return <div className="ops-report-metrics">{[["Facturé",totals.invoiced,"Factures émises"],["Factures payées",totals.paid,`${totals.paidCount} règlement${totals.paidCount>1?"s":""} enregistré${totals.paidCount>1?"s":""}`],["À encaisser",totals.outstanding,"Paiements en attente"],["En brouillon",totals.draft,"À vérifier avant émission"]].map(([label,value,hint])=><section key={label}><span>{label}</span><strong>{money(Number(value))}</strong><small>{hint}</small></section>)}</div>;
}
function History({documents,today}:{documents:BillingDocument[];today:string}) {
  return <div className="ops-report-history">{documents.length?documents.map(doc=><Link href={documentHref(doc)} key={doc.id}><div><strong>{documentLabel(doc)}</strong><span>{doc.kind === "quote" ? "Devis" : "Facture"}{doc.body.project ? ` · ${doc.body.project}` : ""}</span><small>{displayDate(doc.body.date)}</small></div><div><strong>{money(doc.totalCents)}</strong><span className={`ops-document-status ops-document-status-${statusTone(doc,today)}`}>{documentStatusLabel(doc,today)}</span></div><ArrowUpRight size={17} aria-hidden="true" /></Link>):<p className="ops-report-empty">Aucun document pour cette période.</p>}</div>;
}
function ClientTable({rows,onSelect}:{rows:ReturnType<typeof clientReports>;onSelect:(key:string)=>void}) {
  return <div className="ops-table-scroll"><table className="ops-table ops-report-client-table"><caption className="ops-sr-only">Totaux par client</caption><thead><tr><th>Client</th><th>Factures</th><th>Facturé</th><th>Payé</th><th>À encaisser</th><th>Brouillons</th><th><span className="ops-sr-only">Ouvrir</span></th></tr></thead><tbody>{rows.map(row=><tr key={row.key}><td><button className="ops-report-client-link" onClick={()=>onSelect(row.key)}><span>{row.client.name[0]?.toLocaleUpperCase("fr")}</span><span><strong>{row.client.name}</strong><small>{row.client.email||row.client.address?.split("\n")[0]||"Coordonnées à compléter"}</small></span></button></td><td>{row.totals.invoiceCount}</td><td>{money(row.totals.invoiced)}</td><td>{money(row.totals.paid)}</td><td>{money(row.totals.outstanding)}{row.totals.unknown>0&&<small className="ops-report-unknown">+ {money(row.totals.unknown)} à préciser</small>}</td><td>{money(row.totals.draft)}</td><td><button className="ops-billing-row-open" aria-label={`Ouvrir le client ${row.client.name}`} onClick={()=>onSelect(row.key)}><ArrowUpRight size={17} aria-hidden="true" /></button></td></tr>)}</tbody></table></div>;
}
export function ClientsView({data:initial,today,initialClient,initialYear}:{data:BillingData;today:string;initialClient?:string;initialYear?:string}) {
  const [year,setYear]=useState<ReportYear>(initialYear||"all");
  const [data,setData]=useState(initial);
  const [search,setSearch]=useState("");
  const [editing,setEditing]=useState(false);
  const [pending,startTransition]=useTransition();
  const [feedback,setFeedback]=useState<{error:boolean;message:string}|null>(null);
  const [selected,setSelected]=useState(initialClient||"");
  const rows=clientReports(data,year,today),client=rows.find(row=>row.key===selected);
  const filtered=rows.filter(row=>`${row.client.name} ${row.client.email}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")));
  const saveClient=(next:BillingClient)=>{
    if(!client)return;
    const previous=client.client;
    setFeedback(null);
    startTransition(async()=>{
      try {
        const result=await billingCommand({action:"client",data:next,previous});
        if(!result.ok){setFeedback({error:true,message:result.message});return;}
        setData(result.data);setEditing(false);
        const count=result.updatedDrafts||0;
        setFeedback({error:false,message:`Coordonnées enregistrées.${count ? ` ${count} brouillon${count>1?"s":""} mis à jour.` : ""}`});
      } catch {setFeedback({error:true,message:"Les coordonnées n’ont pas pu être confirmées. Actualise la fiche avant de réessayer."});}
    });
  };
  const selectClient=(key:string)=>{setSelected(key);setEditing(false);setFeedback(null);};
  return <div className="ops-billing ops-reports">
    {feedback && <p role={feedback.error?"alert":"status"} className={feedback.error?"ops-error":"ops-feedback"}>{feedback.message}</p>}
    <div className="ops-report-toolbar"><YearPicker value={year} onChange={setYear} years={reportYears(data.documents,today)} /><ExportMenu year={year} client={client?.key} /></div>
    {client?<>
      <button className="ops-text-button" disabled={pending} onClick={()=>selectClient("")}><ArrowLeft size={17} aria-hidden="true" />Tous les clients</button>
      <div className="ops-report-client-heading"><span>{client.client.name[0]}</span><div><h2>{client.client.name}</h2><p>{client.client.email||""}</p><p className="ops-billing-prewrap">{client.client.address||"Adresse à compléter."}</p></div>{client.client.id && <button className="ops-button ops-button-secondary" disabled={pending} onClick={()=>{setEditing(!editing);setFeedback(null);}}><PencilLine size={16} aria-hidden="true" />{editing?"Fermer les coordonnées":"Modifier les coordonnées"}</button>}</div>
      {editing && <ClientForm key={client.key} initial={client.client} busy={pending} onSave={saveClient} onClose={()=>setEditing(false)} />}
      <ReportMetrics totals={client.totals} />
      {client.totals.unknown>0&&<p className="ops-report-note">Le paiement de {money(client.totals.unknown)} reste à renseigner. Ce montant n’est pas ajouté aux factures à encaisser.</p>}
      <section className="ops-billing-ledger"><header className="ops-report-section-heading"><h2>Factures et brouillons</h2><span>{year === "all" ? "Toutes les années" : year}</span></header><History documents={client.documents.filter(doc=>doc.kind==="invoice")} today={today} /></section>
      <section className="ops-billing-ledger"><header className="ops-report-section-heading"><h2>Devis</h2></header><History documents={client.documents.filter(doc=>doc.kind==="quote")} today={today} /></section>
    </>:<>
      <div className="ops-report-toolbar"><p>{rows.length} client{rows.length>1?"s":""} · montants en CHF</p><label className="ops-billing-search"><Search size={17} aria-hidden="true" /><span className="ops-sr-only">Rechercher un client</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nom ou e-mail du client…" /></label></div>
      <section className="ops-billing-ledger">{filtered.length?<ClientTable rows={filtered} onSelect={selectClient} />:<div className="ops-billing-empty"><UsersRound size={30} aria-hidden="true" /><h2>Aucun client à afficher.</h2><p>Les clients sont mémorisés lors de la création d’un devis ou d’une facture.</p></div>}</section>
    </>}
    <p className="ops-report-footnote">Les totaux suivent la date des factures. Les devis, brouillons et documents annulés restent séparés du montant facturé.</p>
  </div>;
}
export function AnnualView({data,today,initialYear}:{data:BillingData;today:string;initialYear?:string}) {
  const [year,setYear]=useState<ReportYear>(initialYear||today.slice(0,4));
  const [allMonths,setAllMonths]=useState(false);
  const router=useRouter();
  const report=annualReport(data,year,today);
  const months=report.months.filter(month=>allMonths||month.invoiced||month.received);
  const clientLink=(key:string)=>`/gestion?vue=clients&client=${encodeURIComponent(key)}&annee=${year}`;
  return <div className="ops-billing ops-reports">
    <div className="ops-report-toolbar"><YearPicker value={year} onChange={setYear} years={reportYears(data.documents,today)} /><ExportMenu year={year} /></div>
    <ReportMetrics totals={report.totals} />
    <p className="ops-report-footnote">{year === "all" ? "Toutes les factures" : `Factures datées de ${year}`} · les montants payés et à encaisser correspondent à l’état actuel de ces factures.</p>
    <section className="ops-report-cash"><div><span>Encaissements avec une date de paiement{year === "all" ? "" : ` en ${year}`}</span><strong>{money(report.received)}</strong><small>{report.datedPayments.length} paiement{report.datedPayments.length>1?"s":""} daté{report.datedPayments.length>1?"s":""}</small></div><p>{report.undated>0?`${money(report.undated)} sont marqués payés sur les factures sélectionnées, avec une date de paiement inconnue. Ils sont conservés dans « Factures payées » et ne sont pas attribués à un mois d’encaissement.`:"Les paiements sont répartis selon leur date réelle, y compris ceux de factures émises une autre année."}</p></section>
    {report.totals.unknown>0&&<p className="ops-report-note">Paiement à renseigner : {money(report.totals.unknown)}.</p>}
    <section className="ops-billing-ledger"><header className="ops-report-section-heading"><div><h2>Par client</h2><p>Factures de la période sélectionnée.</p></div></header><ClientTable rows={report.clients.filter(row=>row.documents.length)} onSelect={key=>router.push(clientLink(key))} /></section>
    <div className="ops-report-columns"><section className="ops-billing-ledger"><header className="ops-report-section-heading"><div><h2>Au fil des mois</h2>{year === "all" && <p>Cumul de toutes les années, par mois.</p>}</div><button className="ops-text-button" onClick={()=>setAllMonths(!allMonths)}>{allMonths?"Mois actifs":"Tous les mois"}</button></header><div className="ops-table-scroll"><table className="ops-table ops-report-months"><thead><tr><th>Mois</th><th>Facturé</th><th>Encaissements datés</th></tr></thead><tbody>{months.map(month=><tr key={month.month}><td>{new Intl.DateTimeFormat("fr-CH",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2026,month.month-1,1)))}</td><td>{money(month.invoiced)}</td><td>{money(month.received)}</td></tr>)}</tbody></table>{!months.length&&<p className="ops-report-empty">Aucun mouvement daté pour cette période.</p>}</div></section>
    <section className="ops-billing-ledger"><header className="ops-report-section-heading"><div><h2>À facturer</h2><p>Devis acceptés avec un montant restant à facturer.</p></div></header><div className="ops-report-to-invoice">{report.toInvoice.length?report.toInvoice.map(row=><Link key={row.quote.id} href={documentHref(row.drafts[0]||row.quote)}><span><strong>{row.quote.body.client.name}</strong><small>{row.quote.number} · {row.quote.body.project}</small></span><span><strong>{money(row.remaining)}</strong><small>{row.drafts.length?"Brouillon en cours":"Préparer la facture"}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>):<p className="ops-report-empty">Tous les devis acceptés sont facturés.</p>}</div></section></div>
  </div>;
}
