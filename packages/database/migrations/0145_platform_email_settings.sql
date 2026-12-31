-- Singleton encrypted SMTP settings shared by all Fajify API instances.
-- A draft never replaces working delivery until explicitly tested and activated.
CREATE TABLE platform_email_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 draft_config bytea,
 active_config bytea,
 tested_at timestamptz,
 last_test_at timestamptz,
 CHECK (tested_at IS NULL OR draft_config IS NOT NULL)
);
INSERT INTO platform_email_settings(singleton) VALUES(true);
REVOKE ALL ON platform_email_settings FROM PUBLIC;
