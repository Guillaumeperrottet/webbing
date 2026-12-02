import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { firstInvoicePage } from "../src/lib/gestion/billing/import-pdf";
import { importedInvoiceSchema, pdfFilename } from "../src/lib/gestion/billing/model";

test("invoice import retains only page one and discards the source document catalog", async () => {
  const source = await PDFDocument.create();
  const font = await source.embedFont(StandardFonts.Helvetica);
  source.addPage([595,842]).drawText("Page 1: the invoice",{font});
  source.addPage([400,400]).drawText("Page 2: excluded",{font});
  source.addPage([300,300]).drawText("Page 3: excluded",{font});
  await source.attach(new Uint8Array([1,2,3]),"excluded-attachment.txt");
  const bytes = await firstInvoicePage(await source.save());
  const result = await PDFDocument.load(bytes);
  assert.equal(result.getPageCount(),1);
  assert.equal(result.getPage(0).getWidth(),595);
  assert.equal(result.getPage(0).getHeight(),842);
  assert.equal(result.catalog.get(PDFName.of("Names")),undefined,"embedded files are not retained");
  assert.equal(result.getPage(0).node.get(PDFName.of("Annots")),undefined);
  await assert.rejects(() => firstInvoicePage(Buffer.from("not a PDF")),/PDF/);
});
test("a paid historical invoice can have an unknown payment date and retains its original number", () => {
  const input = {id:"a8d03f4d-b3c8-46bf-9cc0-d44954cdd798",number:"20260915-1",clientName:"Client test",clientAddress:"",project:"Prototype",subject:"",date:"2026-09-15",dueDate:"2026-10-15",totalCents:297455,payment:"paid",paidDate:null};
  assert.equal(importedInvoiceSchema.parse(input).paidDate,null);
  assert.equal(importedInvoiceSchema.safeParse({...input,paidDate:"2026-08-01"}).success,false);
  assert.equal(importedInvoiceSchema.safeParse({...input,number:'bad"\r\nheader'}).success,false);
  assert.equal(pdfFilename("2026/001"),"2026-001.pdf");
});
