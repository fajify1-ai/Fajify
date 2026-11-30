-- Customer and Business identities are mutually exclusive. Accounts with
-- conflicting or insufficient historical evidence remain unclassified.
ALTER TABLE auth_user ADD COLUMN account_type varchar(16)
 CHECK(account_type IN ('customer','business','admin'));
ALTER TABLE account_access ADD COLUMN account_type varchar(16)
 CHECK(account_type IN ('customer','business','admin'));

WITH evidence AS (
 SELECT u.id,
  EXISTS(SELECT 1 FROM application_roles r WHERE r.identity_subject=u.id AND r.role='platform-admin') AS is_admin,
  (EXISTS(SELECT 1 FROM business_onboarding b WHERE b.applicant_subject=u.id)
   OR EXISTS(SELECT 1 FROM resource_memberships m WHERE m.identity_subject=u.id AND m.resource_type='business' AND m.active)
   OR EXISTS(SELECT 1 FROM application_roles r WHERE r.identity_subject=u.id AND r.role='merchant')) AS has_business,
  (EXISTS(SELECT 1 FROM business_orders x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM business_reservations x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_wishlist x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_reviews x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_notifications x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_support_cases x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_plans x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_plan_evaluations x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_plan_feedback x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM ride_requests x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM ride_fare_quotes x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM web_carts x WHERE x.subject=u.id)
   OR EXISTS(SELECT 1 FROM web_customer_events x WHERE x.subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_support_notifications x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM customer_booking_ride_links x WHERE x.customer_subject=u.id)
   OR EXISTS(SELECT 1 FROM paid_holds x WHERE x.customer_subject=u.id)) AS has_customer
 FROM auth_user u
)
UPDATE auth_user u SET account_type=CASE
 WHEN e.is_admin THEN 'admin'
 WHEN e.has_business AND NOT e.has_customer THEN 'business'
 WHEN e.has_customer AND NOT e.has_business THEN 'customer'
 ELSE NULL
 END
FROM evidence e WHERE e.id=u.id;

UPDATE account_access a SET account_type=u.account_type
FROM auth_user u WHERE u.id=a.identity_subject;

DELETE FROM application_roles r USING auth_user u
WHERE r.identity_subject=u.id AND r.role IN ('customer','merchant')
 AND (u.account_type IS NULL OR u.account_type='admin'
  OR (u.account_type='customer' AND r.role='merchant')
  OR (u.account_type='business' AND r.role='customer'));
INSERT INTO application_roles(identity_subject,role)
 SELECT id,CASE account_type WHEN 'business' THEN 'merchant' ELSE 'customer' END
 FROM auth_user WHERE account_type IN ('customer','business')
 ON CONFLICT(identity_subject,role) DO NOTHING;

CREATE FUNCTION prevent_account_type_reassignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.account_type IS DISTINCT FROM OLD.account_type AND current_user=session_user THEN
  RAISE EXCEPTION 'Account type is immutable';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER auth_user_account_type_immutable
 BEFORE UPDATE OF account_type ON auth_user
 FOR EACH ROW EXECUTE FUNCTION prevent_account_type_reassignment();
CREATE TRIGGER account_access_type_immutable
 BEFORE UPDATE OF account_type ON account_access
 FOR EACH ROW EXECUTE FUNCTION prevent_account_type_reassignment();
REVOKE ALL ON FUNCTION prevent_account_type_reassignment() FROM PUBLIC;

CREATE OR REPLACE FUNCTION provision_auth_customer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.account_type IS NULL OR NEW.account_type NOT IN ('customer','business','admin') THEN
  RAISE EXCEPTION 'A valid account type is required';
 END IF;
 IF EXISTS(SELECT 1 FROM user_profiles WHERE identity_subject=NEW.id) THEN RAISE EXCEPTION 'Identity collision'; END IF;
 INSERT INTO user_profiles(identity_subject,display_name,suspended,phone_number,date_of_birth,home_address,terms_accepted_at)
 VALUES(NEW.id,NEW.name,false,NEW.registration_phone,NULLIF(NEW.date_of_birth,'')::date,NEW.home_address,CASE WHEN NEW.terms_accepted THEN now() END);
 INSERT INTO account_access(identity_subject,suspended,account_type) VALUES(NEW.id,false,NEW.account_type);
 IF NEW.account_type IN ('customer','business') THEN
  INSERT INTO application_roles(identity_subject,role)
  VALUES(NEW.id,CASE NEW.account_type WHEN 'business' THEN 'merchant' ELSE 'customer' END);
 END IF;
 RETURN NEW;
END
$$;
REVOKE EXECUTE ON FUNCTION provision_auth_customer() FROM PUBLIC;

CREATE FUNCTION resolve_unclassified_account_type(p_actor text,p_subject text,p_type text,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE current_type text;
BEGIN
 IF p_actor IS NULL OR length(btrim(p_actor))=0 OR p_actor=p_subject
  OR p_type IS NULL
  OR p_type NOT IN ('customer','business')
  OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 8 AND 500
 THEN RAISE EXCEPTION 'Invalid account type resolution'; END IF;
 SELECT account_type INTO current_type FROM account_access WHERE identity_subject=p_subject FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
 IF current_type=p_type THEN RETURN false; END IF;
 IF current_type IS NOT NULL THEN RAISE EXCEPTION 'Account already classified'; END IF;
 UPDATE auth_user SET account_type=p_type WHERE id=p_subject AND account_type IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account classification changed'; END IF;
 UPDATE account_access SET account_type=p_type,revoked_after=now(),updated_at=now() WHERE identity_subject=p_subject;
 DELETE FROM application_roles WHERE identity_subject=p_subject AND role IN ('customer','merchant');
 INSERT INTO application_roles(identity_subject,role)
 VALUES(p_subject,CASE p_type WHEN 'business' THEN 'merchant' ELSE 'customer' END);
 DELETE FROM auth_session WHERE user_id=p_subject;
 INSERT INTO identity_security_events(actor_subject,event_type,details)
 VALUES(p_actor,'account_type_resolved',p_subject||':'||p_type);
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION resolve_unclassified_account_type(text,text,text,text) FROM PUBLIC;
