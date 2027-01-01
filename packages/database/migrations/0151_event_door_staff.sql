-- A door grant is deliberately not a business/branch resource membership.
CREATE TABLE event_door_staff (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL,
 branch_id uuid NOT NULL,
 event_id uuid NOT NULL REFERENCES business_event_config(catalogue_id),
 identity_subject varchar(255) NOT NULL,
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 granted_by varchar(255) NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revoked_by varchar(255),
 revoked_at timestamptz,
 CHECK (ends_at>starts_at AND ends_at<=starts_at+interval '168 hours'),
 CHECK (identity_subject<>granted_by),
 CHECK ((revoked_by IS NULL)=(revoked_at IS NULL)),
 FOREIGN KEY(event_id,business_id,branch_id) REFERENCES business_catalogue(id,business_id,branch_id)
);
CREATE INDEX event_door_staff_subject_idx ON event_door_staff(identity_subject,ends_at) WHERE revoked_at IS NULL;
CREATE INDEX event_door_staff_event_idx ON event_door_staff(business_id,branch_id,event_id,identity_subject);
REVOKE ALL ON event_door_staff FROM PUBLIC;
