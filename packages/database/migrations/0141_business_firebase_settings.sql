CREATE TABLE business_firebase_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 encrypted_config bytea NOT NULL,
 enabled boolean NOT NULL DEFAULT false,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON business_firebase_settings FROM PUBLIC;
