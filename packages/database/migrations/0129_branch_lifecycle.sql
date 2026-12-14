ALTER TABLE business_branches
 ADD COLUMN is_default boolean NOT NULL DEFAULT false,
 ADD COLUMN registered_location boolean NOT NULL DEFAULT false,
 ADD COLUMN location_required boolean NOT NULL DEFAULT false,
 ADD COLUMN archived_at timestamptz,
 ADD CONSTRAINT branch_archive_state CHECK (archived_at IS NULL OR (NOT active AND NOT is_default)),
 ADD CONSTRAINT branch_location_state CHECK (NOT location_required OR NOT active);

-- Some older applications added a different branch before approval.
-- Do not recreate a previous address if a branch has already moved.
INSERT INTO business_branches(business_id,name,address,contact_email,registered_location)
 SELECT s.application_id,m.display_name,s.snapshot#>>'{business,address}',s.snapshot#>>'{contact,email}',true
 FROM web_business_submissions s JOIN active_businesses m ON m.id=s.application_id
 WHERE nullif(trim(s.snapshot#>>'{business,address}'),'') IS NOT NULL
 AND NOT EXISTS(SELECT FROM business_branches b WHERE b.business_id=m.id
   AND (lower(trim(b.address))=lower(trim(s.snapshot#>>'{business,address}'))
     OR EXISTS(SELECT FROM branch_location_reviews r WHERE r.branch_id=b.id AND r.status='approved')));

-- Prefer the original approved location even if its address has since changed.
WITH ranked AS (
 SELECT DISTINCT ON (b.business_id) b.id,
   (r.id IS NOT NULL OR coalesce(lower(trim(b.address))=lower(trim(s.snapshot#>>'{business,address}')),false)) AS registered
 FROM business_branches b
 LEFT JOIN web_business_submissions s ON s.application_id=b.business_id
 LEFT JOIN branch_location_reviews r ON r.branch_id=b.id AND r.reason='Initial business approval' AND r.status='approved'
 ORDER BY b.business_id,(r.id IS NOT NULL) DESC,
   (lower(trim(b.address))=lower(trim(s.snapshot#>>'{business,address}'))) DESC NULLS LAST,b.created_at,b.id
)
UPDATE business_branches b SET is_default=true,registered_location=ranked.registered FROM ranked WHERE b.id=ranked.id;

CREATE UNIQUE INDEX branch_default_per_business ON business_branches(business_id) WHERE is_default;

-- Only previously approved pins may be made public. Preserve later manual reviews.
WITH pins AS (
 SELECT b.id,b.business_id,b.address,s.snapshot->'location' AS loc,m.applicant_subject,m.reviewer_subject
 FROM business_branches b JOIN active_businesses m ON m.id=b.business_id
 JOIN web_business_submissions s ON s.application_id=m.id
 WHERE b.registered_location AND m.status='approved'
 AND NOT EXISTS(SELECT FROM branch_location_reviews r WHERE r.branch_id=b.id)
 AND jsonb_typeof(s.snapshot#>'{location,latitude}')='number'
 AND jsonb_typeof(s.snapshot#>'{location,longitude}')='number'
), saved AS (
 INSERT INTO business_public_profiles(branch_id,business_id,city,latitude,longitude)
 SELECT id,business_id,loc->>'city',(loc->>'latitude')::float8,(loc->>'longitude')::float8 FROM pins
 ON CONFLICT(branch_id) DO UPDATE SET city=excluded.city,latitude=excluded.latitude,longitude=excluded.longitude
 WHERE business_public_profiles.latitude IS NULL RETURNING branch_id
)
INSERT INTO branch_location_reviews(business_id,branch_id,proposed,previous,status,author,reviewer,reason,decided_at)
 SELECT business_id,id,loc||jsonb_build_object('address',address),'{}','approved',applicant_subject,reviewer_subject,'Initial business approval',now()
 FROM pins JOIN saved ON saved.branch_id=pins.id;
