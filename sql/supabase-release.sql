-- Self-contained availability and release installation.
-- Run the ENTIRE file in Supabase SQL Editor after the base schema.
-- Includes the prerequisites formerly required from supabase-availability.sql.
-- Historical sales are preserved. Current/future reservation conflicts still require review.
-- Keep the installation body in sync with supabase-availability.sql.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS partnership_id BIGINT REFERENCES partnership_fees(id);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS partner_start_hour INTEGER CHECK (partner_start_hour BETWEEN 0 AND 23);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='walk_in_transactions' AND column_name='service_date') THEN
  ALTER TABLE walk_in_transactions ADD COLUMN service_date DATE NOT NULL DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date);
  UPDATE walk_in_transactions SET service_date=(created_at AT TIME ZONE 'Asia/Manila')::date;
 END IF;
END $$;
ALTER TABLE walk_in_items ADD COLUMN IF NOT EXISTS property_id BIGINT REFERENCES staff_properties(id);
ALTER TABLE walk_in_items ADD COLUMN IF NOT EXISTS partnership_id BIGINT REFERENCES partnership_fees(id);
ALTER TABLE walk_in_items ADD COLUMN IF NOT EXISTS start_hour INTEGER;
ALTER TABLE walk_in_items ADD COLUMN IF NOT EXISTS duration_hours INTEGER;

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS property_released BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS partnership_released BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE walk_in_items ADD COLUMN IF NOT EXISTS rental_released BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS resource_reservations (
 id BIGSERIAL PRIMARY KEY,
 resource_key TEXT NOT NULL,
 service_date DATE NOT NULL,
 hours INT4RANGE NOT NULL CHECK (NOT isempty(hours) AND lower(hours) >= 0 AND upper(hours) <= 24),
 booking_id BIGINT REFERENCES bookings(id) ON DELETE CASCADE,
 walk_in_item_id BIGINT REFERENCES walk_in_items(id) ON DELETE CASCADE,
 EXCLUDE USING gist (resource_key WITH =, service_date WITH =, hours WITH &&)
);
ALTER TABLE resource_reservations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS availability_read ON resource_reservations;
CREATE POLICY availability_read ON resource_reservations FOR SELECT TO anon, authenticated USING (true);
GRANT SELECT ON resource_reservations TO anon, authenticated;

CREATE OR REPLACE FUNCTION sync_booking_availability() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 DELETE FROM resource_reservations WHERE booking_id = NEW.id;
 IF NEW.booking_status IN ('pending','confirmed','completed') THEN
  IF NEW.property_id IS NOT NULL AND NOT NEW.property_released THEN
   INSERT INTO resource_reservations(resource_key,service_date,hours,booking_id)
   VALUES ('property:' || NEW.property_id, NEW.booking_date, int4range(0,24,'[)'), NEW.id);
  END IF;
  -- Legacy rows without a partnership ID conservatively hold all partnerships.
  IF NEW.include_partner AND NOT NEW.partnership_released AND NEW.partnership_id IS NULL THEN
   INSERT INTO resource_reservations(resource_key,service_date,hours,booking_id)
   SELECT 'partnership:' || id, NEW.booking_date, int4range(0,24,'[)'), NEW.id FROM partnership_fees;
  END IF;
  IF NEW.include_partner AND NOT NEW.partnership_released AND NEW.partnership_id IS NOT NULL THEN
   IF NEW.partner_rate_type = 'hour' AND (NEW.partner_start_hour IS NULL OR NEW.partner_hours IS NULL OR NEW.partner_hours < 1 OR NEW.partner_start_hour + NEW.partner_hours > 24) THEN
    RAISE EXCEPTION 'Select valid partnership start time and duration';
   END IF;
   INSERT INTO resource_reservations(resource_key,service_date,hours,booking_id)
   VALUES ('partnership:' || NEW.partnership_id, NEW.booking_date,
     CASE WHEN NEW.partner_rate_type = 'day' THEN int4range(0,24,'[)') ELSE int4range(NEW.partner_start_hour,NEW.partner_start_hour+NEW.partner_hours,'[)') END, NEW.id);
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS booking_availability ON bookings;
CREATE TRIGGER booking_availability AFTER INSERT OR UPDATE OF property_id,booking_date,booking_status,include_partner,partnership_id,partner_rate_type,partner_start_hour,partner_hours,property_released,partnership_released ON bookings FOR EACH ROW EXECUTE FUNCTION sync_booking_availability();

CREATE OR REPLACE FUNCTION sync_walk_in_item_availability() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE trx walk_in_transactions;
BEGIN
 DELETE FROM resource_reservations WHERE walk_in_item_id = NEW.id;
 SELECT * INTO trx FROM walk_in_transactions WHERE id = NEW.transaction_id;
 IF trx.status = 'completed' AND NOT NEW.rental_released THEN
  IF NEW.property_id IS NOT NULL THEN
   INSERT INTO resource_reservations(resource_key,service_date,hours,walk_in_item_id)
   VALUES ('property:' || NEW.property_id,trx.service_date,int4range(0,24,'[)'),NEW.id);
  END IF;
  IF NEW.partnership_id IS NOT NULL THEN
   IF NEW.start_hour IS NULL OR NEW.duration_hours IS NULL OR NEW.duration_hours < 1 OR NEW.start_hour < 0 OR NEW.start_hour + NEW.duration_hours > 24 THEN
    RAISE EXCEPTION 'Select valid partnership start time and duration';
   END IF;
   INSERT INTO resource_reservations(resource_key,service_date,hours,walk_in_item_id)
   VALUES ('partnership:' || NEW.partnership_id,trx.service_date,int4range(NEW.start_hour,NEW.start_hour+NEW.duration_hours,'[)'),NEW.id);
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS walk_in_item_availability ON walk_in_items;
CREATE TRIGGER walk_in_item_availability AFTER INSERT OR UPDATE ON walk_in_items FOR EACH ROW EXECUTE FUNCTION sync_walk_in_item_availability();
CREATE OR REPLACE FUNCTION sync_walk_in_availability() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE walk_in_items SET transaction_id = transaction_id WHERE transaction_id = NEW.id;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS walk_in_availability ON walk_in_transactions;
CREATE TRIGGER walk_in_availability AFTER UPDATE OF status,service_date ON walk_in_transactions FOR EACH ROW EXECUTE FUNCTION sync_walk_in_availability();

