import { displayDate, documentStatusLabel, money, type BillingClient, type BillingData, type BillingDocument } from "./model";

export type ReportYear = "all" | string;
export type Totals = { invoiced: number; paid: number; outstanding: number; unknown: number; overdue: number; draft: number; invoiceCount: number; paidCount: number };
export type ClientReport = { key: string; client: BillingClient; documents: BillingDocument[]; totals: Totals };
export const isInvoice = (doc: BillingDocument) => doc.kind === "invoice" && ["issued", "paid", "unknown"].includes(doc.status);
export const inYear = (date: string, year: ReportYear) => year === "all" || date.slice(0,4) === year;
export function reportYears(documents: BillingDocument[], today: string) {
  return [...new Set([today.slice(0,4), ...documents.flatMap(doc => [doc.body.date.slice(0,4), ...(doc.paidDate ? [doc.paidDate.slice(0,4)] : [])])])].sort().reverse();
}
export function validReportYear(value: string | null | undefined): value is ReportYear { return value === "all" || !!value && /^\d{4}$/.test(value); }
export function documentClientKey(doc: BillingDocument) { return doc.body.client.id || `name:${doc.body.client.name.trim().replace(/\s+/g," ").toLocaleLowerCase("fr-CH")}`; }
export function sumDocuments(documents: BillingDocument[], today: string): Totals {
  const result: Totals = { invoiced:0,paid:0,outstanding:0,unknown:0,overdue:0,draft:0,invoiceCount:0,paidCount:0 };
  for (const doc of documents) {
    if (doc.kind !== "invoice") continue;
    if (doc.status === "draft") { result.draft += doc.totalCents; continue; }
    if (!isInvoice(doc)) continue;
    result.invoiced += doc.totalCents; result.invoiceCount++;
    if (doc.status === "paid") { result.paid += doc.totalCents; result.paidCount++; }
    if (doc.status === "unknown") result.unknown += doc.totalCents;
    if (doc.status === "issued") { result.outstanding += doc.totalCents; if (doc.body.dueDate < today) result.overdue += doc.totalCents; }
  }
  return result;
}
export function clientReports(data: BillingData, year: ReportYear, today: string): ClientReport[] {
  const groups = new Map<string,{client:BillingClient;documents:BillingDocument[]}>();
  for (const client of data.clients) if (client.id) groups.set(client.id,{client,documents:[]});
  for (const document of data.documents) {
    const key = documentClientKey(document);
    if (!groups.has(key)) groups.set(key,{client:document.body.client,documents:[]});
    if (inYear(document.body.date,year)) groups.get(key)!.documents.push(document);
  }
  return [...groups].map(([key,group]) => ({key,...group,totals:sumDocuments(group.documents,today)})).sort((a,b) => a.client.name.localeCompare(b.client.name,"fr-CH"));
}
export function quotesToInvoice(documents: BillingDocument[], year: ReportYear) {
  return documents.filter(doc => doc.kind === "quote" && doc.status === "accepted" && inYear(doc.body.date,year)).map(quote => {
    const linked = documents.filter(doc => doc.sourceQuote === quote.id && doc.status !== "cancelled");
    const invoiced = linked.filter(isInvoice).reduce((sum,doc) => sum+doc.totalCents,0);
    return {quote,remaining:Math.max(0,quote.totalCents-invoiced),drafts:linked.filter(doc => doc.status === "draft")};
  }).filter(row => row.remaining > 0);
}
export function annualReport(data: BillingData, year: ReportYear, today: string) {
  const documents = data.documents.filter(doc => inYear(doc.body.date,year));
  const datedPayments = data.documents.filter(doc => isInvoice(doc) && doc.status === "paid" && doc.paidDate && inYear(doc.paidDate,year));
  const undatedPayments = documents.filter(doc => isInvoice(doc) && doc.status === "paid" && !doc.paidDate);
  const months = Array.from({length:12},(_,month) => ({month:month+1,invoiced:0,received:0}));
  for (const doc of documents.filter(isInvoice)) months[Number(doc.body.date.slice(5,7))-1].invoiced += doc.totalCents;
  for (const doc of datedPayments) months[Number(doc.paidDate!.slice(5,7))-1].received += doc.totalCents;
  return {documents,totals:sumDocuments(documents,today),clients:clientReports(data,year,today),datedPayments,
    received:datedPayments.reduce((sum,doc) => sum+doc.totalCents,0),
    undated:undatedPayments.reduce((sum,doc) => sum+doc.totalCents,0),months,toInvoice:quotesToInvoice(data.documents,year)};
}

