-- A display-quality event flyer is deliberately not part of catalogue or dashboard rows.
CREATE TABLE ticket_event_artwork (
 catalogue_id uuid PRIMARY KEY,
 business_id uuid NOT NULL,
 branch_id uuid NOT NULL,
 image bytea NOT NULL CHECK (octet_length(image) BETWEEN 5 AND 675000),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(catalogue_id,business_id,branch_id) REFERENCES business_catalogue(id,business_id,branch_id) ON DELETE CASCADE,
 CHECK (substring(image FROM 1 FOR 3)=decode('ffd8ff','hex') AND substring(image FROM octet_length(image)-1 FOR 2)=decode('ffd9','hex'))
);
REVOKE ALL ON ticket_event_artwork FROM PUBLIC;
