CREATE TABLE admin_staff_invitations (
 id uuid PRIMARY KEY,
 email varchar(254) NOT NULL CHECK (email=lower(email)),
 display_name varchar(100) NOT NULL,
 origin varchar(255) NOT NULL,
 scopes varchar[] NOT NULL,
 created_by varchar(255) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours'),
 revoked_at timestamptz,
 accepted_at timestamptz,
 CHECK (NOT (accepted_at IS NOT NULL AND revoked_at IS NOT NULL))
);

CREATE UNIQUE INDEX admin_staff_invitations_one_open_per_email
 ON admin_staff_invitations(email) WHERE revoked_at IS NULL AND accepted_at IS NULL;
REVOKE ALL ON admin_staff_invitations FROM PUBLIC;