/** Text entered by a user must never become an Excel formula. Numeric columns
 * below are generated from integer cents, separately from untrusted text. */
export function csvText(value: string) {
  const safe = /^[\s\uFEFF]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'"+value : value;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function billingCsv(data: BillingData, options: {year:ReportYear;client?:string;type:"factures"|"clients"|"paiements"}, today: string) {
  const {year,client,type}=options;
  const selectClient=(doc:BillingDocument) => !client || documentClientKey(doc) === client;
  const rows: (string|number)[][]=[];
  const amount=(n:number) => (n/100).toFixed(2);
  if (type === "clients") {
    rows.push(["Client","Adresse","E-mail","Factures émises","Facturé CHF","Factures payées CHF","À encaisser CHF","Paiement inconnu CHF","En retard CHF","Brouillons CHF"]);
    for (const row of clientReports(data,year,today).filter(row => !client || row.key === client)) rows.push([row.client.name,row.client.address,row.client.email,row.totals.invoiceCount,amount(row.totals.invoiced),amount(row.totals.paid),amount(row.totals.outstanding),amount(row.totals.unknown),amount(row.totals.overdue),amount(row.totals.draft)]);
  } else {
    rows.push(["Numéro","Client","Projet","Date facture","Échéance","Montant CHF","État","Date paiement","Montant payé CHF","Date paiement inconnue","Type","Devis d’origine","Origine"]);
    const selected=data.documents.filter(doc => isInvoice(doc) && selectClient(doc) && (type === "paiements" ? doc.status === "paid" && doc.paidDate && inYear(doc.paidDate,year) : inYear(doc.body.date,year)));
    for (const doc of selected) rows.push([doc.number||"",doc.body.client.name,doc.body.project,doc.body.date,doc.body.dueDate,amount(doc.totalCents),documentStatusLabel(doc,today),doc.paidDate||"",doc.status === "paid" ? amount(doc.totalCents) : "0.00",doc.status === "paid" && !doc.paidDate ? "Oui" : "Non",doc.role === "deposit" ? "Acompte" : doc.role === "balance" ? "Solde" : "Facture",doc.sourceNumber||"",doc.origin === "imported" ? "Import" : "Webbing"]);
  }
  return "\uFEFF"+rows.map(row => row.map(value => typeof value === "number" ? String(value) : csvText(value)).join(";")).join("\r\n")+"\r\n";
}
export function reminderText(doc: BillingDocument, today: string) {
  if (doc.kind !== "invoice" || doc.status !== "issued" || !doc.number) return null;
  const late=doc.body.dueDate < today;
  return `Objet : ${late ? "Rappel" : "Suivi"} de la facture ${doc.number}\n\nBonjour,\n\nJe reviens vers vous au sujet de la facture n° ${doc.number}${doc.body.project ? ` concernant ${doc.body.project}` : ""}, d’un montant de ${money(doc.totalCents)}, ${late ? "arrivée à échéance le" : "dont l’échéance est le"} ${displayDate(doc.body.dueDate)}.\n\nSauf erreur de ma part, son règlement ne m’est pas encore parvenu. Pourriez-vous vérifier et me tenir informé ? Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.\n\nMerci et belle journée,\n${doc.issuer.name}`;
}
