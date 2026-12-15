-- No plaintext pickup credentials are retained. Customer request records identify
-- customer-originated orders, including orders placed before this release.
ALTER TABLE business_orders
  ADD COLUMN pickup_digest bytea,
  ADD COLUMN pickup_expires_at timestamptz,
  ADD COLUMN pickup_verified_at timestamptz,
  ADD COLUMN pickup_verified_by varchar(255);
CREATE INDEX customer_order_origin ON customer_request_keys(resource_id)
  WHERE operation='order';
CREATE INDEX business_order_lines_by_order ON business_order_items(order_id,catalogue_id);
