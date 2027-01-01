-- Custom roles are independent branch-scoped grants, never legacy memberships.
CREATE TABLE merchant_custom_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES business_onboarding(id),
 name varchar(60) NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 60),
 permissions text[] NOT NULL CHECK(cardinality(permissions) BETWEEN 1 AND 8 AND permissions <@ ARRAY['bookings.read','bookings.manage','orders.read','orders.manage','catalogue.read','catalogue.manage','events.read','activity.read']::text[]),
 version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 archived_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(id,business_id)
);
CREATE UNIQUE INDEX merchant_custom_role_names ON merchant_custom_roles(business_id,lower(name)) WHERE archived_at IS NULL;
CREATE TABLE merchant_custom_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL,
 branch_id uuid NOT NULL,
 role_id uuid NOT NULL,
 identity_subject varchar(255) NOT NULL,
 granted_by varchar(255) NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz,
 revoked_by varchar(255),
 revoked_at timestamptz,
 FOREIGN KEY(role_id,business_id) REFERENCES merchant_custom_roles(id,business_id),
 FOREIGN KEY(branch_id,business_id) REFERENCES business_branches(id,business_id),
 CHECK(identity_subject<>granted_by),
 CHECK(expires_at IS NULL OR expires_at>granted_at),
 CHECK((revoked_by IS NULL)=(revoked_at IS NULL))
);
CREATE INDEX merchant_custom_grants_subject ON merchant_custom_grants(identity_subject,business_id,branch_id) WHERE revoked_at IS NULL;
CREATE INDEX merchant_custom_grants_role ON merchant_custom_grants(business_id,role_id,branch_id);
REVOKE ALL ON merchant_custom_roles,merchant_custom_grants FROM PUBLIC;
