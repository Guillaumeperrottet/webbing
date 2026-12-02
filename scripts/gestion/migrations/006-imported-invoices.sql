-- Historical invoices retain their original PDF and numbering, separately from
-- new document issuance. A historical payment may have no known payment date.
CREATE TABLE IF NOT EXISTS ops_billing_imported_invoices (
 id uuid PRIMARY KEY,
 number text NOT NULL UNIQUE,
 status text NOT NULL CHECK (status IN ('unknown','issued','paid','cancelled')),
 body jsonb NOT NULL, issuer jsonb NOT NULL,
 total_cents integer NOT NULL CHECK (total_cents > 0),
 paid_date date, revision integer NOT NULL DEFAULT 1,
 pdf bytea NOT NULL, source_digest text NOT NULL UNIQUE, source_filename text NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (status='paid' OR paid_date IS NULL)
);
CREATE TABLE IF NOT EXISTS ops_billing_import_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 invoice_id uuid NOT NULL REFERENCES ops_billing_imported_invoices(id),
 kind text NOT NULL, actor text NOT NULL, detail text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION ops_billing_protect_import() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  RAISE EXCEPTION 'Imported invoices must be retained';
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.number IS DISTINCT FROM OLD.number
    OR NEW.body IS DISTINCT FROM OLD.body OR NEW.issuer IS DISTINCT FROM OLD.issuer
    OR NEW.total_cents IS DISTINCT FROM OLD.total_cents OR NEW.pdf IS DISTINCT FROM OLD.pdf
    OR NEW.source_digest IS DISTINCT FROM OLD.source_digest OR NEW.source_filename IS DISTINCT FROM OLD.source_filename
    OR NEW.imported_at IS DISTINCT FROM OLD.imported_at THEN
  RAISE EXCEPTION 'Imported invoice content is immutable';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ops_billing_protect_import ON ops_billing_imported_invoices;
CREATE TRIGGER ops_billing_protect_import BEFORE UPDATE OR DELETE ON ops_billing_imported_invoices
 FOR EACH ROW EXECUTE FUNCTION ops_billing_protect_import();
