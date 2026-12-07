CREATE TABLE branch_location_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL,
 branch_id uuid NOT NULL,
 proposed jsonb NOT NULL CHECK(jsonb_typeof(proposed)='object'),
 previous jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','approved','rejected')),
 author text NOT NULL,
 reviewer text,
 reason text,
 submitted_at timestamptz,
 decided_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(branch_id,business_id) REFERENCES business_branches(id,business_id)
);
CREATE UNIQUE INDEX branch_location_one_open_revision ON branch_location_reviews(branch_id) WHERE status IN ('draft','pending');
CREATE INDEX branch_location_review_queue ON branch_location_reviews(submitted_at,id) WHERE status='pending';
REVOKE ALL ON branch_location_reviews FROM PUBLIC;
