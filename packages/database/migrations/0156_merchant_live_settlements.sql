-- Append-only ownership review and explicit owner activation. No balances, existing
-- recipient records, payment modes or historical captures are changed by migration.
CREATE TABLE merchant_live_recipient_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES business_onboarding(id),
 owner_subject varchar(255) NOT NULL,
 recipient_id uuid NOT NULL REFERENCES merchant_recipients(id),
 evidence_revision integer NOT NULL CHECK(evidence_revision>0),
 evidence_digest char(64) NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 reviewed_by varchar(255) NOT NULL CHECK(btrim(reviewed_by)<>''),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 activated_at timestamptz,
 CHECK(reviewed_by<>owner_subject),
 CHECK(activated_at IS NULL OR activated_at>=reviewed_at)
);
CREATE FUNCTION merchant_live_review_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.activated_at IS NOT NULL OR NOT EXISTS(
  SELECT 1 FROM merchant_recipients r JOIN business_onboarding b ON b.id=r.business_id
  WHERE r.id=NEW.recipient_id AND r.business_id=NEW.business_id AND r.environment='live'
   AND NOT r.active AND b.applicant_subject=NEW.owner_subject AND b.status='approved'
 ) THEN RAISE EXCEPTION 'Live recipient review must bind approved owner and inactive live recipient'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_live_review_insert BEFORE INSERT ON merchant_live_recipient_reviews FOR EACH ROW EXECUTE FUNCTION merchant_live_review_insert_guard();
CREATE INDEX merchant_live_review_current_idx ON merchant_live_recipient_reviews(business_id,reviewed_at DESC,id DESC);
CREATE FUNCTION merchant_live_review_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Live recipient reviews are retained'; END IF;
 IF ROW(NEW.id,NEW.business_id,NEW.owner_subject,NEW.recipient_id,NEW.evidence_revision,NEW.evidence_digest,NEW.reviewed_by,NEW.reviewed_at)
 IS DISTINCT FROM ROW(OLD.id,OLD.business_id,OLD.owner_subject,OLD.recipient_id,OLD.evidence_revision,OLD.evidence_digest,OLD.reviewed_by,OLD.reviewed_at)
 OR OLD.activated_at IS NOT NULL OR NEW.activated_at IS NULL
 THEN RAISE EXCEPTION 'Live recipient review is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_live_review_immutable BEFORE UPDATE OR DELETE ON merchant_live_recipient_reviews FOR EACH ROW EXECUTE FUNCTION merchant_live_review_guard();

CREATE TABLE merchant_live_withdrawals (
 batch_id uuid PRIMARY KEY REFERENCES settlement_batches(id),
 review_id uuid NOT NULL REFERENCES merchant_live_recipient_reviews(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION merchant_live_withdrawal_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM settlement_batches b JOIN merchant_live_recipient_reviews r ON r.id=NEW.review_id
  WHERE b.id=NEW.batch_id AND b.business_id=r.business_id AND b.recipient_id=r.recipient_id
   AND b.created_by=r.owner_subject AND r.activated_at IS NOT NULL AND b.environment='live' AND b.state='approved'
 ) THEN RAISE EXCEPTION 'Live withdrawal does not bind its approved owner and activated recipient'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_live_withdrawal_insert BEFORE INSERT ON merchant_live_withdrawals FOR EACH ROW EXECUTE FUNCTION merchant_live_withdrawal_insert_guard();
CREATE TRIGGER merchant_live_withdrawal_immutable BEFORE UPDATE OR DELETE ON merchant_live_withdrawals FOR EACH ROW EXECUTE FUNCTION m5_immutable_record();
REVOKE ALL ON merchant_live_recipient_reviews,merchant_live_withdrawals FROM PUBLIC;