-- Recover active rental IDs only where the historical name has exactly one match.
-- Older online bookings saved a name without the staff property ID.
UPDATE bookings b SET property_id = p.id
FROM staff_properties p
WHERE b.property_id IS NULL AND b.property_name = p.name
 AND b.booking_status IN ('pending','confirmed','completed')
 AND NOT b.property_released
 AND b.booking_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date
 AND (SELECT count(*) FROM staff_properties x WHERE x.name = b.property_name) = 1;
-- Past walk-ins may legitimately reuse a property on the same day after release.
-- They have no stored release time, so do not create reservations for those old sales.

UPDATE walk_in_items i SET property_id = p.id
FROM staff_properties p WHERE i.property_id IS NULL AND i.item_type = 'cottage'
 AND EXISTS (SELECT 1 FROM walk_in_transactions t WHERE t.id=i.transaction_id
   AND t.status='completed' AND t.service_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date)
 AND i.item_name = p.name || ' Rental'
 AND (SELECT count(*) FROM staff_properties x WHERE x.name=p.name)=1;
-- Old hourly sales lack a start time: hold the whole day until staff corrects them.
UPDATE walk_in_items i SET partnership_id=p.id,start_hour=0,duration_hours=24
FROM partnership_fees p WHERE i.partnership_id IS NULL
 AND EXISTS (SELECT 1 FROM walk_in_transactions t WHERE t.id=i.transaction_id
   AND t.status='completed' AND t.service_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date)
 AND i.item_name IN (p.name || ' - Hourly',p.name || ' - Daily')
 AND (SELECT count(*) FROM partnership_fees x WHERE x.name=p.name)=1;
UPDATE bookings SET property_id = property_id WHERE booking_status IN ('pending','confirmed','completed') AND booking_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date;
-- Rebuild existing walk-in reservations too, including rows that already had IDs.
UPDATE walk_in_items i SET transaction_id = i.transaction_id
FROM walk_in_transactions t
WHERE t.id = i.transaction_id AND t.status = 'completed'
 AND t.service_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date;
-- Save the transaction, items and receipt together; any overlap rolls everything back.
CREATE OR REPLACE FUNCTION create_reserved_walk_in(payload JSONB) RETURNS JSONB
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE trx walk_in_transactions; item JSONB;
BEGIN
 INSERT INTO walk_in_transactions(trx_code,cashier_user_id,guest_name,payment_method,subtotal,tax_amount,discount_amount,total_amount,status,service_date)
 VALUES(payload->>'code',(payload->>'cashierId')::bigint,payload->>'guestName',(payload->>'paymentMethod')::payment_method,
 (payload->>'subtotal')::numeric,(payload->>'tax')::numeric,(payload->>'discount')::numeric,(payload->>'total')::numeric,'completed',(payload->>'serviceDate')::date)
 RETURNING * INTO trx;
 FOR item IN SELECT * FROM jsonb_array_elements(payload->'items') LOOP
  INSERT INTO walk_in_items(transaction_id,item_type,item_name,qty,unit_price,line_total,property_id,partnership_id,start_hour,duration_hours)
  VALUES(trx.id,CASE WHEN item->>'type'='fee' THEN 'entrance'::walk_in_item_type WHEN item->>'type' IN ('property','cottage') THEN 'cottage'::walk_in_item_type ELSE 'other'::walk_in_item_type END,
  item->>'name',(item->>'qty')::integer,(item->>'price')::numeric,(item->>'qty')::integer*(item->>'price')::numeric,
  (item->>'propertyId')::bigint,(item->>'partnershipId')::bigint,(item->>'startHour')::integer,(item->>'durationHours')::integer);
 END LOOP;
 INSERT INTO receipts(receipt_no,source_type,walk_in_id,guest_name,amount_paid,payment_method,qr_payload)
 VALUES(trx.trx_code,'walk_in',trx.id,trx.guest_name,trx.total_amount,trx.payment_method,payload->>'qrPayload');
 RETURN jsonb_build_object('id',trx.id,'trx_code',trx.trx_code);
END $$;
GRANT EXECUTE ON FUNCTION create_reserved_walk_in(JSONB) TO anon, authenticated;
COMMIT;
-- These names could not be matched safely and need the correct property ID.
SELECT id,booking_code,booking_date,property_name FROM bookings
WHERE property_id IS NULL AND NULLIF(btrim(property_name),'') IS NOT NULL
 AND NOT property_released AND booking_status IN ('pending','confirmed','completed')
 AND booking_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date;
-- Review these legacy rows: partnership identity/time was not stored by the old app.
SELECT id,booking_code,booking_date,partner_rate_type,partner_hours FROM bookings
WHERE include_partner AND partnership_id IS NULL AND booking_status IN ('pending','confirmed','completed')
 AND booking_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date;
SELECT i.id,i.item_name,t.service_date FROM walk_in_items i JOIN walk_in_transactions t ON t.id=i.transaction_id
WHERE t.status='completed' AND t.service_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date
 AND ((i.item_type='cottage' AND i.property_id IS NULL) OR (i.item_type='other' AND i.partnership_id IS NULL));
