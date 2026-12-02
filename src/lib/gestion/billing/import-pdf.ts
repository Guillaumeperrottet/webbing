import "server-only";
import { PDFDocument, PDFName } from "pdf-lib";
import { BillingError } from "./model";

export const maximumInvoicePdfBytes = 4 * 1024 * 1024;
/** Only the first visual page is retained. No source document catalog is copied. */
export async function firstInvoicePage(bytes: Uint8Array): Promise<Buffer> {
  if (!bytes.length || bytes.length > maximumInvoicePdfBytes || !Buffer.from(bytes.subarray(0, 1024)).includes(Buffer.from("%PDF-"))) throw new BillingError("Choisis un PDF de moins de 4 Mo.");
  try {
    const source = await PDFDocument.load(bytes, { updateMetadata: false });
    if (!source.getPageCount()) throw new Error("Empty PDF");
    const target = await PDFDocument.create();
    const [page] = await target.copyPages(source, [0]);
    // Imported invoices are static documents: do not carry interactive actions,
    // annotations, file attachments or links from an uploaded PDF into the archive.
    page.node.delete(PDFName.of("Annots"));
    page.node.delete(PDFName.of("AA"));
    target.addPage(page);
    target.setProducer("Webbing · extraction de la page 1");
    const pdf = Buffer.from(await target.save());
    if (pdf.length > maximumInvoicePdfBytes * 2) throw new BillingError("La page extraite dépasse la taille prise en charge.");
    return pdf;
  } catch (error) {
    if (error instanceof BillingError) throw error;
    throw new BillingError("Ce PDF ne peut pas être importé. Utilise un PDF lisible et sans mot de passe.");
  }
}
