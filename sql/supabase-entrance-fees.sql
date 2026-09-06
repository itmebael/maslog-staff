-- Run the entire file in Supabase SQL Editor after the base schema.
-- All updated pages read entrance rates from public.admin_entrance_fees.
-- Existing admin prices and historical transactions are preserved.
BEGIN;
CREATE TABLE IF NOT EXISTS public.admin_entrance_fees (
  id SMALLSERIAL PRIMARY KEY,
  fee_key VARCHAR(30) NOT NULL UNIQUE,
  label VARCHAR(80) NOT NULL,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  description VARCHAR(255),
  updated_by BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Initial database prices only: existing rows are never overwritten.
INSERT INTO public.admin_entrance_fees(fee_key,label,amount) VALUES
 ('adult','Adult Entrance',150),
 ('child','Child Entrance',100),
 ('senior','Senior / PWD',75),
 ('infant','Infant (0–3)',0)
ON CONFLICT (fee_key) DO NOTHING;

DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.admin_entrance_fees'::regclass AND conname='entrance_amount_nonnegative') THEN
  ALTER TABLE public.admin_entrance_fees ADD CONSTRAINT entrance_amount_nonnegative CHECK (amount >= 0);
 END IF;
END $$;

-- Keep the old settings columns consistent for compatibility.
CREATE OR REPLACE FUNCTION public.sync_shared_entrance_fees() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 UPDATE booking_settings SET
  entrance_adult=(SELECT amount FROM admin_entrance_fees WHERE fee_key='adult'),
  entrance_child=(SELECT amount FROM admin_entrance_fees WHERE fee_key='child'),
  entrance_senior=(SELECT amount FROM admin_entrance_fees WHERE fee_key='senior');
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS shared_entrance_fees_sync ON public.admin_entrance_fees;
CREATE TRIGGER shared_entrance_fees_sync AFTER INSERT OR UPDATE ON public.admin_entrance_fees
FOR EACH STATEMENT EXECUTE FUNCTION public.sync_shared_entrance_fees();
UPDATE public.admin_entrance_fees SET amount=amount WHERE fee_key IN ('adult','child','senior','infant');

-- Uses the same browser-access policy as this project's supabase-rls.sql.
ALTER TABLE public.admin_entrance_fees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS maslog_anon_all ON public.admin_entrance_fees;
CREATE POLICY maslog_anon_all ON public.admin_entrance_fees FOR ALL TO anon,authenticated USING (true) WITH CHECK (true);
GRANT SELECT,INSERT,UPDATE ON public.admin_entrance_fees TO anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.admin_entrance_fees_id_seq TO anon,authenticated;
COMMIT;

SELECT fee_key,label,amount FROM public.admin_entrance_fees ORDER BY id;
