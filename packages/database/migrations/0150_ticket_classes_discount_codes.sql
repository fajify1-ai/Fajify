-- Additive ticketing pricing/capacity: null fields preserve every pre-existing hold.
CREATE TABLE ticket_classes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 catalogue_id uuid NOT NULL REFERENCES business_event_config(catalogue_id),
 name varchar(80) NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 80),
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 1 AND 9007199254740991),
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 1000000),
 held integer NOT NULL DEFAULT 0 CHECK(held>=0),
 issued integer NOT NULL DEFAULT 0 CHECK(issued>=0),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,catalogue_id), CHECK(held+issued<=capacity)
);
CREATE UNIQUE INDEX ticket_classes_name_idx ON ticket_classes(catalogue_id,lower(name));

CREATE TABLE ticket_promo_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES business_onboarding(id),
 branch_id uuid NOT NULL,
 code varchar(32) NOT NULL CHECK(code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
 discount_kind varchar(8) NOT NULL CHECK(discount_kind IN ('percent','fixed')),
 discount_value bigint NOT NULL CHECK(discount_value BETWEEN 1 AND 9007199254740991),
 expires_at timestamptz NOT NULL,
 usage_limit integer NOT NULL CHECK(usage_limit BETWEEN 1 AND 1000000),
 per_person_limit integer NOT NULL CHECK(per_person_limit BETWEEN 1 AND usage_limit),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,business_id,branch_id), UNIQUE(business_id,branch_id,code),
 FOREIGN KEY(branch_id,business_id) REFERENCES business_branches(id,business_id),
 CHECK(discount_kind<>'percent' OR discount_value BETWEEN 1 AND 99)
);
CREATE TABLE ticket_promo_events (
 promo_id uuid NOT NULL,
 business_id uuid NOT NULL,
 branch_id uuid NOT NULL,
 catalogue_id uuid NOT NULL,
 PRIMARY KEY(promo_id,catalogue_id),
 FOREIGN KEY(promo_id,business_id,branch_id) REFERENCES ticket_promo_codes(id,business_id,branch_id),
 FOREIGN KEY(catalogue_id,business_id,branch_id) REFERENCES business_catalogue(id,business_id,branch_id)
);

ALTER TABLE paid_holds ADD COLUMN ticket_class_id uuid,
 ADD COLUMN ticket_class_name varchar(80),
 ADD COLUMN ticket_promo_id uuid,
 ADD COLUMN ticket_promo_code varchar(32),
 ADD COLUMN ticket_unit_price_minor bigint,
 ADD COLUMN ticket_subtotal_minor bigint,
 ADD COLUMN ticket_discount_minor bigint,
 ADD COLUMN ticket_promo_consumed_at timestamptz,
 ADD FOREIGN KEY(ticket_class_id,catalogue_id) REFERENCES ticket_classes(id,catalogue_id),
 ADD FOREIGN KEY(ticket_promo_id,business_id,branch_id) REFERENCES ticket_promo_codes(id,business_id,branch_id),
 ADD CHECK((ticket_class_id IS NULL)=(ticket_class_name IS NULL)),
 ADD CHECK((ticket_promo_id IS NULL)=(ticket_promo_code IS NULL)),
 ADD CHECK((ticket_subtotal_minor IS NULL)=(ticket_unit_price_minor IS NULL) AND (ticket_subtotal_minor IS NULL)=(ticket_discount_minor IS NULL)),
 ADD CHECK(ticket_subtotal_minor IS NULL OR (kind='ticket' AND ticket_unit_price_minor BETWEEN 1 AND 9007199254740991
  AND ticket_subtotal_minor BETWEEN 1 AND 9007199254740991 AND ticket_subtotal_minor=quantity::bigint*ticket_unit_price_minor
  AND ticket_discount_minor>=0 AND ticket_discount_minor<ticket_subtotal_minor
  AND (ticket_promo_id IS NULL)=(ticket_discount_minor=0))),
 ADD CHECK((ticket_class_id IS NULL AND ticket_promo_id IS NULL) OR ticket_subtotal_minor IS NOT NULL),
 ADD CHECK(ticket_promo_consumed_at IS NULL OR (ticket_promo_id IS NOT NULL AND status IN ('confirmed','cancelled')));
CREATE INDEX paid_holds_ticket_promo_idx ON paid_holds(ticket_promo_id,customer_subject) WHERE ticket_promo_id IS NOT NULL;

-- Terms selected at hold creation cannot be changed by editing a class or promotion.
CREATE FUNCTION faji_ticket_hold_snapshot_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.ticket_promo_consumed_at IS NOT NULL OR (NEW.ticket_subtotal_minor IS NOT NULL AND
   NOT EXISTS(SELECT 1 FROM payment_intents p WHERE p.id=NEW.intent_id AND p.amount_minor=NEW.ticket_subtotal_minor-NEW.ticket_discount_minor))
  THEN RAISE EXCEPTION 'Invalid ticket pricing snapshot' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.ticket_promo_consumed_at IS NOT NULL AND OLD.ticket_promo_consumed_at IS NULL
 AND NOT (OLD.status='held' AND NEW.status='confirmed')
 THEN RAISE EXCEPTION 'Promo consumption requires payment confirmation' USING ERRCODE='23514'; END IF;
 IF ROW(NEW.ticket_class_id,NEW.ticket_class_name,NEW.ticket_promo_id,NEW.ticket_promo_code,NEW.ticket_unit_price_minor,NEW.ticket_subtotal_minor,NEW.ticket_discount_minor)
 IS DISTINCT FROM ROW(OLD.ticket_class_id,OLD.ticket_class_name,OLD.ticket_promo_id,OLD.ticket_promo_code,OLD.ticket_unit_price_minor,OLD.ticket_subtotal_minor,OLD.ticket_discount_minor)
 OR (OLD.ticket_promo_consumed_at IS NOT NULL AND NEW.ticket_promo_consumed_at IS DISTINCT FROM OLD.ticket_promo_consumed_at)
 THEN RAISE EXCEPTION 'Ticket purchase terms are immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER ticket_hold_snapshot_guard BEFORE INSERT OR UPDATE ON paid_holds FOR EACH ROW EXECUTE FUNCTION faji_ticket_hold_snapshot_guard();

-- The pre-existing business_event_inventory_guard already prevents lowering
-- event max_guests below aggregate ticket_inventory.capacity.
REVOKE ALL ON ticket_classes,ticket_promo_codes,ticket_promo_events FROM PUBLIC;
