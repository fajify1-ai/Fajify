-- Keep verification, branch state and financial history intact through restoration.
ALTER TABLE business_onboarding ADD COLUMN deletion_due_at timestamptz;
CREATE VIEW active_businesses WITH (security_invoker=true) AS
 SELECT * FROM business_onboarding WHERE deletion_due_at IS NULL
 WITH LOCAL CHECK OPTION;
