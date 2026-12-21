ALTER TABLE merchant_notification_events
  DROP CONSTRAINT merchant_notification_events_kind_check,
  ADD CONSTRAINT merchant_notification_events_kind_check
    CHECK (kind IN ('order','reservation','business_verification','account_verification','ticket_purchase'));
