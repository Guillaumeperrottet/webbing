-- Separate, durable business records. Not subject to ops_audit's 90-day purge.
CREATE TABLE IF NOT EXISTS ops_billing_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_billing_clients (
 id uuid PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ops_billing_counters (
 kind text NOT NULL CHECK (kind IN ('quote','invoice')), year integer NOT NULL,
 value integer NOT NULL CHECK (value > 0), PRIMARY KEY(kind,year)
);
CREATE TABLE IF NOT EXISTS ops_billing_documents (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('quote','invoice')),
 status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','accepted','refused','paid','cancelled')),
 role text NOT NULL DEFAULT 'standard' CHECK (role IN ('standard','deposit','balance')),
 number text UNIQUE, revision integer NOT NULL DEFAULT 1, body jsonb NOT NULL, issuer jsonb NOT NULL,
 total_cents integer NOT NULL CHECK (total_cents >= 0),
 source_quote uuid REFERENCES ops_billing_documents(id), source_number text,
 issued_at timestamptz, paid_date date, pdf bytea,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (kind='invoice' OR (role='standard' AND source_quote IS NULL)),
 CHECK ((number IS NULL AND issued_at IS NULL AND pdf IS NULL AND status IN ('draft','cancelled'))
     OR (number IS NOT NULL AND issued_at IS NOT NULL AND pdf IS NOT NULL AND status <> 'draft')),
 CHECK ((status='paid') = (paid_date IS NOT NULL)),
 CHECK (kind='invoice' OR status NOT IN ('paid')),
 CHECK (kind='quote' OR status NOT IN ('accepted','refused'))
);
CREATE UNIQUE INDEX IF NOT EXISTS ops_billing_one_final_invoice ON ops_billing_documents(source_quote)
 WHERE source_quote IS NOT NULL AND role IN ('standard','balance') AND status <> 'cancelled';
CREATE INDEX IF NOT EXISTS ops_billing_documents_date ON ops_billing_documents(created_at DESC);
CREATE TABLE IF NOT EXISTS ops_billing_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, document_id uuid REFERENCES ops_billing_documents(id),
 kind text NOT NULL, actor text NOT NULL, detail text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION ops_billing_protect_issued() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  RAISE EXCEPTION 'Business documents must be retained';
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.role IS DISTINCT FROM OLD.role OR NEW.source_quote IS DISTINCT FROM OLD.source_quote
    OR NEW.source_number IS DISTINCT FROM OLD.source_number OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Document identity is immutable';
 END IF;
 IF OLD.status <> 'draft' AND (NEW.body IS DISTINCT FROM OLD.body OR NEW.issuer IS DISTINCT FROM OLD.issuer
    OR NEW.number IS DISTINCT FROM OLD.number OR NEW.pdf IS DISTINCT FROM OLD.pdf
    OR NEW.total_cents IS DISTINCT FROM OLD.total_cents OR NEW.issued_at IS DISTINCT FROM OLD.issued_at) THEN
  RAISE EXCEPTION 'Finalized document content is immutable';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ops_billing_protect_issued ON ops_billing_documents;
CREATE TRIGGER ops_billing_protect_issued BEFORE UPDATE OR DELETE ON ops_billing_documents
 FOR EACH ROW EXECUTE FUNCTION ops_billing_protect_issued();
