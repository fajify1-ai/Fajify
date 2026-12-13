-- Pausing a channel preserves individual publication choices and existing commitments.
ALTER TABLE business_branches
  ADD COLUMN paused_services text[] NOT NULL DEFAULT '{}' CHECK (paused_services <@ ARRAY['service','product','package','event','ride','addons']),
  ADD COLUMN requested_services text[] NOT NULL DEFAULT '{}' CHECK (requested_services <@ ARRAY['delivery','loyalty']);

CREATE VIEW customer_catalogue WITH (security_invoker=true) AS
 SELECT i.* FROM business_catalogue i
 WHERE EXISTS (SELECT 1 FROM business_branches b
   WHERE b.id=i.branch_id AND b.business_id=i.business_id AND NOT (i.kind=ANY(b.paused_services)));
