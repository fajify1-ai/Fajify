ALTER TABLE payment_terms
  DROP CONSTRAINT payment_terms_cancellation_kind_check,
  ADD CONSTRAINT payment_terms_cancellation_kind_check
    CHECK (cancellation_kind IN ('advance', 'missed', 'business')),
  ADD CONSTRAINT payment_terms_business_cancellation_no_penalty
    CHECK (cancellation_kind <> 'business' OR (penalty_platform = 0 AND penalty_business = 0));

ALTER TABLE business_orders
  ADD COLUMN cancellation_reason text
    CHECK (cancellation_reason IS NULL OR
      (status = 'cancelled' AND cancellation_reason IN ('item_unavailable', 'unable_to_fulfil', 'other')));
