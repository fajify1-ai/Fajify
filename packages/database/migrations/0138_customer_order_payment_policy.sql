-- Only new positive-total customer checkout orders require online payment
-- before an intent exists. Preserve historical unlinked orders and counter
-- sales; any linked intent is still subject to verification.
ALTER TABLE business_orders ADD COLUMN online_payment_required boolean NOT NULL DEFAULT false
 CHECK(NOT online_payment_required OR total_minor>0);

CREATE FUNCTION set_customer_order_payment_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.total_minor>0 AND current_setting('faji.customer_actor',true) IS NOT DISTINCT FROM NEW.customer_subject
 THEN NEW.online_payment_required:=true; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER customer_order_payment_policy BEFORE INSERT ON business_orders
 FOR EACH ROW EXECUTE FUNCTION set_customer_order_payment_policy();

CREATE OR REPLACE FUNCTION m5_protect_order_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.online_payment_required IS DISTINCT FROM OLD.online_payment_required
 THEN RAISE EXCEPTION 'M5: An order payment policy is immutable'; END IF;
 IF ROW(NEW.customer_subject,NEW.business_id,NEW.branch_id,NEW.total_minor,NEW.currency)
  IS DISTINCT FROM ROW(OLD.customer_subject,OLD.business_id,OLD.branch_id,OLD.total_minor,OLD.currency)
 THEN
  IF EXISTS(SELECT 1 FROM payment_order_links WHERE order_id=OLD.id)
  THEN RAISE EXCEPTION 'An order with a payment intent has an immutable purchase snapshot'; END IF;
 END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION m5_paid_order_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment uuid;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status='cancelled' THEN RETURN NEW; END IF;
 SELECT intent_id INTO payment FROM payment_order_current WHERE order_id=NEW.id;
 IF payment IS NULL THEN SELECT intent_id INTO payment FROM payment_order_links WHERE order_id=NEW.id; END IF;
 IF (NEW.online_payment_required OR payment IS NOT NULL) AND NOT EXISTS(
  SELECT 1 FROM payment_intents p JOIN payment_terms t ON t.intent_id=p.id
  WHERE p.id=payment AND p.status='succeeded' AND t.resolution='confirmed')
 THEN RAISE EXCEPTION 'M5: Verified payment is required for this order'; END IF;
 RETURN NEW;
END;
$$;
