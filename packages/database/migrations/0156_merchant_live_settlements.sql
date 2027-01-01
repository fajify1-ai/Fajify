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
 CHECK(reviewed_by<>owner_subject)
);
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
CREATE TRIGGER merchant_live_withdrawal_immutable BEFORE UPDATE OR DELETE ON merchant_live_withdrawals FOR EACH ROW EXECUTE FUNCTION m5_immutable_record();
REVOKE ALL ON merchant_live_recipient_reviews,merchant_live_withdrawals FROM PUBLIC;
