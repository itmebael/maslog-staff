-- Audit support for voiding mistaken walk-in sales from Sale History.
ALTER TABLE walk_in_transactions
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by BIGINT REFERENCES users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION void_walk_in_transaction(
  p_transaction_id BIGINT,
  p_reason TEXT,
  p_actor_user_id BIGINT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE updated_id BIGINT;
BEGIN
  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'A void reason is required';
  END IF;

  UPDATE walk_in_transactions
     SET status = 'void',
         void_reason = trim(p_reason),
         voided_at = CURRENT_TIMESTAMP,
         voided_by = p_actor_user_id
   WHERE id = p_transaction_id AND status = 'completed'
   RETURNING id INTO updated_id;

  IF updated_id IS NULL THEN
    RAISE EXCEPTION 'Transaction not found or is no longer eligible to void';
  END IF;

  RETURN jsonb_build_object('id', updated_id, 'status', 'void');
END;
$$;

GRANT EXECUTE ON FUNCTION void_walk_in_transaction(BIGINT, TEXT, BIGINT) TO anon, authenticated;
