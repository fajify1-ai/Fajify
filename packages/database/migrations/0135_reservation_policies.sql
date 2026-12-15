ALTER TABLE finance_policies ADD COLUMN fixed_commission_minor bigint
 CHECK (fixed_commission_minor IS NULL OR (fixed_commission_minor BETWEEN 0 AND 9007199254740991 AND commission_bps=0));
-- Version the simulator's original defaults. Never rewrite contractual terms.
INSERT INTO finance_policies(business_id,version,commission_bps,gateway_fee_bearer,payout_fee_bearer,
 settlement_delay_hours,refund_window_hours,cancellation_cutoff_minutes,hold_minutes,approved_by)
SELECT business_id,version+1,1000,'platform','platform',0,24,30,10,'system:simulated-checkout'
FROM (SELECT DISTINCT ON(business_id) * FROM finance_policies ORDER BY business_id,version DESC) latest
WHERE approved_by='system:simulated-checkout' AND commission_bps=0 AND refund_window_hours=48;
ALTER TABLE business_reservations DROP CONSTRAINT business_reservations_status_check,
 ADD CHECK(status IN ('confirmed','checked_in','completed','cancelled','no_show')),
 ADD COLUMN checked_in_at timestamptz;
ALTER TABLE business_catalogue ADD COLUMN min_party integer NOT NULL DEFAULT 1,
 ADD COLUMN max_party integer NOT NULL DEFAULT 50,
 ADD COLUMN advance_days integer NOT NULL DEFAULT 31 CHECK(advance_days BETWEEN 1 AND 90),
 ADD COLUMN weekend_minor bigint CHECK(weekend_minor>0),
 ADD COLUMN special_dates jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(special_dates)='object'),
 ADD CHECK(min_party BETWEEN 1 AND 50 AND max_party BETWEEN min_party AND 50);

CREATE FUNCTION seating_price(item uuid, instant timestamptz) RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT coalesce((special_dates->to_char(instant AT TIME ZONE 'Africa/Lagos','YYYY-MM-DD')->>'priceMinor')::bigint,
 CASE WHEN extract(isodow FROM instant AT TIME ZONE 'Africa/Lagos')>=6 THEN weekend_minor END,price_minor)
 FROM business_catalogue WHERE id=item
