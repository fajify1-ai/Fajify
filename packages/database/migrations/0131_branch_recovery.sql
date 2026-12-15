-- Existing archives have no trustworthy activation snapshot. Restore those paused.
ALTER TABLE business_branches ADD COLUMN active_before_archive boolean;
