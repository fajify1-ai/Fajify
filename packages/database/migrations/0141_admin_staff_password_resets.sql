CREATE TABLE admin_staff_password_resets (
 id uuid PRIMARY KEY,
 staff_subject varchar(255) NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
 origin varchar(255) NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours'),
 superseded_at timestamptz,
 completed_at timestamptz,
 CHECK (superseded_at IS NULL OR completed_at IS NULL)
);

-- An expired link still requires password replacement until the Head Administrator reissues it.
CREATE UNIQUE INDEX admin_staff_password_resets_one_pending
 ON admin_staff_password_resets(staff_subject) WHERE superseded_at IS NULL AND completed_at IS NULL;

CREATE FUNCTION faji_guard_pending_staff_credential() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.provider_id='credential' AND EXISTS(
  SELECT 1 FROM admin_staff_password_resets
  WHERE staff_subject=NEW.user_id AND superseded_at IS NULL AND completed_at IS NULL
 ) THEN
  RAISE EXCEPTION 'Staff password replacement is required';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER faji_guard_pending_staff_credential
 BEFORE INSERT OR UPDATE OF password ON auth_account FOR EACH ROW
 EXECUTE FUNCTION faji_guard_pending_staff_credential();

CREATE FUNCTION faji_guard_pending_staff_session() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 -- Serialize staff session creation with reset issuance and completion.
 PERFORM 1 FROM auth_user WHERE id=NEW.user_id AND account_type='admin' FOR KEY SHARE;
 IF FOUND AND EXISTS(
  SELECT 1 FROM admin_staff_password_resets
  WHERE staff_subject=NEW.user_id AND superseded_at IS NULL AND completed_at IS NULL
 ) THEN
  RAISE EXCEPTION 'Staff password replacement is required';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER faji_guard_pending_staff_session BEFORE INSERT ON auth_session FOR EACH ROW
 EXECUTE FUNCTION faji_guard_pending_staff_session();

REVOKE ALL ON admin_staff_password_resets FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION faji_guard_pending_staff_credential(),faji_guard_pending_staff_session() FROM PUBLIC;
