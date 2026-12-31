-- Optional SMS provider configuration. The encryption root remains an operator-owned
-- secret outside PostgreSQL; only encrypted provider credentials are stored here.
CREATE TABLE platform_sms_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 encrypted_config bytea,
 enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT enabled OR encrypted_config IS NOT NULL)
);
REVOKE ALL ON platform_sms_settings FROM PUBLIC;
