-- 0011_payments.sql - Online payments for Store orders, with the delivery charge and tax used at checkout.
-- Additive only: no existing row is changed. Follows 0010_site_settings.sql.

ALTER TABLE site_settings
  -- In the main currency, for orders that need an address. NULL = not decided, so checkout takes no payment.
  ADD COLUMN delivery_charge numeric(12, 2) CHECK (delivery_charge IS NULL OR delivery_charge >= 0),
  -- Percentage of the items subtotal. NULL = not decided, so checkout takes no payment.
  ADD COLUMN tax_percent numeric(5, 2) CHECK (tax_percent IS NULL OR tax_percent BETWEEN 0 AND 100);

-- One row per attempt sent to the payment provider. Card and mobile money details never reach URJ.
CREATE TABLE payments (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  provider           text NOT NULL DEFAULT 'paystack' CHECK (provider IN ('paystack')),
  reference          text NOT NULL UNIQUE CHECK (length(reference) BETWEEN 5 AND 100),
  amount             numeric(19, 2) NOT NULL CHECK (amount > 0),
  currency           char(3) NOT NULL REFERENCES currencies (code),
  -- REVIEW = the provider took a payment that does not match this row; a person has to look at it.
  status             text NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'ABANDONED', 'REVIEW', 'REFUNDED')),
  provider_status    text CHECK (provider_status IS NULL OR length(provider_status) <= 60),
  provider_id        text CHECK (provider_id IS NULL OR length(provider_id) <= 60),
  channel            text CHECK (channel IS NULL OR length(channel) <= 60),
  is_test            boolean NOT NULL,
  authorization_url  text NOT NULL,
  paid_at            timestamptz,
  checked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'SUCCESS' OR paid_at IS NOT NULL)
);
CREATE INDEX payments_order_idx ON payments (order_id, created_at DESC);
CREATE UNIQUE INDEX payments_one_pending_uidx ON payments (order_id) WHERE status = 'PENDING';
CREATE INDEX orders_awaiting_payment_idx ON orders (created_at) WHERE payment_status = 'AWAITING_PAYMENT';
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
