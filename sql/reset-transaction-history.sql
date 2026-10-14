-- One-time destructive reset requested for ALL portals using this database.
-- Run manually in the Supabase SQL Editor with the database owner account.
-- Removes bookings (including pending/future), walk-ins, receipts, QR history,
-- rental reservations and sales summaries. Accounts, inventory and fees remain.
-- Do not include this script in page startup or recurring migrations.
BEGIN;
SET LOCAL lock_timeout = '10s';

-- Include optional availability storage without requiring that migration.
DO $$
DECLARE targets text := 'public.qr_verifications, public.receipts,
  public.booking_guest_details, public.booking_line_items, public.walk_in_items,
  public.bookings, public.walk_in_transactions, public.daily_sales_summary';
BEGIN
  IF to_regclass('public.resource_reservations') IS NOT NULL THEN
    targets := targets || ', public.resource_reservations';
  END IF;
  EXECUTE 'TRUNCATE TABLE ' || targets || ' RESTART IDENTITY';
END $$;

-- Verify all displayed transaction sources now contain zero records.
SELECT 'bookings' AS source, count(*) AS records FROM public.bookings
UNION ALL SELECT 'walk_ins', count(*) FROM public.walk_in_transactions
UNION ALL SELECT 'receipts', count(*) FROM public.receipts
UNION ALL SELECT 'qr_verifications', count(*) FROM public.qr_verifications
UNION ALL SELECT 'daily_sales_summary', count(*) FROM public.daily_sales_summary;
COMMIT;
