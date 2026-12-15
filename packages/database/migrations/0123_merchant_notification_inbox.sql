-- Durable merchant notifications. Preserve existing business read receipts and IDs.
CREATE TABLE merchant_notification_events (
 id varchar(100) PRIMARY KEY,
 business_id uuid REFERENCES business_onboarding(id),
 account_subject varchar(255) REFERENCES account_access(identity_subject),
 kind varchar(32) NOT NULL CHECK(kind IN ('order','reservation','business_verification','account_verification')),
 title text NOT NULL,
 description text,
 created_at timestamptz NOT NULL,
 CHECK((business_id IS NOT NULL AND account_subject IS NULL AND kind<>'account_verification')
    OR (business_id IS NULL AND account_subject IS NOT NULL AND kind='account_verification'))
);
CREATE INDEX merchant_notification_business_idx ON merchant_notification_events(business_id,created_at DESC,id) WHERE business_id IS NOT NULL;
CREATE INDEX merchant_notification_account_idx ON merchant_notification_events(account_subject,created_at DESC,id) WHERE account_subject IS NOT NULL;
CREATE TABLE merchant_account_notification_reads (
 subject varchar(255) NOT NULL REFERENCES account_access(identity_subject),
 notification_id varchar(100) NOT NULL REFERENCES merchant_notification_events(id),
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(subject,notification_id)
);
REVOKE ALL ON merchant_notification_events,merchant_account_notification_reads FROM PUBLIC;

-- Backfill existing operational notifications without resetting legacy receipts.
INSERT INTO merchant_notification_events(id,business_id,kind,title,created_at)
 SELECT 'order-'||id||'-'||status,business_id,'order','Order '||status,created_at FROM business_orders
 UNION ALL
 SELECT 'reservation-'||id||'-'||status,business_id,'reservation','Reservation '||status,created_at FROM business_reservations
 ON CONFLICT(id) DO NOTHING;

CREATE FUNCTION faji_merchant_operation_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE notice_kind text;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.status=OLD.status THEN RETURN NEW; END IF;
 END IF;
 notice_kind:=CASE WHEN TG_TABLE_NAME='business_orders' THEN 'order' ELSE 'reservation' END;
 INSERT INTO merchant_notification_events(id,business_id,kind,title,created_at)
 VALUES(notice_kind||'-'||NEW.id||'-'||NEW.status,NEW.business_id,notice_kind,
  initcap(notice_kind)||' '||NEW.status,CASE WHEN TG_OP='INSERT' THEN NEW.created_at ELSE now() END)
 ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_order_notice AFTER INSERT OR UPDATE OF status ON business_orders
 FOR EACH ROW EXECUTE FUNCTION faji_merchant_operation_notice();
CREATE TRIGGER merchant_reservation_notice AFTER INSERT OR UPDATE OF status ON business_reservations
 FOR EACH ROW EXECUTE FUNCTION faji_merchant_operation_notice();

-- A successful submission means the minimum registration/ID and photo evidence
-- actually exists. One event per application review revision; retries are harmless.
CREATE FUNCTION faji_merchant_submission_notice(application uuid, occurred timestamptz) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO merchant_notification_events(id,business_id,kind,title,description,created_at)
 SELECT 'verification-'||b.id||'-'||b.review_revision||'-submitted',b.id,'business_verification',
  'Business verification submitted successfully','Your application and documents are under review.',occurred
 FROM business_onboarding b
 WHERE b.id=application
 AND EXISTS(SELECT 1 FROM web_verification_documents d WHERE d.application_id=b.id AND d.document_type IN
 ('business_registration','business_nin','business_passport','business_drivers_license') AND d.mime IN ('application/pdf','image/jpeg','image/png'))
 AND EXISTS(SELECT 1 FROM web_verification_documents d WHERE d.application_id=b.id AND d.document_type='business_photo' AND d.mime IN ('image/jpeg','image/png'))
 ON CONFLICT(id) DO NOTHING;
END $$;

CREATE FUNCTION faji_merchant_evidence_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM business_onboarding b WHERE b.id=NEW.application_id AND b.status='pending') THEN
  PERFORM faji_merchant_submission_notice(NEW.application_id,NEW.created_at);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_evidence_notice AFTER INSERT ON web_verification_documents
 FOR EACH ROW EXECUTE FUNCTION faji_merchant_evidence_notice();

