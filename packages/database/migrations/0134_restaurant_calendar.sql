-- One table inventory per branch. A menu product never supplies table capacity.
ALTER TABLE business_catalogue ADD COLUMN reservation_capacity integer CHECK (reservation_capacity BETWEEN 1 AND 1000000),
 ADD COLUMN reservation_open integer, ADD COLUMN reservation_close integer,
 ADD COLUMN reservation_minutes integer, ADD COLUMN calendar_day date,
 ADD CONSTRAINT reservation_settings CHECK (reservation_capacity IS NULL OR
 (kind='service' AND reservation_open>=0 AND reservation_close<=1440
 AND reservation_minutes BETWEEN 15 AND 720 AND reservation_open+reservation_minutes<=reservation_close));
CREATE UNIQUE INDEX one_table_calendar ON business_catalogue(branch_id) WHERE reservation_capacity IS NOT NULL AND active;
ALTER TABLE business_branches ADD COLUMN hours_configured boolean NOT NULL DEFAULT false;
UPDATE business_branches b SET hours_configured=true WHERE EXISTS (SELECT FROM business_branch_hours h WHERE h.branch_id=b.id);
ALTER TABLE business_availability ADD COLUMN generated boolean NOT NULL DEFAULT false,
 ADD COLUMN manually_closed boolean NOT NULL DEFAULT false, ADD COLUMN in_schedule boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX table_session ON business_availability(catalogue_id,starts_at,ends_at) WHERE generated;

-- Extend once per Lagos day. Row locks serialize refreshes and calendar edits.
CREATE FUNCTION refresh_table_calendar(item uuid, force_update boolean DEFAULT false) RETURNS void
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
 WITH days AS (SELECT today+n AS d FROM generate_series(0,30) n),
 windows AS (
 SELECT d,greatest(cfg.reservation_open,h.opens_minute) AS lo,least(cfg.reservation_close,h.closes_minute) AS hi
 FROM days JOIN business_branches b ON b.id=cfg.branch_id
 LEFT JOIN business_branch_hours h ON h.branch_id=b.id AND h.weekday=extract(dow FROM d)
 WHERE NOT b.hours_configured OR h.branch_id IS NOT NULL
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
