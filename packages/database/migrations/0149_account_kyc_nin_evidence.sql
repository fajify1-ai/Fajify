-- V2 owner identity evidence uses the existing account-scoped encrypted KYC store.
-- Historical approvals and legacy document workflows remain valid; no status or
-- provider setting changes. All NIN evidence is still subject to manual review.
ALTER TABLE account_kyc_verifications ADD COLUMN evidence_method varchar(12) NOT NULL DEFAULT 'legacy'
 CHECK(evidence_method IN ('legacy','nin'));
ALTER TABLE account_kyc_verifications ADD COLUMN nin_legacy_accepted boolean NOT NULL DEFAULT false;
-- One-time grandfathering: future generic approvals never grant V2 NIN exemption.
UPDATE account_kyc_verifications SET nin_legacy_accepted=true WHERE status='verified';
ALTER TABLE account_kyc_documents ADD COLUMN evidence_kind varchar(16) NOT NULL DEFAULT 'legacy'
 CHECK(evidence_kind IN ('legacy','nin_details','nin_slip','nin_selfie'));
ALTER TABLE account_kyc_documents ADD CONSTRAINT account_kyc_nin_evidence_mime
 CHECK(evidence_kind NOT IN ('nin_details','nin_selfie')
  OR (evidence_kind='nin_details' AND mime='application/pdf')
  OR (evidence_kind='nin_selfie' AND mime IN ('image/jpeg','image/png')));
CREATE UNIQUE INDEX account_kyc_nin_evidence_kind_idx ON account_kyc_documents(identity_subject,evidence_kind)
 WHERE evidence_kind<>'legacy';
