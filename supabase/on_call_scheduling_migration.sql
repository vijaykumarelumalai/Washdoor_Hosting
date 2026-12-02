-- On-Call Pickup & Delivery scheduling columns
ALTER TABLE IF EXISTS public.customer_works
  ADD COLUMN IF NOT EXISTS scheduled_pickup_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS scheduled_delivery_at TIMESTAMPTZ NULL;

ALTER TABLE IF EXISTS public.washdoor_orders_master
  ADD COLUMN IF NOT EXISTS scheduled_pickup_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS scheduled_delivery_at TIMESTAMPTZ NULL;
