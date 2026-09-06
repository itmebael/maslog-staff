-- Run after the base schema and supabase-availability.sql (and release migration).
-- Existing bookings, transactions, and configured limits are preserved.
BEGIN;
CREATE TABLE IF NOT EXISTS public.visitor_capacity_settings (
 id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
 daily_limit integer NOT NULL DEFAULT 50 CHECK (daily_limit > 0),
 revision bigint NOT NULL DEFAULT 0
);
INSERT INTO public.visitor_capacity_settings(id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_visitor_capacity(p_date date)
RETURNS TABLE(daily_limit integer, online_count bigint, walk_in_count bigint, total_count bigint, remaining bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH counts AS (
 SELECT COALESCE((SELECT sum(adults::bigint + children + seniors) FROM bookings
 WHERE booking_date = p_date AND booking_status IN ('pending','confirmed','completed')),0) AS online,
 COALESCE((SELECT sum(i.qty) FROM walk_in_items i JOIN walk_in_transactions t ON t.id=i.transaction_id
 WHERE t.service_date=p_date AND t.status='completed' AND i.item_type='entrance'),0) AS walk_in
 ) SELECT s.daily_limit, c.online, c.walk_in, c.online+c.walk_in,
 greatest(0,s.daily_limit-c.online-c.walk_in) FROM visitor_capacity_settings s CROSS JOIN counts c WHERE s.id=1;
$$;

-- Serialize capacity-changing writes, including concurrent online and walk-in saves.
-- Updating this row also makes repeatable-read transactions retry on a stale snapshot.
CREATE OR REPLACE FUNCTION public.lock_visitor_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE visitor_capacity_settings SET revision=revision+1 WHERE id=1;
 RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.check_visitor_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE day_new date; day_old date; count_new bigint := 0; count_old bigint := 0; cap record;
BEGIN
 IF TG_TABLE_NAME='bookings' THEN
  day_new:=NEW.booking_date;
  IF NEW.adults<0 OR NEW.children<0 OR NEW.seniors<0 THEN RAISE EXCEPTION 'Visitor counts cannot be negative'; END IF;
  IF NEW.booking_status IN ('pending','confirmed','completed') THEN count_new:=NEW.adults::bigint+NEW.children+NEW.seniors; END IF;
  IF TG_OP='UPDATE' THEN
   day_old:=OLD.booking_date;
   IF OLD.booking_status IN ('pending','confirmed','completed') THEN count_old:=OLD.adults::bigint+OLD.children+OLD.seniors; END IF;
  END IF;
 ELSIF TG_TABLE_NAME='walk_in_items' THEN
  IF NEW.qty<0 THEN RAISE EXCEPTION 'Visitor quantities cannot be negative'; END IF;
  SELECT service_date INTO day_new FROM walk_in_transactions WHERE id=NEW.transaction_id AND status='completed';
  IF NEW.item_type='entrance' THEN count_new:=NEW.qty; END IF;
  IF TG_OP='UPDATE' THEN
   SELECT service_date INTO day_old FROM walk_in_transactions WHERE id=OLD.transaction_id AND status='completed';
   IF OLD.item_type='entrance' THEN count_old:=OLD.qty; END IF;
  END IF;
 ELSE
  day_new:=NEW.service_date;
  IF NEW.status='completed' THEN SELECT COALESCE(sum(qty),0) INTO count_new FROM walk_in_items WHERE transaction_id=NEW.id AND item_type='entrance'; END IF;
  IF TG_OP='UPDATE' THEN
   day_old:=OLD.service_date;
   IF OLD.status='completed' THEN SELECT COALESCE(sum(qty),0) INTO count_old FROM walk_in_items WHERE transaction_id=OLD.id AND item_type='entrance'; END IF;
  END IF;
 END IF;
 -- Reductions and unrelated edits remain possible even if the limit was lowered.
 IF day_new IS NOT NULL AND count_new > (CASE WHEN day_old=day_new THEN count_old ELSE 0 END) THEN
  SELECT * INTO cap FROM get_visitor_capacity(day_new);
  IF cap.total_count>cap.daily_limit THEN
   RAISE EXCEPTION 'This day (%) is full or cannot accommodate your group. Please choose another date or fewer visitors.', day_new USING ERRCODE='P0001';
  END IF;
 END IF;
 RETURN NEW;
END $$;

DO $$ DECLARE table_name text; BEGIN
 FOREACH table_name IN ARRAY ARRAY['bookings','walk_in_transactions','walk_in_items'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS visitor_capacity_lock ON public.%I',table_name);
  EXECUTE format('CREATE TRIGGER visitor_capacity_lock BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.lock_visitor_capacity()',table_name);
  EXECUTE format('DROP TRIGGER IF EXISTS visitor_capacity_check ON public.%I',table_name);
  EXECUTE format('CREATE TRIGGER visitor_capacity_check AFTER INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.check_visitor_capacity()',table_name);
 END LOOP;
END $$;

-- Follows the browser-access policy used by this project's existing settings.
ALTER TABLE public.visitor_capacity_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS maslog_capacity_read ON public.visitor_capacity_settings;
CREATE POLICY maslog_capacity_read ON public.visitor_capacity_settings FOR SELECT TO anon,authenticated USING (true);
DROP POLICY IF EXISTS maslog_capacity_update ON public.visitor_capacity_settings;
CREATE POLICY maslog_capacity_update ON public.visitor_capacity_settings FOR UPDATE TO anon,authenticated USING (true) WITH CHECK (true);
GRANT SELECT ON public.visitor_capacity_settings TO anon,authenticated;
GRANT UPDATE(daily_limit) ON public.visitor_capacity_settings TO anon,authenticated;
REVOKE ALL ON FUNCTION public.get_visitor_capacity(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_visitor_capacity(date) TO anon,authenticated;
COMMIT;

SELECT * FROM public.get_visitor_capacity((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date);
