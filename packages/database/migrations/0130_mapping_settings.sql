CREATE TABLE mapping_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 encrypted_keys bytea NOT NULL,
 enabled boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
