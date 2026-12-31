-- Registration bank details are optional, encrypted and separate from ordinary draft JSON.
-- Submitted details are immutable evidence, NOT an active provider recipient or payout authority.
CREATE TABLE web_onboarding_payout_accounts (
 subject varchar(255) PRIMARY KEY REFERENCES web_onboarding_drafts(subject) ON DELETE CASCADE,
 draft_revision integer NOT NULL CHECK(draft_revision>0),
 ciphertext bytea NOT NULL CHECK(octet_length(ciphertext) BETWEEN 1 AND 2048),
 iv bytea NOT NULL CHECK(octet_length(iv)=12),
 tag bytea NOT NULL CHECK(octet_length(tag)=16),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE web_business_payout_submissions (
 application_id uuid PRIMARY KEY REFERENCES web_business_submissions(application_id) ON DELETE CASCADE,
 subject varchar(255) NOT NULL REFERENCES account_access(identity_subject),
 draft_revision integer NOT NULL CHECK(draft_revision>0),
 ciphertext bytea NOT NULL CHECK(octet_length(ciphertext) BETWEEN 1 AND 2048),
 iv bytea NOT NULL CHECK(octet_length(iv)=12),
 tag bytea NOT NULL CHECK(octet_length(tag)=16),
 submitted_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON web_onboarding_payout_accounts,web_business_payout_submissions FROM PUBLIC;