$$;
CREATE FUNCTION record_arrival() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='checked_in' AND OLD.status='confirmed' THEN NEW.checked_in_at=clock_timestamp(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER booking_arrival BEFORE UPDATE OF status ON business_reservations FOR EACH ROW EXECUTE FUNCTION record_arrival();
CREATE OR REPLACE FUNCTION m5_terms_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM payment_intents p JOIN finance_policies f ON f.business_id=p.business_id WHERE p.id=NEW.intent_id AND f.id=NEW.policy_id AND NEW.commission_minor+NEW.merchant_minor=p.amount_minor AND NEW.commission_minor=CASE WHEN f.fixed_commission_minor IS NULL THEN floor(p.amount_minor::numeric*f.commission_bps/10000) ELSE least(f.fixed_commission_minor,p.amount_minor) END)
 THEN RAISE EXCEPTION 'M5: Financial terms do not match capture and policy'; END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION m5_paid_cancellation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment uuid; cutoff integer; window_hours integer; start_time timestamptz; verified timestamptz;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status<>'cancelled' OR current_setting('faji.customer_actor',true) IS DISTINCT FROM NEW.customer_subject THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='business_orders' THEN
  SELECT coalesce(n.intent_id,l.intent_id) INTO payment FROM payment_order_links l LEFT JOIN payment_order_current n ON n.order_id=l.order_id WHERE l.order_id=NEW.id;
 ELSE
  SELECT h.intent_id,a.starts_at INTO payment,start_time FROM paid_holds h JOIN business_availability a ON a.id=NEW.availability_id WHERE h.reservation_id=NEW.id;
 END IF;
 IF payment IS NULL OR NOT EXISTS(SELECT 1 FROM payment_intents WHERE id=payment AND status='succeeded') THEN RETURN NEW; END IF;
 SELECT f.cancellation_cutoff_minutes,f.refund_window_hours,r.verified_at INTO cutoff,window_hours,verified
  FROM payment_terms t JOIN finance_policies f ON f.id=t.policy_id JOIN payment_receipts r ON r.intent_id=t.intent_id WHERE t.intent_id=payment;
 IF verified IS NULL OR verified+window_hours*interval '1 hour'<now() OR (start_time IS NOT NULL AND start_time<=now()+cutoff*interval '1 minute')
 THEN RAISE EXCEPTION 'M5: Paid cancellation policy requires support review'; END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION refresh_table_calendar(item uuid, force_update boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE cfg business_catalogue%ROWTYPE;
 today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
BEGIN
 SELECT * INTO cfg FROM business_catalogue WHERE id=item AND active AND reservation_capacity IS NOT NULL
 AND (force_update OR calendar_day IS DISTINCT FROM today) FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF force_update THEN
  UPDATE business_availability SET active=false,in_schedule=false
   WHERE catalogue_id=item AND generated AND starts_at>now();
 END IF;
 WITH days AS (SELECT today+n AS d FROM generate_series(0,cfg.advance_days-1) n),
 windows AS (
 SELECT d,greatest(coalesce((special->>'open')::int,cfg.reservation_open),h.opens_minute) AS lo,
 least(coalesce((special->>'close')::int,cfg.reservation_close),h.closes_minute) AS hi
 FROM days CROSS JOIN LATERAL (SELECT cfg.special_dates->to_char(d,'YYYY-MM-DD') AS special) special_day JOIN business_branches b ON b.id=cfg.branch_id
 LEFT JOIN business_branch_hours h ON h.branch_id=b.id AND h.weekday=extract(dow FROM d)
 WHERE (NOT b.hours_configured OR h.branch_id IS NOT NULL) AND NOT coalesce((special->>'closed')::boolean,false)
 ), times AS (
 SELECT (d+make_interval(mins=>m)) AT TIME ZONE 'Africa/Lagos' AS t
 FROM windows CROSS JOIN LATERAL generate_series(lo,hi-cfg.reservation_minutes,cfg.reservation_minutes) m
 )
 INSERT INTO business_availability(business_id,branch_id,catalogue_id,starts_at,ends_at,capacity,generated)
 SELECT cfg.business_id,cfg.branch_id,item,t,t+make_interval(mins=>cfg.reservation_minutes),cfg.reservation_capacity,true
 FROM times WHERE t>now()
 AND NOT EXISTS(SELECT FROM business_availability a WHERE a.catalogue_id=item AND a.reserved>0
 AND a.starts_at<t+make_interval(mins=>cfg.reservation_minutes) AND a.ends_at>t
 AND (a.starts_at<>t OR a.ends_at<>t+make_interval(mins=>cfg.reservation_minutes)))
 ON CONFLICT(catalogue_id,starts_at,ends_at) WHERE generated DO UPDATE SET
 capacity=excluded.capacity,in_schedule=true,active=NOT business_availability.manually_closed
 WHERE force_update;
 UPDATE business_catalogue SET calendar_day=today WHERE id=item;
END $$;

-- Serialize competing manual scheduling writes per inventory. Existing records
-- are preserved. Adjacent sessions are allowed because the upper bound is open.
CREATE FUNCTION prevent_seating_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.generated OR NOT NEW.active THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.active AND OLD.starts_at=NEW.starts_at AND OLD.ends_at=NEW.ends_at THEN RETURN NEW; END IF;
 PERFORM 1 FROM business_catalogue WHERE id=NEW.catalogue_id FOR UPDATE;
 IF EXISTS(SELECT FROM business_availability a WHERE a.catalogue_id=NEW.catalogue_id
  AND a.id<>NEW.id AND (a.active OR a.reserved>0) AND a.starts_at<NEW.ends_at AND NEW.starts_at<a.ends_at)
 THEN RAISE EXCEPTION 'Overlapping seating' USING ERRCODE='23P01'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER avoid_overlapping_seatings BEFORE INSERT OR UPDATE OF active,starts_at,ends_at ON business_availability
 FOR EACH ROW EXECUTE FUNCTION prevent_seating_overlap();
