-- Finalized documents can be corrected only while retaining their previous PDF.
ALTER TABLE ops_billing_documents ADD COLUMN IF NOT EXISTS pdf_version integer NOT NULL DEFAULT 1 CHECK (pdf_version > 0);
CREATE TABLE IF NOT EXISTS ops_billing_document_versions (
 document_id uuid NOT NULL REFERENCES ops_billing_documents(id), version integer NOT NULL CHECK(version > 0),
 revision integer NOT NULL, number text NOT NULL, status text NOT NULL,
 body jsonb NOT NULL, issuer jsonb NOT NULL, total_cents integer NOT NULL, pdf bytea NOT NULL,
 issued_at timestamptz NOT NULL, paid_date date,
 actor text NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(document_id,version)
);
CREATE OR REPLACE FUNCTION ops_billing_protect_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Archived document versions are immutable and must be retained';
END $$;
DROP TRIGGER IF EXISTS ops_billing_protect_version ON ops_billing_document_versions;
CREATE TRIGGER ops_billing_protect_version BEFORE UPDATE OR DELETE ON ops_billing_document_versions
 FOR EACH ROW EXECUTE FUNCTION ops_billing_protect_version();
CREATE OR REPLACE FUNCTION ops_billing_protect_issued() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Business documents must be retained'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.role IS DISTINCT FROM OLD.role OR NEW.source_quote IS DISTINCT FROM OLD.source_quote
    OR NEW.source_number IS DISTINCT FROM OLD.source_number OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Document identity is immutable';
 END IF;
 IF OLD.status <> 'draft' AND (NEW.body IS DISTINCT FROM OLD.body OR NEW.issuer IS DISTINCT FROM OLD.issuer
    OR NEW.number IS DISTINCT FROM OLD.number OR NEW.pdf IS DISTINCT FROM OLD.pdf
    OR NEW.total_cents IS DISTINCT FROM OLD.total_cents OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
    OR NEW.pdf_version IS DISTINCT FROM OLD.pdf_version) THEN
  IF NEW.number IS DISTINCT FROM OLD.number OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
     OR NEW.pdf IS NULL OR NEW.pdf_version <> OLD.pdf_version+1 OR NEW.revision <> OLD.revision+1
     OR NOT EXISTS (SELECT 1 FROM ops_billing_document_versions v WHERE v.document_id=OLD.id AND v.version=OLD.pdf_version
       AND v.revision=OLD.revision AND v.number=OLD.number AND v.status=OLD.status AND v.body=OLD.body
       AND v.issuer=OLD.issuer AND v.total_cents=OLD.total_cents AND v.pdf=OLD.pdf AND v.issued_at=OLD.issued_at
       AND v.paid_date IS NOT DISTINCT FROM OLD.paid_date) THEN
   RAISE EXCEPTION 'Finalized document content is immutable without an archived version';
  END IF;
 END IF;
 RETURN NEW;
END $$;
