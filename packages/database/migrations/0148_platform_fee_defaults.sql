-- The marketplace default commission schedules are independent, append-only and
-- selected only for new simulated purchase terms. Existing finance policies and
-- payment_terms remain unchanged. Explicit business-specific policies take precedence.
CREATE TABLE platform_fee_defaults (
 kind varchar(16) NOT NULL CHECK(kind IN ('ticket','reservation','order','package','other')),
 version integer NOT NULL CHECK(version>0),
 commission_bps integer NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000),
 approved_by varchar(255) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind,version),
 UNIQUE(kind,version,commission_bps)
);
INSERT INTO platform_fee_defaults(kind,version,commission_bps,approved_by) VALUES
 ('ticket',1,800,'system:prototype-defaults'),
 ('reservation',1,3000,'system:prototype-defaults'),
 ('order',1,1000,'system:prototype-defaults'),
 ('package',1,1000,'system:prototype-defaults'),
 ('other',1,1000,'system:prototype-defaults');
CREATE TRIGGER platform_fee_defaults_immutable BEFORE UPDATE OR DELETE ON platform_fee_defaults
 FOR EACH ROW EXECUTE FUNCTION m5_immutable_record();
ALTER TABLE finance_policies ADD COLUMN platform_default_kind varchar(16),
 ADD COLUMN platform_default_version integer,
 ADD CHECK((platform_default_kind IS NULL AND platform_default_version IS NULL)
   OR (platform_default_kind IS NOT NULL AND platform_default_version IS NOT NULL
     AND approved_by='system:simulated-checkout' AND fixed_commission_minor IS NULL)),
 ADD FOREIGN KEY(platform_default_kind,platform_default_version,commission_bps)
   REFERENCES platform_fee_defaults(kind,version,commission_bps);
CREATE UNIQUE INDEX finance_policy_platform_default_idx ON finance_policies(business_id,platform_default_kind,platform_default_version)
 WHERE platform_default_kind IS NOT NULL;
REVOKE ALL ON platform_fee_defaults FROM PUBLIC;
