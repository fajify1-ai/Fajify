import type {Pool} from 'pg';

/** This deployment-only Admin API is compatible with the pre-readiness schema.
 * Refuse a migrated or partially migrated schema rather than silently omitting
 * the stronger staff credential and sales-pause enforcement of the full release. */
export async function requireAdminBaselineSchema(pool:Pick<Pool,'query'>){
 const result=await pool.query<{compatible:boolean}>(`SELECT
  to_regclass('public.admin_staff_invitations') IS NULL AND
  to_regclass('public.admin_staff_password_resets') IS NULL AND
  NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='business_onboarding' AND column_name IN ('admin_suspended','admin_suspension_revision')) AS compatible`);
 if(result.rows[0]?.compatible!==true)throw new Error('Admin compatibility image cannot run against the migrated or partially migrated Admin schema');
}
