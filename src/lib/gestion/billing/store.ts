import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { BillingError, addDays, assertIssuable, assertTransition, clientSchema, defaultSettings, parseBody, settingsSchema, swissToday, totals, validDate, importedInvoiceSchema, pdfFilename, type BillingData, type BillingDocument, type BillingVersion, type DocumentBody, type DocumentKind, type DocumentRole, type DocumentStatus } from "./model";

const columns = `id,kind,status,role,number,pdf_version AS "pdfVersion",revision,body,issuer,total_cents AS "totalCents",source_quote AS "sourceQuote",source_number AS "sourceNumber",issued_at::text AS "issuedAt",paid_date::text AS "paidDate"`;
const importColumns = `id,'invoice'::text AS kind,status,'standard'::text AS role,number,1::int AS "pdfVersion",revision,body,issuer,total_cents AS "totalCents",NULL::uuid AS "sourceQuote",NULL::text AS "sourceNumber",imported_at::text AS "issuedAt",paid_date::text AS "paidDate",'imported'::text AS origin,source_filename AS "sourceFilename"`;
export class BillingStore {
  constructor(private readonly pool: Pool, private readonly render: (document: BillingDocument) => Promise<Buffer>) {}
  private async transaction<T>(work: (client: PoolClient) => Promise<T>) {
    const client = await this.pool.connect();
    try { await client.query("BEGIN"); const result = await work(client); await client.query("COMMIT"); return result; }
    catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }
  private async event(client: PoolClient, id: string | null, kind: string, actor: string, detail = "") {
    await client.query("INSERT INTO ops_billing_events(document_id,kind,actor,detail) VALUES($1,$2,$3,$4)", [id, kind, actor, detail]);
  }
  async settings() { return (await this.pool.query("SELECT data FROM ops_billing_settings WHERE id=true")).rows[0]?.data || { ...defaultSettings }; }
  async list(): Promise<BillingData> {
    const [settings, clients, documents, imports, versions] = await Promise.all([
      this.settings(),
      this.pool.query("SELECT data || jsonb_build_object('id',id) AS data FROM ops_billing_clients ORDER BY lower(data->>'name')"),
      this.pool.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents ORDER BY created_at DESC`),
      this.pool.query<BillingDocument>(`SELECT ${importColumns} FROM ops_billing_imported_invoices`),
      this.pool.query<BillingVersion>('SELECT document_id AS "documentId",version,body->>\'date\' AS date,total_cents AS "totalCents",archived_at::text AS "archivedAt" FROM ops_billing_document_versions ORDER BY version DESC'),
    ]);
    return { settings, versions: versions.rows, clients: clients.rows.map(row => row.data), documents: [...documents.rows, ...imports.rows].sort((a,b) => b.body.date.localeCompare(a.body.date) || (b.issuedAt || "").localeCompare(a.issuedAt || "")) };
  }
  async saveSettings(input: unknown, actor: string) {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) throw new BillingError("Vérifie les coordonnées : " + parsed.error.issues[0].message);
    return this.transaction(async client => {
      await client.query("INSERT INTO ops_billing_settings(id,data) VALUES(true,$1) ON CONFLICT(id) DO UPDATE SET data=excluded.data", [JSON.stringify(parsed.data)]);
      await this.event(client, null, "settings", actor, "Coordonnées de facturation mises à jour");
    });
  }
  async saveClient(input: unknown, previous: unknown, actor: string) {
    const parsed = clientSchema.safeParse(input), expected = clientSchema.safeParse(previous);
    if (!parsed.success) throw new BillingError("Vérifie les coordonnées du client : " + parsed.error.issues[0].message);
    if (!expected.success || !parsed.data.id || expected.data.id !== parsed.data.id) throw new BillingError("Client introuvable. Actualise sa fiche.");
    const customer = parsed.data;
    return this.transaction(async client => {
      // Document saves lock the document before the client. Keep that same order
      // here to avoid a deadlock when a draft and its client are edited together.
      const drafts = (await client.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents WHERE status='draft' AND source_quote IS NULL AND body->'client'->>'id'=$1 ORDER BY id FOR UPDATE`, [customer.id])).rows;
      const row = (await client.query("SELECT data || jsonb_build_object('id',id) AS data FROM ops_billing_clients WHERE id=$1 FOR UPDATE", [customer.id])).rows[0];
      if (!row) throw new BillingError("Client introuvable. Actualise sa fiche.");
      if (!isDeepStrictEqual(clientSchema.parse(row.data), expected.data)) throw new BillingError("Les coordonnées de ce client ont changé dans un autre onglet. Actualise sa fiche avant de réessayer.");
      await client.query("UPDATE ops_billing_clients SET data=$2,updated_at=now() WHERE id=$1", [customer.id, JSON.stringify(customer)]);
      let updated = 0;
      for (const draft of drafts) {
        if (isDeepStrictEqual(draft.body.client, customer)) continue;
        await client.query("UPDATE ops_billing_documents SET body=$2,revision=revision+1,updated_at=now() WHERE id=$1", [draft.id, JSON.stringify({ ...draft.body, client: customer })]);
        await this.event(client, draft.id, "client_updated", actor, "Coordonnées du client mises à jour depuis sa fiche");
        updated++;
      }
      await this.event(client, null, "client_updated", actor, `${customer.id} · ${updated} brouillon(s) mis à jour`);
      return updated;
    });
  }
  async get(id: string) {
    const document = (await this.pool.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents WHERE id=$1`, [id])).rows[0]
      || (await this.pool.query<BillingDocument>(`SELECT ${importColumns} FROM ops_billing_imported_invoices WHERE id=$1`, [id])).rows[0];
    if (!document) throw new BillingError("Document introuvable.");
    return document;
  }
  private async lock(client: PoolClient, id: string) {
    // Always lock the parent before its invoice, including for cancellation.
    const pointer = (await client.query("SELECT source_quote FROM ops_billing_documents WHERE id=$1", [id])).rows[0];
    if (!pointer) throw new BillingError("Document introuvable.");
    if (pointer.source_quote) await client.query("SELECT id FROM ops_billing_documents WHERE id=$1 FOR UPDATE", [pointer.source_quote]);
    return (await client.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents WHERE id=$1 FOR UPDATE`, [id])).rows[0];
  }
  private revision(document: BillingDocument, revision: number) {
    if (document.revision !== revision) throw new BillingError("Ce document a changé dans un autre onglet. Actualise la page avant de réessayer.");
  }
  async save(id: string, kind: DocumentKind, input: unknown, revision: number | null, actor: string) {
    const body = parseBody(input);
    return this.transaction(async client => {
      // Serialize new saves as well, including retries with the same document id.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [id]);
      const exists = (await client.query("SELECT id FROM ops_billing_documents WHERE id=$1", [id])).rowCount;
      const current = exists ? await this.lock(client, id) : null;
      if (!current && (await client.query("SELECT id FROM ops_billing_imported_invoices WHERE id=$1", [id])).rowCount) throw new BillingError("Une facture importée ne peut pas être modifiée.");
      if (current) {
        this.revision(current, revision ?? 0);
        if (current.kind !== kind || current.status !== "draft") throw new BillingError("Seul un brouillon peut être modifié.");
        if (current.sourceQuote) {
          const immutable = (b: DocumentBody) => ({ client: b.client, items: b.items, discountCents: b.discountCents, deductions: b.deductions });
          if (!isDeepStrictEqual(immutable(current.body), immutable(body))) throw new BillingError("Les montants et le client restent liés au devis. Ajuste seulement les dates, l’objet ou les remarques.");
        }
      } else if (revision !== null) throw new BillingError("Document introuvable.");
      if (!current?.sourceQuote && body.deductions.length) throw new BillingError("Les acomptes sont déduits depuis le devis d’origine.");
      const issuer = (await client.query("SELECT data FROM ops_billing_settings WHERE id=true")).rows[0]?.data || defaultSettings;
      const clientId = body.client.id || randomUUID();
      body.client = { ...body.client, id: clientId };
      await client.query("INSERT INTO ops_billing_clients(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=now()", [clientId, JSON.stringify(body.client)]);
      const total = totals(body).total;
      if (current) await client.query("UPDATE ops_billing_documents SET body=$2,issuer=$3,total_cents=$4,revision=revision+1,updated_at=now() WHERE id=$1", [id, JSON.stringify(body), JSON.stringify(issuer), total]);
      else await client.query("INSERT INTO ops_billing_documents(id,kind,body,issuer,total_cents) VALUES($1,$2,$3,$4,$5)", [id, kind, JSON.stringify(body), JSON.stringify(issuer), total]);
      await this.event(client, id, current ? "saved" : "created", actor);
      return id;
    });
  }
  async revise(id: string, revision: number, input: unknown, actor: string) {
    const body = parseBody(input);
    return this.transaction(async client => {
      const document = await this.lock(client, id);
      this.revision(document, revision);
      if (!document.number || !["issued", "accepted", "refused", "paid"].includes(document.status)) throw new BillingError("Ce document ne peut pas être modifié. Utilise le brouillon ou crée une copie.");
      if ((body.requestedNumber || "") !== (document.body.requestedNumber || "")) throw new BillingError("Le numéro d’un document finalisé est conservé.");
      if (isDeepStrictEqual(body, document.body)) return document.pdfVersion || 1;
      const financial = (b: DocumentBody) => ({ client: b.client, items: b.items, discountCents: b.discountCents, deductions: b.deductions });
      const financialChanged = !isDeepStrictEqual(financial(body), financial(document.body));
      const linked = document.kind === "quote" && (await client.query("SELECT id FROM ops_billing_documents WHERE source_quote=$1 AND status<>'cancelled' LIMIT 1", [id])).rowCount;
      if ((document.sourceQuote || linked) && financialChanged) throw new BillingError("Les montants et le client restent liés au devis et à ses factures. Les dates et remarques peuvent être corrigées.");
      if (document.status === "paid" && financialChanged) throw new BillingError("Pour modifier les prestations d’une facture payée, corrige d’abord l’état de son paiement.");
      if (document.paidDate && body.date > document.paidDate) throw new BillingError("La date de facture ne peut pas être postérieure au paiement enregistré.");
      if (!document.sourceQuote && body.deductions.length) throw new BillingError("Les acomptes sont déduits depuis le devis d’origine.");
      if (!isDeepStrictEqual(body.client, document.body.client)) {
        body.client = { ...body.client, id: body.client.id || randomUUID() };
        await client.query("INSERT INTO ops_billing_clients(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING", [body.client.id, JSON.stringify(body.client)]);
      }
      const total = totals(body).total;
      assertIssuable({ ...document, body, totalCents: total });
      const status = document.kind === "quote" && ["accepted", "refused"].includes(document.status) && !linked ? "issued" : document.status;
      const version = (document.pdfVersion || 1) + 1;
      const pdf = await this.render({ ...document, body, totalCents: total, status, pdfVersion: version });
      await client.query("INSERT INTO ops_billing_document_versions(document_id,version,revision,number,status,body,issuer,total_cents,pdf,issued_at,paid_date,actor) SELECT id,pdf_version,revision,number,status,body,issuer,total_cents,pdf,issued_at,paid_date,$2 FROM ops_billing_documents WHERE id=$1", [id, actor]);
      await client.query("UPDATE ops_billing_documents SET body=$2,total_cents=$3,pdf=$4,status=$5,pdf_version=pdf_version+1,revision=revision+1,updated_at=now() WHERE id=$1", [id, JSON.stringify(body), total, pdf, status]);
      await this.event(client, id, "revised", actor, `Version ${version} · PDF précédent conservé`);
      return version;
    });
  }
  async issue(id: string, revision: number, actor: string) {
    return this.transaction(async client => {
      const document = await this.lock(client, id);
      // A retried finalization returns the already emitted document, never a second number.
      if (document.status === "cancelled") throw new BillingError("Un document annulé ne peut pas être finalisé.");
      if (document.number) return document.number;
      this.revision(document, revision);
      if (document.status !== "draft") throw new BillingError("Seul un brouillon peut être finalisé.");
      assertIssuable(document);
      if (document.sourceQuote) {
        const quote = (await client.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents WHERE id=$1`, [document.sourceQuote])).rows[0];
        if (quote.status !== "accepted") throw new BillingError("Le devis d’origine doit être accepté.");
        // All non-cancelled invoices, including other drafts, reserve their amount.
        const others = (await client.query("SELECT COALESCE(sum(total_cents),0)::int AS total FROM ops_billing_documents WHERE source_quote=$1 AND id<>$2 AND status<>'cancelled'", [document.sourceQuote, id])).rows[0].total;
        if (others + document.totalCents > quote.totalCents) throw new BillingError("Les factures dépasseraient le montant du devis.");
      }
      const year = Number(document.body.date.slice(0, 4));
      let number = document.body.requestedNumber || "";
      if (number) {
        const numbered = /^([FD])-(\d{4})-(\d{3,})$/.exec(number);
        if (numbered) {
          const counter = Number(numbered[3]);
          if (!Number.isSafeInteger(counter) || counter < 1 || counter > 10000000) throw new BillingError("Le numéro est trop élevé pour la série automatique.");
          await client.query("INSERT INTO ops_billing_counters(kind,year,value) VALUES($1,$2,$3) ON CONFLICT(kind,year) DO UPDATE SET value=GREATEST(ops_billing_counters.value,excluded.value)", [numbered[1] === "F" ? "invoice" : "quote", Number(numbered[2]), counter]);
        }
      } else {
        const counter = (await client.query("INSERT INTO ops_billing_counters(kind,year,value) VALUES($1,$2,1) ON CONFLICT(kind,year) DO UPDATE SET value=ops_billing_counters.value+1 RETURNING value", [document.kind, year])).rows[0].value;
        number = `${document.kind === "quote" ? "D" : "F"}-${year}-${String(counter).padStart(3, "0")}`;
      }
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`billing-number:${number}`]);
      if ((await client.query("SELECT id FROM ops_billing_documents WHERE number=$1 AND id<>$2", [number, id])).rowCount) throw new BillingError("Ce numéro est déjà utilisé par un autre document.");
      if ((await client.query("SELECT id FROM ops_billing_imported_invoices WHERE number=$1", [number])).rowCount) throw new BillingError("Ce numéro appartient déjà à une facture importée.");
      const pdf = await this.render({ ...document, number });
      await client.query("UPDATE ops_billing_documents SET number=$2,pdf=$3,status='issued',issued_at=now(),revision=revision+1,updated_at=now() WHERE id=$1", [id, number, pdf]);
      await this.event(client, id, "issued", actor, number);
      return number;
    });
  }
  async transition(id: string, revision: number, status: DocumentStatus, paidDate: string | null, actor: string) {
    return this.transaction(async client => {
      const imported = (await client.query<BillingDocument>(`SELECT ${importColumns} FROM ops_billing_imported_invoices WHERE id=$1 FOR UPDATE`, [id])).rows[0];
      if (imported) {
        this.revision(imported, revision);
        assertTransition("invoice", imported.status, status);
        if (status === "paid" && paidDate && (!validDate(paidDate) || paidDate < imported.body.date || paidDate > swissToday())) throw new BillingError("Vérifie la date de paiement.");
        await client.query("UPDATE ops_billing_imported_invoices SET status=$2,paid_date=$3,revision=revision+1,updated_at=now() WHERE id=$1", [id,status,status === "paid" ? paidDate : null]);
        await client.query("INSERT INTO ops_billing_import_events(invoice_id,kind,actor,detail) VALUES($1,$2,$3,$4)", [id,status,actor,paidDate || "Date non renseignée"]);
        return;
      }
      const document = await this.lock(client, id);
      this.revision(document, revision);
      assertTransition(document.kind, document.status, status);
      if (status === "paid" && (!paidDate || !validDate(paidDate) || paidDate < document.body.date || paidDate > swissToday())) throw new BillingError("Renseigne une date de paiement valide entre la date de facture et aujourd’hui.");
      if (status === "cancelled" && document.kind === "quote" && (await client.query("SELECT id FROM ops_billing_documents WHERE source_quote=$1 AND status<>'cancelled' LIMIT 1", [id])).rowCount) throw new BillingError("Annule d’abord les factures et brouillons liés à ce devis.");
      if (status === "cancelled" && document.role === "deposit" && (await client.query("SELECT id FROM ops_billing_documents WHERE source_quote=$1 AND role='balance' AND status<>'cancelled' LIMIT 1", [document.sourceQuote])).rowCount) throw new BillingError("Annule d’abord la facture de solde qui déduit cet acompte.");
      await client.query("UPDATE ops_billing_documents SET status=$2,paid_date=$3,revision=revision+1,updated_at=now() WHERE id=$1", [id, status, status === "paid" ? paidDate : null]);
      await this.event(client, id, status, actor, paidDate || "");
    });
  }
  async derive(quoteId: string, id: string, role: DocumentRole, amountCents: number | null, actor: string) {
    return this.transaction(async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [id]);
      if ((await client.query("SELECT id FROM ops_billing_imported_invoices WHERE id=$1", [id])).rowCount) throw new BillingError("Cet identifiant appartient à une facture importée.");
      const quote = await this.lock(client, quoteId);
      if (quote.kind !== "quote" || quote.status !== "accepted") throw new BillingError("Enregistre l’acceptation du devis avant de créer une facture.");
      const existing = (await client.query("SELECT id,source_quote,role FROM ops_billing_documents WHERE id=$1", [id])).rows[0];
      if (existing) {
        if (existing.source_quote !== quoteId || existing.role !== role) throw new BillingError("Cette préparation correspond à un autre document.");
        return id;
      }
      const invoices = (await client.query<BillingDocument>(`SELECT ${columns} FROM ops_billing_documents WHERE source_quote=$1 AND status<>'cancelled'`, [quoteId])).rows;
      if (invoices.some(doc => doc.role !== "deposit")) throw new BillingError("Une facture complète ou de solde existe déjà pour ce devis.");
      if (invoices.some(doc => doc.status === "draft")) throw new BillingError("Finalise ou annule l’acompte en brouillon avant de continuer.");
      const deposits = invoices.reduce((sum, doc) => sum + doc.totalCents, 0);
      const remaining = quote.totalCents - deposits;
      const issuer = (await client.query("SELECT data FROM ops_billing_settings WHERE id=true")).rows[0]?.data || defaultSettings;
      const today = swissToday();
      const body: DocumentBody = { ...quote.body, requestedNumber: "", date: today, dueDate: addDays(today, 30), deductions: [] };
      if (role === "standard" && invoices.length) throw new BillingError("Utilise la facture de solde pour déduire les acomptes.");
      if (role === "deposit") {
        if (!amountCents || !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents >= remaining) throw new BillingError("L’acompte doit être positif et inférieur au solde restant.");
        body.items = [{ description: `Acompte sur le devis ${quote.number}${body.project ? ` · ${body.project}` : ""}`, quantity: 1, unit: "forfait", unitPriceCents: amountCents }];
        body.discountCents = 0;
      }
      if (role === "balance") {
        if (!invoices.length) throw new BillingError("Crée une facture complète si aucun acompte n’a été facturé.");
        body.deductions = invoices.map(doc => ({ number: doc.number!, amountCents: doc.totalCents }));
      }
      const total = totals(body).total;
      if (total <= 0) throw new BillingError("Ce devis est déjà entièrement facturé.");
      await client.query("INSERT INTO ops_billing_documents(id,kind,role,body,issuer,total_cents,source_quote,source_number) VALUES($1,'invoice',$2,$3,$4,$5,$6,$7)", [id, role, JSON.stringify(body), JSON.stringify(issuer), total, quoteId, quote.number]);
      await this.event(client, id, "created_from_quote", actor, quote.number!);
      return id;
    });
  }
  async duplicate(sourceId: string, id: string, actor: string) {
    const source = await this.get(sourceId);
    if (source.origin === "imported") throw new BillingError("Crée une nouvelle facture pour conserver l’original importé.");
    if (source.sourceQuote || source.role !== "standard") throw new BillingError("Crée les acomptes et soldes depuis leur devis pour conserver les déductions.");
    const today = swissToday();
    return this.save(id, source.kind, { ...source.body, requestedNumber: "", date: today, dueDate: addDays(today, 30), deductions: [] }, null, actor);
  }
  async importInvoice(input: unknown, bytes: Uint8Array, filename: string, actor: string) {
    const parsed = importedInvoiceSchema.safeParse(input);
    if (!parsed.success) throw new BillingError("Vérifie les informations de la facture : " + parsed.error.issues[0].message);
    const meta = parsed.data;
    const { firstInvoicePage } = await import("./import-pdf");
    const pdf = await firstInvoicePage(bytes);
    const digest = createHash("sha256").update(bytes).digest("hex");
    return this.transaction(async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [meta.id]);
      const numbered = /^([FD])-(\d{4})-(\d{3,})$/.exec(meta.number);
      if (numbered) {
        const counter = Number(numbered[3]);
        if (!Number.isSafeInteger(counter) || counter < 1 || counter > 10000000) throw new BillingError("Le numéro de facture est trop élevé pour la série automatique.");
        await client.query("INSERT INTO ops_billing_counters(kind,year,value) VALUES($1,$2,$3) ON CONFLICT(kind,year) DO UPDATE SET value=GREATEST(ops_billing_counters.value,excluded.value)", [numbered[1] === "F" ? "invoice" : "quote",Number(numbered[2]),counter]);
      }
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`billing-number:${meta.number}`]);
      const existing = (await client.query("SELECT id,number,source_digest,total_cents,body FROM ops_billing_imported_invoices WHERE id=$1 OR number=$2 OR source_digest=$3", [meta.id,meta.number,digest])).rows[0];
      if (existing) {
        if (existing.number === meta.number && existing.source_digest === digest && existing.total_cents === meta.totalCents && existing.body.client.name === meta.clientName && existing.body.date === meta.date) return existing.id as string;
        throw new BillingError("Une facture portant ce numéro ou utilisant ce fichier existe déjà. Consulte-la dans la liste.");
      }
      if ((await client.query("SELECT id FROM ops_billing_documents WHERE id=$1 OR number=$2", [meta.id,meta.number])).rowCount) throw new BillingError("Ce numéro est déjà utilisé par un document de Gestion.");
      const clientId = (await client.query("SELECT id FROM ops_billing_clients WHERE lower(data->>'name')=lower($1) LIMIT 1", [meta.clientName])).rows[0]?.id || randomUUID();
      const customer = { id: clientId, name: meta.clientName, address: meta.clientAddress, email: "" };
      await client.query("INSERT INTO ops_billing_clients(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING", [clientId,JSON.stringify(customer)]);
      const issuer = (await client.query("SELECT data FROM ops_billing_settings WHERE id=true")).rows[0]?.data || defaultSettings;
      const body: DocumentBody = { client: customer, project: meta.project, subject: meta.subject, date: meta.date, dueDate: meta.dueDate, servicePeriod: "", items: [{ description: "Montant de la facture originale", quantity: 1, unit: "forfait", unitPriceCents: meta.totalCents }], discountCents: 0, deductions: [], notes: "", terms: "" };
      await client.query("INSERT INTO ops_billing_imported_invoices(id,number,status,body,issuer,total_cents,paid_date,pdf,source_digest,source_filename) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [meta.id,meta.number,meta.payment === "paid" ? "paid" : meta.payment === "unpaid" ? "issued" : "unknown",JSON.stringify(body),JSON.stringify(issuer),meta.totalCents,meta.paidDate,pdf,digest,filename.replace(/[\r\n/\\]/g," ").slice(0,200)]);
      await client.query("INSERT INTO ops_billing_import_events(invoice_id,kind,actor,detail) VALUES($1,'imported',$2,'Page 1 uniquement ; numéro et document d’origine conservés')", [meta.id,actor]);
      return meta.id;
    });
  }
  async pdf(id: string, version?: number) {
    if (version !== undefined && (!Number.isSafeInteger(version) || version < 1)) throw new BillingError("Version introuvable.");
    if (version !== undefined) {
      const archived = (await this.pool.query<{pdf:Buffer;number:string}>("SELECT pdf,number FROM ops_billing_document_versions WHERE document_id=$1 AND version=$2", [id, version])).rows[0];
      if (archived) return { bytes: archived.pdf, filename: pdfFilename(archived.number).replace(/\.pdf$/, `-v${version}.pdf`) };
    }
    const row = (await this.pool.query<BillingDocument & { pdf: Buffer | null }>(`SELECT ${columns},pdf FROM ops_billing_documents WHERE id=$1`, [id])).rows[0]
      || (await this.pool.query<BillingDocument & { pdf: Buffer }>(`SELECT ${importColumns},pdf FROM ops_billing_imported_invoices WHERE id=$1`, [id])).rows[0];
    if (!row) throw new BillingError("Document introuvable.");
    if (version !== undefined && (row.pdfVersion !== version || !row.number)) throw new BillingError("Version introuvable.");
    return { bytes: row.pdf || await this.render(row), filename: row.number ? pdfFilename(row.number) : `brouillon-${row.kind === "quote" ? "devis" : "facture"}.pdf` };
  }
}
