-- Optional fixed venue limit; no inferred values or changes to old bookings.
ALTER TABLE business_branches
 ADD COLUMN ticket_venue_capacity integer,
 ADD CONSTRAINT ticket_venue_capacity_range CHECK(ticket_venue_capacity BETWEEN 1 AND 1000000);

-- All capacity/configuration writes share the branch row's lock. A concurrent
-- lowering of the venue limit cannot race an increase in event inventory.
-- Existing grants already cover these tables; functions are security invoker.
CREATE FUNCTION enforce_ticket_venue_event_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE venue_cap integer;
BEGIN
 SELECT ticket_venue_capacity INTO venue_cap FROM business_branches
  WHERE id=NEW.branch_id AND business_id=NEW.business_id FOR SHARE;
 IF venue_cap IS NOT NULL AND NEW.ends_at>statement_timestamp()
   AND (NEW.max_guests>venue_cap OR EXISTS(SELECT 1 FROM ticket_inventory t WHERE t.catalogue_id=NEW.catalogue_id AND t.capacity>venue_cap)) THEN
  RAISE EXCEPTION 'Event exceeds venue capacity' USING ERRCODE='23514', CONSTRAINT='ticket_venue_capacity_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER ticket_venue_event_capacity_guard
 BEFORE INSERT OR UPDATE OF max_guests,starts_at,ends_at,branch_id,business_id ON business_event_config
 FOR EACH ROW EXECUTE FUNCTION enforce_ticket_venue_event_capacity();

CREATE FUNCTION enforce_ticket_venue_inventory_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE venue_cap integer; event_end timestamptz;
BEGIN
 SELECT b.ticket_venue_capacity,e.ends_at INTO venue_cap,event_end
  FROM business_catalogue i JOIN business_branches b ON b.id=i.branch_id AND b.business_id=i.business_id
  LEFT JOIN business_event_config e ON e.catalogue_id=i.id AND e.branch_id=i.branch_id AND e.business_id=i.business_id
  WHERE i.id=NEW.catalogue_id FOR SHARE OF b;
 IF venue_cap IS NOT NULL AND (event_end IS NULL OR event_end>statement_timestamp()) AND NEW.capacity>venue_cap THEN
  RAISE EXCEPTION 'Inventory exceeds venue capacity' USING ERRCODE='23514', CONSTRAINT='ticket_venue_capacity_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER ticket_venue_inventory_capacity_guard
 BEFORE INSERT OR UPDATE OF capacity,catalogue_id ON ticket_inventory
 FOR EACH ROW EXECUTE FUNCTION enforce_ticket_venue_inventory_capacity();

CREATE FUNCTION guard_ticket_venue_capacity_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.ticket_venue_capacity IS NOT NULL AND NEW.ticket_venue_capacity IS DISTINCT FROM OLD.ticket_venue_capacity AND EXISTS (
   SELECT 1 FROM business_catalogue i LEFT JOIN business_event_config e ON e.catalogue_id=i.id AND e.branch_id=i.branch_id AND e.business_id=i.business_id
    LEFT JOIN ticket_inventory t ON t.catalogue_id=i.id
    WHERE i.branch_id=NEW.id AND i.business_id=NEW.business_id AND i.kind='event'
     AND (e.ends_at IS NULL OR e.ends_at>statement_timestamp())
     AND (e.max_guests>NEW.ticket_venue_capacity OR t.capacity>NEW.ticket_venue_capacity)
 ) THEN
  RAISE EXCEPTION 'Venue capacity is below an active event or its ticket inventory' USING ERRCODE='23514', CONSTRAINT='ticket_venue_capacity_limit';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ticket_venue_capacity_change_guard
 BEFORE UPDATE OF ticket_venue_capacity ON business_branches FOR EACH ROW EXECUTE FUNCTION guard_ticket_venue_capacity_change();