CREATE FUNCTION faji_merchant_review_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='pending' AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.review_revision IS DISTINCT FROM NEW.review_revision) THEN
  PERFORM faji_merchant_submission_notice(NEW.id,now());
 ELSIF NEW.status IN ('approved','rejected') AND OLD.status IS DISTINCT FROM NEW.status THEN
  INSERT INTO merchant_notification_events(id,business_id,kind,title,description,created_at)
  VALUES('verification-'||NEW.id||'-'||NEW.review_revision||'-'||NEW.status,NEW.id,'business_verification',
    CASE WHEN NEW.status='approved' THEN 'Business verification approved' ELSE 'Business verification rejected' END,
    CASE WHEN NEW.status='approved' THEN 'Your business verification is complete.' ELSE NEW.review_reason END,
    COALESCE(NEW.reviewed_at,now()))
  ON CONFLICT(id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_business_review_notice AFTER UPDATE OF status,review_revision ON business_onboarding
 FOR EACH ROW EXECUTE FUNCTION faji_merchant_review_notice();

CREATE FUNCTION faji_merchant_kyc_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.status=OLD.status THEN RETURN NEW; END IF;
 END IF;
 IF NEW.status IN ('pending','verified','rejected') THEN
  INSERT INTO merchant_notification_events(id,account_subject,kind,title,description,created_at)
  VALUES('kyc-'||gen_random_uuid(),NEW.identity_subject,'account_verification',
    CASE NEW.status WHEN 'pending' THEN 'Account identity: Under review' WHEN 'verified' THEN 'Account identity verified' ELSE 'Account identity verification rejected' END,
    CASE NEW.status WHEN 'pending' THEN 'Your identity documents are under review.' WHEN 'verified' THEN 'Your account identity is verified.' ELSE NEW.rejection_reason END,
    COALESCE(CASE WHEN NEW.status='pending' THEN NEW.submitted_at ELSE NEW.reviewed_at END,now()));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER merchant_kyc_notice AFTER INSERT OR UPDATE OF status ON account_kyc_verifications
 FOR EACH ROW EXECUTE FUNCTION faji_merchant_kyc_notice();

-- Backfill currently available verification information, without inventing historical events.
SELECT faji_merchant_submission_notice(b.id,GREATEST(b.created_at, s.submitted_at, evidence.registration_at,evidence.photo_at))
 FROM business_onboarding b
 LEFT JOIN web_business_submissions s ON s.application_id=b.id
 JOIN LATERAL (
  SELECT min(created_at) FILTER(WHERE document_type IN ('business_registration','business_nin','business_passport','business_drivers_license') AND mime IN ('application/pdf','image/jpeg','image/png')) registration_at,
         min(created_at) FILTER(WHERE document_type='business_photo' AND mime IN ('image/jpeg','image/png')) photo_at
  FROM web_verification_documents WHERE application_id=b.id
 ) evidence ON evidence.registration_at IS NOT NULL AND evidence.photo_at IS NOT NULL;

INSERT INTO merchant_notification_events(id,business_id,kind,title,description,created_at)
 SELECT 'verification-'||id||'-'||review_revision||'-'||status,id,'business_verification',
  CASE WHEN status='approved' THEN 'Business verification approved' ELSE 'Business verification rejected' END,
  CASE WHEN status='approved' THEN 'Your business verification is complete.' ELSE review_reason END,reviewed_at
 FROM business_onboarding WHERE status IN ('approved','rejected') AND reviewed_at IS NOT NULL
 ON CONFLICT(id) DO NOTHING;

INSERT INTO merchant_notification_events(id,account_subject,kind,title,description,created_at)
 SELECT 'kyc-'||gen_random_uuid(),identity_subject,'account_verification',
  CASE status WHEN 'pending' THEN 'Account identity: Under review' WHEN 'verified' THEN 'Account identity verified' ELSE 'Account identity verification rejected' END,
  CASE status WHEN 'pending' THEN 'Your identity documents are under review.' WHEN 'verified' THEN 'Your account identity is verified.' ELSE rejection_reason END,
  COALESCE(CASE WHEN status='pending' THEN submitted_at ELSE reviewed_at END,updated_at)
 FROM account_kyc_verifications WHERE status IN ('pending','verified','rejected');

REVOKE ALL ON FUNCTION faji_merchant_operation_notice(),faji_merchant_submission_notice(uuid,timestamptz),
 faji_merchant_evidence_notice(),faji_merchant_review_notice(),faji_merchant_kyc_notice() FROM PUBLIC;
