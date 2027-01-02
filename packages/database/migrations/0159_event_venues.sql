-- Event venues are independent of the merchant's registered branch.
ALTER TABLE business_event_config
 ADD COLUMN venue_address text,
 ADD COLUMN venue_latitude double precision,
 ADD COLUMN venue_longitude double precision,
 ADD CONSTRAINT event_venue_address_valid CHECK (venue_address IS NULL OR length(btrim(venue_address)) BETWEEN 2 AND 1000),
 ADD CONSTRAINT event_venue_coordinates_valid CHECK (
   (venue_latitude IS NULL AND venue_longitude IS NULL) OR
   (venue_latitude IS NOT NULL AND venue_longitude IS NOT NULL AND venue_latitude BETWEEN -90 AND 90 AND venue_longitude BETWEEN -180 AND 180));
-- Existing published listings are preserved. Location-free ticket workspace creation
-- must not bypass the event venue or the separate reservation location gate.
CREATE FUNCTION require_location_free_ticket_venue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.published AND OLD.active THEN RETURN NEW; END IF;
 END IF;
 IF NEW.published AND NEW.active AND EXISTS (
  SELECT 1 FROM web_business_submissions s JOIN business_branches b ON b.business_id=s.application_id
  WHERE s.application_id=NEW.business_id AND b.id=NEW.branch_id AND s.snapshot->'v2'->>'kind'='tickets'
 ) THEN
  IF NEW.kind<>'event' THEN
   RAISE EXCEPTION 'Ticketing businesses can only publish events' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM business_branches b WHERE b.id=NEW.branch_id AND b.business_id=NEW.business_id AND length(btrim(coalesce(b.address,'')))=0) AND NOT EXISTS (SELECT 1 FROM business_event_config e WHERE e.catalogue_id=NEW.id AND e.business_id=NEW.business_id AND e.branch_id=NEW.branch_id AND (e.venue_address IS NOT NULL OR e.venue_latitude IS NOT NULL)) THEN
   RAISE EXCEPTION 'Set the event venue before publishing' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ticket_event_venue_before_publish BEFORE INSERT OR UPDATE OF published,active ON business_catalogue
 FOR EACH ROW EXECUTE FUNCTION require_location_free_ticket_venue();

CREATE FUNCTION protect_committed_event_venue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.venue_address,NEW.venue_latitude,NEW.venue_longitude) IS DISTINCT FROM ROW(OLD.venue_address,OLD.venue_latitude,OLD.venue_longitude)
 AND EXISTS(SELECT 1 FROM paid_holds WHERE catalogue_id=OLD.catalogue_id) THEN
  RAISE EXCEPTION 'M5: Event venue is already committed';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER committed_event_venue_guard BEFORE UPDATE OF venue_address,venue_latitude,venue_longitude ON business_event_config
 FOR EACH ROW EXECUTE FUNCTION protect_committed_event_venue();
