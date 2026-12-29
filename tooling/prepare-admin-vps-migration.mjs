// Emit, never execute, an exact Phase 2 migration transaction for the existing Fajify VPS.
// Run only by an authorized operator against the verified, backed-up target as faji_migrator.
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../packages/database/migrations/',import.meta.url));
const additions=new Set(['0138_admin_staff_only_grants.sql','0139_restored_staff_access_grants.sql','0140_admin_staff_invitations.sql','0141_admin_staff_password_resets.sql','0144_business_sales_suspension.sql','0145_platform_email_settings.sql']);
const source=readdirSync(root).filter(n=>/^\d{4}_[a-z0-9_]+\.sql$/.test(n)).sort().map(name=>{
 const sql=readFileSync(root+name,'utf8');return {name,sql,checksum:createHash('sha256').update(sql).digest('hex')};
});
const prior=source.filter(f=>!additions.has(f.name)),next=source.filter(f=>additions.has(f.name));
if(prior.length!==77||next.length!==6)throw new Error('Unexpected migration chain');
const tuple=f=>`('${f.name}','${f.checksum}')`;
console.log(`BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SELECT pg_advisory_xact_lock(479102,1);
DO $$ BEGIN
 IF current_database()<>'fajify_staging_local' OR current_user<>'faji_migrator' THEN RAISE EXCEPTION 'Unexpected Admin rollout target or migration role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='faji_runtime') THEN RAISE EXCEPTION 'Missing expected existing runtime role'; END IF;
 IF (SELECT count(*) FROM public._faji_migrations)<>77 OR EXISTS (
   SELECT * FROM (VALUES ${prior.map(tuple).join(',\n')}) AS expected(name,checksum)
   EXCEPT SELECT name,checksum FROM public._faji_migrations
 ) THEN RAISE EXCEPTION 'Existing migration ledger differs from exact approved baseline'; END IF;
 IF NOT has_table_privilege('faji_runtime','public.business_onboarding','SELECT') THEN RAISE EXCEPTION 'Existing discovery reader lacks new view dependency'; END IF;
END $$;`);
for(const f of next){
 console.log(`\n-- ${f.name}\n${f.sql}\nINSERT INTO public._faji_migrations(name,checksum) VALUES ${tuple(f)};`);
}
// These named-column grants match the candidate’s grant scripts. Crucially, old
// credential writers can see the reset table at the same commit as the new trigger.
console.log(`GRANT SELECT,INSERT,UPDATE (revoked_at,accepted_at) ON public.admin_staff_invitations TO faji_runtime;
GRANT SELECT,INSERT,UPDATE (superseded_at,completed_at) ON public.admin_staff_password_resets TO faji_runtime;
GRANT SELECT,UPDATE (revision,draft_config,active_config,tested_at,last_test_at) ON public.platform_email_settings TO faji_runtime;
GRANT EXECUTE ON FUNCTION public.faji_admin_set_access(varchar,varchar,boolean,varchar[],varchar) TO faji_runtime;
DO $$ BEGIN
 IF (SELECT count(*) FROM public._faji_migrations)<>83 OR NOT has_table_privilege('faji_runtime','public.admin_staff_password_resets','SELECT') THEN RAISE EXCEPTION 'Migration commit checks failed'; END IF;
END $$;
COMMIT;`);
