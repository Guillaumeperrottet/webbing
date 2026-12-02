import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { displayDate, money, totals, type BillingDocument } from "./model";

/** The issued bytes are stored once; downloading never regenerates an issued PDF. */
export async function renderBillingPdf(document: BillingDocument): Promise<Buffer> {
  const { body, issuer } = document;
  const amounts = totals(body);
  const quote = document.kind === "quote";
  const label = quote ? "Devis" : document.role === "deposit" ? "Facture d’acompte" : document.role === "balance" ? "Facture de solde" : "Facture";
  const draft = !document.number;
  const preview = process.env.WEBBING_BILLING_PREVIEW === "1";
  const doc = new PDFDocument({ size: "A4", margins: { top: 54, bottom: 65, left: 48, right: 48 }, bufferPages: true, info: { Title: `${label} ${document.number || "Brouillon"}`, Author: issuer.name, Subject: body.project } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => { doc.on("data", chunk => chunks.push(Buffer.from(chunk))); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  const fonts = path.join(process.cwd(), "public/fonts");
  doc.registerFont("regular", path.join(fonts, "SF-Pro-Display-Regular.woff"));
  doc.registerFont("bold", path.join(fonts, "SF-Pro-Display-Bold.woff"));
  const ink = "#24212a", grey = "#736b78", line = "#e7e2e9", accent = "#a82d56", width = 499;
  const regular = () => doc.font("regular").fontSize(9.5).fillColor(ink);
  const ensure = (height: number) => { if (doc.y + height > 758) { doc.addPage(); regular(); doc.y = 60; } };
  const block = (title: string, value: string) => {
    if (!value) return;
    ensure(60);
    doc.font("bold").fontSize(10).fillColor(ink).text(title, 48, doc.y, { width });
    doc.moveDown(0.4); regular().text(value, 48, doc.y, { width, lineGap: 1.5 }); doc.moveDown(0.6);
  };
  doc.rect(48, 36, width, 2).fill(accent);
  doc.image(path.join(process.cwd(), "public/webbing_informatique.png"), 48, 40, { fit: [95, 72] });
  doc.font("bold").fontSize(20).fillColor(ink).text(label, 300, 57, { width: 247, align: "right" });
  doc.fontSize(12).text(document.number || (body.requestedNumber ? `BROUILLON · ${body.requestedNumber}` : "BROUILLON"), 300, 85, { width: 247, align: "right" });
  if (draft) doc.font("regular").fontSize(9).fillColor(grey).text("Aperçu · document non émis", 300, 105, { width: 247, align: "right" });
  if (!draft && (document.pdfVersion || 1) > 1) doc.font("regular").fontSize(9).fillColor(grey).text(`Version ${document.pdfVersion}`, 300, 105, { width: 247, align: "right" });
  regular().text(issuer.name, 48, 118, { width: 230 }).text(issuer.address, { width: 230, lineGap: 0 });
  doc.moveDown(0.4).fillColor(grey).text([issuer.phone, issuer.email, issuer.website].filter(Boolean).join("\n"), { width: 230, lineGap: 0 });
  const leftEnd = doc.y;
  doc.font("bold").fontSize(10).fillColor(grey).text("CLIENT", 320, 118, { width: 227 });
  doc.moveDown(0.4); regular().text(body.client.name, 320, doc.y, { width: 227 }).text(body.client.address, { width: 227, lineGap: 2 });
  if (body.client.email) doc.text(body.client.email, { width: 227 });
  doc.y = Math.max(leftEnd, doc.y) + 18;
  regular().text(`Date : ${displayDate(body.date)}     ${quote ? "Valable jusqu’au" : "Échéance"} : ${displayDate(body.dueDate)}`, 48, doc.y, { width });
  if (body.project) doc.text(`Projet : ${body.project}`, { width });
  if (body.servicePeriod) doc.text(`Période de prestation : ${body.servicePeriod}`, { width });
  if (document.sourceNumber) doc.text(`Selon le devis ${document.sourceNumber}`, { width });
  doc.moveDown(1);
  block("OBJET", body.subject);
  const tableHeader = () => {
    ensure(60); const y = doc.y;
    doc.rect(48, y, width, 25).fill(ink);
    doc.font("bold").fontSize(8).fillColor("white");
    doc.text("DESCRIPTION", 56, y + 8, { width: 243 }); doc.text("QUANTITÉ", 303, y + 8, { width: 62, align: "right" });
    doc.text("PRIX UNIT.", 372, y + 8, { width: 75, align: "right" }); doc.text("TOTAL", 450, y + 8, { width: 89, align: "right" });
    doc.y = y + 25;
  };
  tableHeader();
  body.items.forEach((item, index) => {
    regular(); const height = Math.max(27, doc.heightOfString(item.description, { width: 238, lineGap: 2 }) + 14);
    if (doc.y + height > 752) { doc.addPage(); doc.y = 60; tableHeader(); }
    const y = doc.y;
    if (index % 2 === 0) doc.rect(48, y, width, height).fill("#f7f5f8");
    regular().text(item.description, 56, y + 8, { width: 238, lineGap: 2 });
    doc.fontSize(9).text(`${item.quantity.toLocaleString("fr-CH")} ${item.unit}`, 298, y + 8, { width: 67, align: "right" });
    doc.text(money(item.unitPriceCents), 369, y + 8, { width: 78, align: "right" });
    doc.text(money(amounts.lines[index]), 451, y + 8, { width: 88, align: "right" });
    doc.y = y + height;
  });
  doc.y += 16;
  const sum = (title: string, value: number, prominent = false) => {
    ensure(32); const y = doc.y;
    if (prominent) doc.roundedRect(220, y - 7, 327, 32, 3).fill("#faf0f4");
    doc.font(prominent ? "bold" : "regular").fontSize(prominent ? 16 : 10).fillColor(prominent ? accent : ink);
    doc.text(title, 230, y, { width: 160, align: "right" }); doc.text(money(value), 397, y, { width: 150, align: "right" }); doc.y = y + (prominent ? 30 : 20);
  };
  sum("Sous-total", amounts.subtotal);
  if (body.discountCents) sum("Rabais", -body.discountCents);
  body.deductions.forEach(item => sum(`Acompte ${item.number}`, -item.amountCents));
  sum(quote ? "Montant du devis" : "Montant à payer", amounts.total, true);
  regular().fontSize(9).fillColor(grey).text("Non assujetti à la TVA", 48, doc.y, { width, align: "right" }); doc.moveDown(0.8);
  block("REMARQUES", body.notes);
  block("CONDITIONS DE PAIEMENT", body.terms);
  if (!quote) block("COMPTE / PAYABLE À", [issuer.iban.replace(/(.{4})/g, "$1 ").trim(), issuer.payee, issuer.payeeAddress].filter(Boolean).join("\n"));
  if (quote) {
    ensure(42); regular().text("Bon pour accord", 48, doc.y); doc.moveDown(1.2);
    doc.text("Lieu et date : ____________________     Signature : ____________________", 48, doc.y, { width });
  }
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    // Keep footer outside flowing content without causing an automatic new page.
    doc.page.margins.bottom = 0;
    if (preview) doc.font("bold").fontSize(8).fillColor(accent).text("EXEMPLE · ESPACE D’ESSAI", 48, 770, { width: 499, align: "right", lineBreak: false });
    doc.moveTo(48, 785).lineTo(547, 785).lineWidth(0.5).stroke(line);
    doc.font("regular").fontSize(8).fillColor(grey).text(`${issuer.name} · ${issuer.email}`, 48, 796, { width: 370, lineBreak: false });
    doc.text(`${draft ? "Brouillon · " : (document.pdfVersion || 1) > 1 ? `Version ${document.pdfVersion} · ` : ""}${i + 1} / ${pages.count}`, 430, 796, { width: 117, align: "right", lineBreak: false });
  }
  doc.end();
  return result;
}
