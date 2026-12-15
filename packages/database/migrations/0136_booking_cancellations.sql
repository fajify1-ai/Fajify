ALTER TABLE finance_policies
 ADD COLUMN cancellation_bps integer NOT NULL DEFAULT 1000 CHECK(cancellation_bps BETWEEN 0 AND 10000),
 ADD COLUMN missed_platform_bps integer NOT NULL DEFAULT 500 CHECK(missed_platform_bps BETWEEN 0 AND 10000),
 ADD COLUMN missed_business_bps integer NOT NULL DEFAULT 500 CHECK(missed_business_bps BETWEEN 0 AND 10000),
 ADD CHECK(missed_platform_bps+missed_business_bps<=10000);

-- Keep existing purchases on the policy version captured at checkout.
INSERT INTO finance_policies(business_id,version,commission_bps,gateway_fee_bearer,payout_fee_bearer,
 settlement_delay_hours,refund_window_hours,cancellation_cutoff_minutes,hold_minutes,approved_by)
SELECT business_id,version+1,1000,'platform','platform',0,0,0,10,'system:simulated-checkout'
FROM (SELECT DISTINCT ON(business_id) * FROM finance_policies ORDER BY business_id,version DESC) latest
WHERE approved_by='system:simulated-checkout' AND refund_window_hours=24;

ALTER TABLE payment_terms
 ADD COLUMN missed_hold_id uuid CHECK(missed_hold_id IS NULL OR (eligible_at IS NULL AND resolution='confirmed')),
 ADD COLUMN cancellation_kind text CHECK(cancellation_kind IN ('advance','missed')),
 ADD COLUMN penalty_platform bigint,
 ADD COLUMN penalty_business bigint,
 ADD COLUMN returned_minor bigint,
 ADD CHECK((cancellation_kind IS NULL AND penalty_platform IS NULL AND penalty_business IS NULL AND returned_minor IS NULL)
 OR (cancellation_kind IS NOT NULL AND penalty_platform IS NOT NULL AND penalty_business IS NOT NULL AND returned_minor IS NOT NULL
 AND penalty_platform>=0 AND penalty_business>=0 AND returned_minor>=0
 AND penalty_platform+penalty_business+returned_minor=commission_minor+merchant_minor
 AND (cancellation_kind='missed' OR penalty_business=0)));
CREATE FUNCTION protect_cancellation_split() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.cancellation_kind IS NOT NULL THEN RAISE EXCEPTION 'Cancellation split already recorded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_cancellation BEFORE UPDATE OF cancellation_kind,penalty_platform,penalty_business,returned_minor ON payment_terms
 FOR EACH ROW EXECUTE FUNCTION protect_cancellation_split();

ALTER TABLE business_reservations DROP CONSTRAINT business_reservations_status_check;
UPDATE business_reservations SET status='missed_order' WHERE status='no_show';
ALTER TABLE business_reservations ADD CHECK(status IN ('confirmed','checked_in','completed','cancelled','missed_order'));

CREATE OR REPLACE FUNCTION m5_paid_cancellation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment uuid;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status<>'cancelled' OR current_setting('faji.customer_actor',true) IS DISTINCT FROM NEW.customer_subject THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='business_orders' THEN
  SELECT p.id INTO payment FROM finance_order_links l JOIN payment_intents p ON p.id=l.intent_id WHERE l.order_id=NEW.id AND p.status='succeeded';
 ELSE
  SELECT p.id INTO payment FROM paid_holds h JOIN payment_intents p ON p.id=h.intent_id WHERE h.reservation_id=NEW.id AND p.status='succeeded';
 END IF;
 IF payment IS NULL THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT FROM payment_terms WHERE intent_id=payment AND cancellation_kind IS NOT NULL)
 THEN RAISE EXCEPTION 'Paid cancellation requires a recorded split'; END IF;
 RETURN NEW;
END;
$$;
-- M6-P1: preserve package component reservation identity and tenant boundaries.
-- A package may return to a previous slot. Retain its earlier released allocation.
ALTER TABLE package_component_holds DROP CONSTRAINT package_component_holds_pkey,
 ADD COLUMN allocation_id uuid DEFAULT gen_random_uuid() PRIMARY KEY;
CREATE UNIQUE INDEX package_one_active_part ON package_component_holds(hold_id,availability_id) WHERE released_at IS NULL;
CREATE OR REPLACE FUNCTION m6_component_hold_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected_quantity bigint;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Package component allocations are historical and cannot be deleted'; END IF;
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.hold_id,NEW.availability_id,NEW.quantity) IS DISTINCT FROM ROW(OLD.hold_id,OLD.availability_id,OLD.quantity)
   OR OLD.released_at IS NOT NULL OR NEW.released_at IS NULL
  THEN RAISE EXCEPTION 'Illegal package component allocation transition'; END IF;
  RETURN NEW;
 END IF;
 SELECT pc.quantity::bigint * CASE WHEN p.pricing_model='per_guest' THEN h.quantity::bigint ELSE 1::bigint END
 INTO expected_quantity
 FROM paid_holds h
 JOIN business_catalogue package ON package.id=h.catalogue_id AND package.kind='package'
 JOIN business_public_packages p ON p.catalogue_id=package.id
 LEFT JOIN business_reservations r ON r.id=h.reservation_id JOIN business_availability base ON base.id=coalesce(r.availability_id,h.availability_id)
 JOIN business_availability component ON component.id=NEW.availability_id
 JOIN business_package_components pc ON pc.package_id=h.catalogue_id AND pc.component_id=component.catalogue_id
 WHERE h.id=NEW.hold_id AND h.kind='reservation' AND (h.status='held' OR (h.status='confirmed' AND r.status='confirmed' AND r.customer_subject=h.customer_subject))
 AND component.business_id=h.business_id AND component.branch_id=h.branch_id
 AND pc.business_id=h.business_id AND pc.branch_id=h.branch_id
 AND component.starts_at=base.starts_at AND component.active;
 IF expected_quantity IS NULL OR expected_quantity<>NEW.quantity
 THEN RAISE EXCEPTION 'Package component allocation violates merchant, capacity or quantity boundaries'; END IF;
 RETURN NEW;
END;
$$;
