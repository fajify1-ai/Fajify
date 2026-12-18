-- Run as owner, replacing faji_runtime with the deployment runtime role.
GRANT SELECT,INSERT,UPDATE,DELETE ON auth_user,auth_session,auth_account,auth_verification,auth_rate_limit,auth_two_factor TO faji_runtime;
GRANT SELECT ON application_roles,admin_staff_password_resets TO faji_runtime;
GRANT SELECT,INSERT,UPDATE ON auth_sms_budgets TO faji_runtime;

GRANT EXECUTE ON FUNCTION resolve_unclassified_account_type(text,text,text,text) TO faji_runtime;
