ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS payment_method TEXT
  CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'Bank'));

ALTER TABLE income_records
  ADD COLUMN IF NOT EXISTS payment_method TEXT
  CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'Bank'));

ALTER TABLE lending_transactions
  ADD COLUMN IF NOT EXISTS payment_method TEXT
  CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'Bank'));

ALTER TABLE lending_repayments
  ADD COLUMN IF NOT EXISTS payment_method TEXT
  CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'Bank'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'expenses_payment_method_required'
       AND conrelid = 'public.expenses'::regclass
  ) THEN
    ALTER TABLE expenses
      ADD CONSTRAINT expenses_payment_method_required
      CHECK (payment_method IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'income_records_payment_method_required'
       AND conrelid = 'public.income_records'::regclass
  ) THEN
    ALTER TABLE income_records
      ADD CONSTRAINT income_records_payment_method_required
      CHECK (payment_method IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'lending_transactions_payment_method_required'
       AND conrelid = 'public.lending_transactions'::regclass
  ) THEN
    ALTER TABLE lending_transactions
      ADD CONSTRAINT lending_transactions_payment_method_required
      CHECK (payment_method IS NOT NULL) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'lending_repayments_payment_method_required'
       AND conrelid = 'public.lending_repayments'::regclass
  ) THEN
    ALTER TABLE lending_repayments
      ADD CONSTRAINT lending_repayments_payment_method_required
      CHECK (payment_method IS NOT NULL) NOT VALID;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS account_starting_balances (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cash_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  bank_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE account_starting_balances ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON account_starting_balances TO authenticated;

DROP POLICY IF EXISTS "Users can manage own starting balances"
  ON account_starting_balances;
CREATE POLICY "Users can manage own starting balances"
  ON account_starting_balances FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT UPDATE (payment_method)
  ON expenses, income_records, lending_transactions, lending_repayments
  TO authenticated;
