-- Record both timestamps while the source and target slots are available.
CREATE TABLE business_seating_moves (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reservation_id uuid NOT NULL REFERENCES business_reservations(id) ON DELETE CASCADE,
 previous_start timestamptz NOT NULL,
 next_start timestamptz NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_seating_moves_lookup ON business_seating_moves(reservation_id,changed_at DESC);
CREATE FUNCTION record_business_seating_move() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO business_seating_moves(reservation_id,previous_start,next_start)
 SELECT NEW.id,a.starts_at,b.starts_at FROM business_availability a,business_availability b
 WHERE a.id=OLD.availability_id AND b.id=NEW.availability_id;
 RETURN NEW;
END $$;
CREATE TRIGGER business_seating_move AFTER UPDATE OF availability_id ON business_reservations
 FOR EACH ROW WHEN (OLD.availability_id IS DISTINCT FROM NEW.availability_id)
 EXECUTE FUNCTION record_business_seating_move();

-- Recover earlier moves only where the original event and both seats survive.
WITH moves AS MATERIALIZED (
 SELECT id,created_at,payload::jsonb AS body FROM outbox_events
 WHERE event_type='business.reservation.rescheduled'
)
INSERT INTO business_seating_moves(id,reservation_id,previous_start,next_start,changed_at)
SELECT m.id,r.id,a.starts_at,b.starts_at,m.created_at FROM moves m
JOIN business_reservations r ON r.id::text=m.body->>'resourceId' AND r.business_id::text=m.body->>'businessId'
JOIN business_availability a ON a.id::text=m.body->>'previous' AND a.branch_id=r.branch_id
JOIN business_availability b ON b.id::text=m.body->>'availabilityId' AND b.branch_id=r.branch_id;

CREATE TABLE merchant_push_devices (
 token text PRIMARY KEY,
 subject varchar(255) NOT NULL REFERENCES account_access(identity_subject) ON DELETE CASCADE,
 installation uuid NOT NULL UNIQUE,
 registered_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
 poll_after timestamptz NOT NULL DEFAULT now(),
 last_event text,
 last_event_at timestamptz
);
CREATE INDEX merchant_push_due ON merchant_push_devices(poll_after);
CREATE INDEX merchant_push_subject ON merchant_push_devices(subject);
REVOKE ALL ON merchant_push_devices,business_seating_moves FROM PUBLIC;
