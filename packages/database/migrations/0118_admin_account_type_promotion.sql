-- Preserve immutable account types for ordinary users. Only a verified
-- platform owner using the audited admin access command can promote a dormant
-- Customer/Business account; revoke existing sessions on that transition.
-- Never rewrite an already-applied migration (0115).
CREATE OR REPLACE FUNCTION faji_admin_set_access(
 p_actor_subject varchar,
 p_target_subject varchar,
 p_is_admin boolean,
 p_scopes varchar[],
 p_reason varchar
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
 actor_valid boolean;
 target_valid boolean;
 existing_admin boolean;
 existing_scopes varchar[];
 current_account_type varchar(16);
 changed boolean;
BEGIN
 IF p_actor_subject IS NULL OR length(btrim(p_actor_subject)) NOT BETWEEN 1 AND 255
    OR p_target_subject IS NULL OR length(btrim(p_target_subject)) NOT BETWEEN 1 AND 255
    OR p_actor_subject = p_target_subject
    OR p_is_admin IS NULL
    OR p_scopes IS NULL
    OR cardinality(p_scopes) > 15
    OR cardinality(p_scopes) <> (SELECT count(DISTINCT scope) FROM unnest(p_scopes) AS scopes(scope))
    OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 8 AND 500
 THEN
   RAISE EXCEPTION 'Invalid platform administrator access command';
 END IF;

 IF EXISTS (
   SELECT 1 FROM unnest(p_scopes) AS requested(scope)
   WHERE requested.scope NOT IN (
     'operations.read','audit.read','governance.read','governance.write','identity.write',
     'finance.read','finance.write','support.read','support.write','integrations.read',
     'reports.read','monitoring.read','incidents.write','waitlist.read','business_waitlist.read'
   )
 ) OR (NOT p_is_admin AND cardinality(p_scopes) <> 0) THEN
   RAISE EXCEPTION 'Invalid platform administrator scope set';
 END IF;

 SELECT EXISTS (
   SELECT 1 FROM auth_user u
   JOIN platform_admin_owner owner ON owner.singleton=true AND owner.identity_subject=u.id
   JOIN application_roles r ON r.identity_subject=u.id AND r.role='platform-admin'
   JOIN account_access a ON a.identity_subject=u.id AND a.suspended=false AND a.revoked_after IS NULL
   JOIN user_profiles p ON p.identity_subject=u.id AND p.suspended=false
   WHERE u.id=p_actor_subject AND u.email_verified=true
 ) INTO actor_valid;
 IF NOT actor_valid THEN
   RAISE EXCEPTION 'Active verified platform administrator actor required';
 END IF;

 SELECT EXISTS (
   SELECT 1 FROM auth_user u
   JOIN account_access a ON a.identity_subject=u.id
   JOIN user_profiles p ON p.identity_subject=u.id
   WHERE u.id=p_target_subject
     AND u.email_verified=true
     AND a.suspended=false
     AND a.revoked_after IS NULL
     AND p.suspended=false
 ) INTO target_valid;
 IF p_is_admin AND NOT target_valid THEN
   RAISE EXCEPTION 'Target must be a verified, active account';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM auth_user WHERE id=p_target_subject) THEN
   RAISE EXCEPTION 'Target account not found';
 END IF;

 SELECT a.account_type INTO current_account_type
 FROM account_access a WHERE a.identity_subject=p_target_subject FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Target account not found'; END IF;
 IF p_is_admin AND current_account_type IS DISTINCT FROM 'admin' THEN
   -- Admin promotion is an explicitly audited owner-only exception.
   -- Prevent an account with existing business/customer activity from being repurposed.
   IF EXISTS (SELECT 1 FROM business_onboarding WHERE applicant_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM resource_memberships WHERE identity_subject=p_target_subject AND active)
      OR EXISTS (SELECT 1 FROM business_orders WHERE customer_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM business_reservations WHERE customer_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM customer_wishlist WHERE customer_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM customer_reviews WHERE customer_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM customer_plans WHERE customer_subject=p_target_subject)
      OR EXISTS (SELECT 1 FROM ride_requests WHERE customer_subject=p_target_subject)
   THEN RAISE EXCEPTION 'Account with existing Customer or Business activity cannot become administrator'; END IF;
 END IF;
 SELECT EXISTS (
   SELECT 1 FROM application_roles WHERE identity_subject=p_target_subject AND role='platform-admin'
 ) INTO existing_admin;
 SELECT coalesce(array_agg(scope ORDER BY scope),ARRAY[]::varchar[])
 INTO existing_scopes
 FROM admin_scope_grants
 WHERE identity_subject=p_target_subject AND active=true;

 changed := (p_is_admin AND current_account_type IS DISTINCT FROM 'admin')
   OR existing_admin IS DISTINCT FROM p_is_admin
   OR existing_scopes IS DISTINCT FROM (SELECT coalesce(array_agg(scope ORDER BY scope),ARRAY[]::varchar[]) FROM unnest(p_scopes) AS requested(scope));

 IF p_is_admin THEN
   IF current_account_type IS DISTINCT FROM 'admin' THEN
     UPDATE auth_user SET account_type='admin' WHERE id=p_target_subject;
     UPDATE account_access SET account_type='admin',revoked_after=now(),updated_at=now()
       WHERE identity_subject=p_target_subject;
     DELETE FROM application_roles WHERE identity_subject=p_target_subject AND role IN ('customer','merchant');
     DELETE FROM auth_session WHERE user_id=p_target_subject;
     INSERT INTO identity_security_events(actor_subject,event_type,details)
       VALUES(p_actor_subject,'admin_account_type_promoted',p_target_subject);
   END IF;
   INSERT INTO application_roles(identity_subject,role)
   VALUES(p_target_subject,'platform-admin')
   ON CONFLICT(identity_subject,role) DO NOTHING;

   UPDATE admin_scope_grants
   SET active=false,granted_by=p_actor_subject,granted_at=now()
   WHERE identity_subject=p_target_subject
     AND active=true
     AND scope <> ALL(p_scopes);

   INSERT INTO admin_scope_grants(identity_subject,scope,granted_by)
   SELECT p_target_subject,requested.scope,p_actor_subject
   FROM unnest(p_scopes) AS requested(scope)
   ON CONFLICT(identity_subject,scope)
   DO UPDATE SET active=true,granted_by=EXCLUDED.granted_by,granted_at=now()
   WHERE admin_scope_grants.active=false;
 ELSE
   UPDATE admin_scope_grants
   SET active=false,granted_by=p_actor_subject,granted_at=now()
   WHERE identity_subject=p_target_subject AND active=true;
   DELETE FROM application_roles
   WHERE identity_subject=p_target_subject AND role='platform-admin';
 END IF;

 RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION faji_admin_set_access(varchar,varchar,boolean,varchar[],varchar) FROM PUBLIC;
