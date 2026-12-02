import assert from "node:assert/strict";
import { test } from "node:test";
import { annualReport, billingCsv, clientReports, csvText, quotesToInvoice, reminderText, sumDocuments } from "../src/lib/gestion/billing/reports";
import { defaultSettings, emptyBody, parseBody, type BillingData, type BillingDocument } from "../src/lib/gestion/billing/model";
const today="2026-12-02";
function doc(id:string, status:BillingDocument["status"], amount:number, patch:Partial<BillingDocument>={}):BillingDocument {
  const body=emptyBody("2026-11-20",defaultSettings);
  body.client={id:"c",name:"Graphomouv",address:"Bulle",email:""};
  body.items=[{description:"Prestation",quantity:1,unit:"forfait",unitPriceCents:amount}];
  return {id,kind:"invoice",status,role:"standard",number:status==="draft"?null:id,revision:1,body,issuer:defaultSettings,totalCents:amount,sourceQuote:null,sourceNumber:null,issuedAt:null,paidDate:null,...patch};
}
const data=(documents:BillingDocument[]):BillingData=>({settings:defaultSettings,clients:[],documents});
test("client totals keep unpaid, unknown and draft amounts separate from paid invoices",()=>{
  const docs=[doc("paid","paid",297455),doc("draft","draft",304000),doc("open","issued",20000),doc("unknown","unknown",10000),doc("cancelled","cancelled",99999),doc("quote","accepted",900000,{kind:"quote"})];
  assert.deepEqual(sumDocuments(docs,today),{invoiced:327455,paid:297455,outstanding:20000,unknown:10000,overdue:0,draft:304000,invoiceCount:3,paidCount:1});
  docs[2].body.dueDate="2026-12-01";assert.equal(sumDocuments(docs,today).overdue,20000);
  const rows=clientReports(data(docs),"2026",today);assert.equal(rows.length,1);assert.equal(rows[0].totals.draft,304000);
  const another=doc("other","paid",1);another.body.client={...another.body.client,id:"different-id"};
  assert.equal(clientReports(data([...docs,another]),"all",today).length,2,"same names with different client IDs stay distinct");
});
test("annual cash uses the actual payment year and never invents an unknown payment date",()=>{
 const previous=doc("old","paid",10000,{paidDate:"2026-01-02"});previous.body.date="2025-12-01";
 const undated=doc("undated","paid",297455),future=doc("later","paid",20000,{paidDate:"2027-01-01"});
 const report=annualReport(data([previous,undated,future,doc("draft","draft",304000)]),"2026",today);
 assert.equal(report.received,10000);assert.equal(report.totals.invoiced,317455);assert.equal(report.totals.paid,317455);assert.equal(report.undated,297455);
 assert.equal(report.months[0].received,10000);assert.equal(report.months.reduce((n,m)=>n+m.received,0),10000);assert.equal(report.months[10].invoiced,317455);
});
test("accepted quote remaining amount accounts for deposits and balance once, including drafts",()=>{
 const quote=doc("q","accepted",100000,{kind:"quote"}),deposit=doc("dep","paid",30000,{sourceQuote:"q",role:"deposit"}),balance=doc("bal","draft",70000,{sourceQuote:"q",role:"balance"});
 const docs=[quote,deposit,balance,doc("cancel","cancelled",99999,{sourceQuote:"q"})];
 assert.equal(quotesToInvoice(docs,"2026")[0].remaining,70000);assert.equal(quotesToInvoice(docs,"2026")[0].drafts[0].id,"bal");
 balance.status="issued";assert.equal(quotesToInvoice(docs,"2026").length,0);assert.equal(sumDocuments(docs,today).invoiced,100000);
});
test("CSV exports obey client, invoice year and receipt year filters and exclude drafts",()=>{
 const a=doc("20260915-1","paid",297455),draft=doc("20261120-2","draft",304000);
 const other=doc("other","issued",10000);other.body.client={...other.body.client,id:"other"};
 const old=doc("old","paid",1234,{paidDate:"2026-01-02"});old.body.date="2025-12-01";
 const d=data([a,draft,other,old]);
 const csv=billingCsv(d,{year:"2026",client:"c",type:"factures"},today);
 assert.ok(csv.startsWith("\uFEFF"));assert.ok(csv.endsWith("\r\n"));assert.ok(csv.includes('"2974.55"'));assert.ok(csv.includes('"Oui"'));assert.ok(!csv.includes("20261120-2"));assert.ok(!csv.includes('"other"'));assert.ok(!csv.includes('"old"'));
 const payments=billingCsv(d,{year:"2026",type:"paiements"},today);assert.ok(payments.includes('"old"'));assert.ok(!payments.includes("20260915-1"));
 const clients=billingCsv(d,{year:"2026",client:"c",type:"clients"},today);assert.ok(clients.includes('"3040.00"'));
 assert.equal(csvText('a;"b\nc'), '"a;""b\nc"');
 for(const value of ['=1+1','+SUM(A1)',' -1','@cmd','\tvalue','\n=1'])assert.ok(csvText(value).startsWith('"\''));
});
test("requested numbers validate before saving and reminder stays unavailable for a draft",()=>{
 const draft=doc("d","draft",304000);draft.body.client.id=undefined;
 assert.equal(parseBody({...draft.body,requestedNumber:"20261120-2"}).requestedNumber,"20261120-2");
 assert.throws(()=>parseBody({...draft.body,requestedNumber:'bad\nnumber'}),/Numéro invalide/);
 assert.equal(reminderText(draft,today),null);
 const future=reminderText(doc("F-2026-001","issued",100),today)!;assert.ok(future.includes("dont l’échéance est le"));assert.ok(!future.includes("arrivée à échéance"));
});
