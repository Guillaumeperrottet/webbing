import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { displayDate, money, totals, type BillingDocument } from "./model";

/** Issued PDFs are stored per version; downloading never changes their presentation. */
export async function renderBillingPdf(document: BillingDocument): Promise<Buffer> {
  const { body, issuer } = document;
  const amounts = totals(body), quote = document.kind === "quote", draft = !document.number;
  const label = quote ? "Devis" : document.role === "deposit" ? "Facture d’acompte" : document.role === "balance" ? "Facture de solde" : "Facture";
  const preview = process.env.WEBBING_BILLING_PREVIEW === "1";
  const left = 48, right = 547, width = right - left, bottom = 752;
  const ink = "#242428", muted = "#65656c", line = "#dedee2", tint = "#f3f3f4", accent = "#84354e";
  const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 90, left, right: 48 }, bufferPages: true, info: { Title: `${label} ${document.number || "Brouillon"}`, Author: issuer.name, Subject: body.project } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => { doc.on("data", chunk => chunks.push(Buffer.from(chunk))); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  const fonts = path.join(process.cwd(), "public/fonts");
  doc.registerFont("regular", path.join(fonts, "SF-Pro-Display-Regular.woff"));
  doc.registerFont("bold", path.join(fonts, "SF-Pro-Display-Bold.woff"));
  const regular = (size = 9) => doc.font("regular").fontSize(size).fillColor(ink);
  const rule = (y: number, x = left, end = right) => doc.moveTo(x, y).lineTo(end, y).lineWidth(0.5).stroke(line);
  const ensure = (height: number) => { if (doc.y + height > bottom) { doc.addPage(); doc.y = 48; regular(); } };
  const block = (title: string, value: string) => {
    if (!value) return;
    regular();
    const height = doc.heightOfString(value, { width, lineGap: 2 }) + 27;
    ensure(Math.min(height, bottom - 48));
    const y = doc.y;
    doc.font("bold").fontSize(7.5).fillColor(muted).text(title.toLocaleUpperCase("fr"), left, y, { width });
    regular().text(value, left, y + 15, { width, lineGap: 2 });
    doc.y += 15;
  };

  // Brand header, followed by the document title and two equal address columns.
  doc.rect(0, 0, doc.page.width, 4).fill(accent);
  doc.font("bold").fontSize(12).fillColor(ink).text(issuer.name, left, 38, { width: 370 });
  regular(8).fillColor(muted).text(issuer.website, left, 57, { width: 370 });
  doc.image(path.join(process.cwd(), "public/webbing_informatique.png"), 480, 25, { fit: [67, 52] });
  rule(85);
  doc.font("bold").fontSize(25).fillColor(ink).text(label, left, 103, { width });
  regular(9).fillColor(muted).text(document.number || (body.requestedNumber ? `Brouillon · ${body.requestedNumber}` : "Brouillon · numéro à la finalisation"), left, 137, { width: 370 });
  if (draft) {
    doc.roundedRect(468, 132, 79, 20, 5).fill(tint);
    doc.font("bold").fontSize(8).fillColor(muted).text("Brouillon", 473, 138, { width: 69, align: "center" });
  }
  const party = (title: string, name: string, address: string, x: number) => {
    doc.font("bold").fontSize(7).fillColor(muted).text(title, x, 156, { width: 235 });
    doc.font("bold").fontSize(9).fillColor(ink).text(name, x, 171, { width: 235 });
    regular().text(address, x, doc.y + 3, { width: 235, lineGap: 1 });
    return doc.y;
  };
  const issuerEnd = party("ÉMETTEUR", issuer.name, issuer.address, left);
  const clientEnd = party("DESTINATAIRE", body.client.name, body.client.address, 312);
  doc.y = Math.max(issuerEnd, clientEnd) + 21;
  const metadata = [
    ...(body.project ? [{ label: "PROJET", value: body.project }] : []),
    ...(body.servicePeriod ? [{ label: "PRESTATIONS", value: body.servicePeriod }] : []),
    { label: "ÉMISSION", value: displayDate(body.date) },
    { label: quote ? "VALABLE JUSQU’AU" : "ÉCHÉANCE", value: displayDate(body.dueDate) },
  ];
  const cellWidth = width / metadata.length, metadataY = doc.y;
  rule(metadataY);
  let metadataEnd = metadataY;
  metadata.forEach((item, i) => {
    const x = left + i * cellWidth;
    doc.font("bold").fontSize(7).fillColor(muted).text(item.label, x, metadataY + 12, { width: cellWidth - 12 });
    regular(8.5).text(item.value, x, metadataY + 27, { width: cellWidth - 12, lineGap: 1 });
    metadataEnd = Math.max(metadataEnd, doc.y);
  });
  doc.y = metadataEnd + 22;
  if (document.sourceNumber) { regular(8).fillColor(muted).text(`Selon le devis ${document.sourceNumber}`, left, doc.y, { width }); doc.y += 13; }
  block("Objet", body.subject);

  const tableHeader = () => {
    ensure(55);
    const y = doc.y;
    doc.rect(left, y, width, 23).fill(tint);
    doc.font("bold").fontSize(7.5).fillColor(ink);
    doc.text("Prestation", left + 6, y + 8, { width: 240 });
    doc.text("Qté / unité", 300, y + 8, { width: 60, align: "right" });
    doc.text("Prix unitaire", 368, y + 8, { width: 78, align: "right" });
    doc.text("Montant", 454, y + 8, { width: 87, align: "right" });
    doc.y = y + 23;
  };
  tableHeader();
  body.items.forEach((item, index) => {
    regular();
    const height = Math.max(27, doc.heightOfString(item.description, { width: 240, lineGap: 2 }) + 14);
    if (doc.y + height > bottom) { doc.addPage(); doc.y = 48; tableHeader(); }
    const y = doc.y;
    regular().text(item.description, left + 6, y + 7, { width: 240, lineGap: 2 });
    regular(8.5).text(`${item.quantity.toLocaleString("fr-CH")} ${item.unit}`, 300, y + 7, { width: 60, align: "right" });
    doc.text(money(item.unitPriceCents), 368, y + 7, { width: 78, align: "right" });
    doc.text(money(amounts.lines[index]), 454, y + 7, { width: 87, align: "right" });
    rule(y + height); doc.y = y + height;
  });

  // Keep the complete amount summary together whenever it fits on one page.
  doc.y += 12;
  ensure(65 + (body.deductions.length + (body.discountCents ? 1 : 0)) * 19);
  const sum = (title: string, value: number, prominent = false) => {
    ensure(30);
    const y = doc.y;
    if (prominent) rule(y - 5, 290);
    doc.font(prominent ? "bold" : "regular").fontSize(prominent ? 11 : 9).fillColor(prominent ? ink : muted);
    const height = Math.max(prominent ? 25 : 19, doc.heightOfString(title, { width: 150 }) + 8);
    doc.text(title, 290, y, { width: 150 });
    doc.text(money(value), 443, y, { width: 104, align: "right" });
    doc.y = y + height;
  };
  sum("Sous-total", amounts.subtotal);
  if (body.discountCents) sum("Rabais", -body.discountCents);
  body.deductions.forEach(item => sum(`Acompte ${item.number}`, -item.amountCents));
  sum(quote ? "Total du devis" : "Total de la facture", amounts.total, true);
  regular(8).fillColor(muted).text("Non assujetti à la TVA", 290, doc.y, { width: 257, align: "right" });
  doc.y += 22;
  block("Remarques", body.notes);
  if (quote) block("Conditions de paiement", body.terms);
  else {
    const payment = [issuer.iban.replace(/(.{4})/g, "$1 ").trim(), issuer.payee, issuer.payeeAddress.replace(/\n/g, ", ")].filter(Boolean).join("\n");
    regular(8.5);
    const height = Math.max(doc.heightOfString(body.terms, { width: 235, lineGap: 2 }), doc.heightOfString(payment, { width: 235, lineGap: 2 })) + 25;
    if (height > 120) { block("Conditions de paiement", body.terms); block("Coordonnées de paiement", payment); }
    else {
      ensure(height); const y = doc.y;
      [["CONDITIONS DE PAIEMENT", body.terms, left], ["COORDONNÉES DE PAIEMENT", payment, 312]].forEach(([title, value, x]) => {
        doc.font("bold").fontSize(7.5).fillColor(muted).text(String(title), Number(x), y, { width: 235 });
        regular(8.5).text(String(value), Number(x), y + 15, { width: 235, lineGap: 2 });
      });
      doc.y = y + height;
    }
  }
  if (quote) {
    ensure(62); const y = doc.y;
    doc.font("bold").fontSize(8).fillColor(muted).text("BON POUR ACCORD", left, y);
    regular().text("Lieu et date", left, y + 30, { width: 75 }); rule(y + 42, 125, 280);
    regular().text("Signature", 312, y + 30, { width: 60 }); rule(y + 42, 375, right);
  }
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i); doc.page.margins.bottom = 0;
    if (preview) doc.font("bold").fontSize(8).fillColor(accent).text("EXEMPLE · ESPACE D’ESSAI", left, 766, { width, align: "right", lineBreak: false });
    rule(783);
    regular(7).fillColor(muted).text([issuer.name, issuer.phone, issuer.email].filter(Boolean).join(" · "), left, 794, { width: 390, lineBreak: false });
    regular(7).fillColor(muted).text(`${draft ? "Brouillon · " : (document.pdfVersion || 1) > 1 ? `Version ${document.pdfVersion} · ` : ""}${i + 1} / ${pages.count}`, 440, 794, { width: 107, align: "right", lineBreak: false });
  }
  doc.end();
  return result;
}
