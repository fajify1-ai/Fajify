-- Scoped paid ticket admission reads use only confirmed event holds.
CREATE INDEX paid_holds_event_admissions_idx ON paid_holds(business_id,branch_id,catalogue_id,id)
 WHERE kind='ticket' AND status='confirmed';
