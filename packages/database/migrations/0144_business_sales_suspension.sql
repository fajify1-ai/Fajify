-- Sales suspension is independent of verification, retirement, branch restrictions,
-- publication and staff identities. Existing merchant commitments stay accessible.
ALTER TABLE business_onboarding ADD COLUMN admin_suspended boolean NOT NULL DEFAULT false,
 ADD COLUMN admin_suspension_revision bigint NOT NULL DEFAULT 0 CHECK(admin_suspension_revision>=0);

-- Serialize new commitments with the administrator's tenant row lock. At READ
-- COMMITTED, a locking SELECT sees the state after a concurrent pause commits.
CREATE FUNCTION faji_guard_business_sales_pause() RETURNS trigger LANGUAGE plpgsql
SET search_path=public,pg_temp AS $$
DECLARE paused boolean;
BEGIN
 SELECT admin_suspended INTO paused FROM business_onboarding WHERE id=NEW.business_id FOR SHARE;
 IF paused THEN
  RAISE EXCEPTION 'BUSINESS_SALES_PAUSED' USING ERRCODE='P0001';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER prevent_paused_booking BEFORE INSERT ON business_reservations
 FOR EACH ROW EXECUTE FUNCTION faji_guard_business_sales_pause();
CREATE TRIGGER prevent_paused_order BEFORE INSERT ON business_orders
 FOR EACH ROW EXECUTE FUNCTION faji_guard_business_sales_pause();
CREATE TRIGGER prevent_paused_hold BEFORE INSERT ON paid_holds
 FOR EACH ROW EXECUTE FUNCTION faji_guard_business_sales_pause();

-- Preserve the existing view columns and grants. Merchant access and confirmed
-- commitment fulfillment use the underlying records, not this sales catalogue.
CREATE OR REPLACE VIEW customer_catalogue WITH (security_invoker=true) AS
 SELECT i.* FROM business_catalogue i
 WHERE EXISTS (SELECT 1 FROM business_branches b
   JOIN business_onboarding tenant ON tenant.id=b.business_id
   WHERE b.id=i.branch_id AND b.business_id=i.business_id
     AND NOT tenant.admin_suspended AND NOT (i.kind=ANY(b.paused_services)));

-- A retained migrated database must still refuse NEW simulated purchase
-- receipts if the older app pair is temporarily restored. Legacy external
-- evidence is not blocked: the matching API records it and refunds late money.
CREATE FUNCTION faji_guard_paused_simulated_capture() RETURNS trigger LANGUAGE plpgsql
SET search_path=public,pg_temp AS $$
DECLARE merchant uuid;
DECLARE paused boolean;
BEGIN
 SELECT p.business_id INTO merchant FROM payment_intents p
 WHERE p.id=NEW.intent_id AND p.execution_mode='simulated'
  AND (EXISTS(SELECT 1 FROM paid_holds h WHERE h.intent_id=p.id)
       OR EXISTS(SELECT 1 FROM finance_order_links l WHERE l.intent_id=p.id));
 IF merchant IS NOT NULL THEN
  SELECT admin_suspended INTO paused FROM business_onboarding WHERE id=merchant FOR SHARE;
  IF paused THEN RAISE EXCEPTION 'BUSINESS_SALES_PAUSED' USING ERRCODE='P0001'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER prevent_paused_simulated_capture BEFORE INSERT ON payment_receipts
 FOR EACH ROW EXECUTE FUNCTION faji_guard_paused_simulated_capture();
