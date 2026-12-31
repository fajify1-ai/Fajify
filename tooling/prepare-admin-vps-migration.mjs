// Emit the exact additive provider-settings transaction for this scoped release.
// Never execute from this generator. The operator must verify the target and ledger first.
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../packages/database/migrations/',import.meta.url));
const name='0146_platform_sms_settings.sql';
const files=readdirSync(root).filter(n=>/^\d{4}_[a-z0-9_]+\.sql$/.test(n)).sort().map(name=>{
 const sql=readFileSync(root+name,'utf8');return {name,sql,checksum:createHash('sha256').update(sql).digest('hex')};
});
const prior=files.filter(f=>f.name!==name),next=files.find(f=>f.name===name);
if(prior.length!==83||files.length!==84||!next||files.at(-1)?.name!==name)throw Error('Unexpected provider release migration chain');
const tuple=f=>`('${f.name}','${f.checksum}')`;
console.log(`BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SELECT pg_advisory_xact_lock(479102,1);
DO $$ BEGIN
 IF current_database()<>'fajify_staging_local' OR current_user<>'faji_migrator' THEN RAISE EXCEPTION 'Unexpected provider rollout target or migration role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='faji_runtime') THEN RAISE EXCEPTION 'Missing expected existing runtime role'; END IF;
 IF (SELECT count(*) FROM public._faji_migrations)<>83 OR EXISTS (
  SELECT * FROM (VALUES ${prior.map(tuple).join(',\n')}) AS expected(name,checksum)
  EXCEPT SELECT name,checksum FROM public._faji_migrations
 ) THEN RAISE EXCEPTION 'Existing migration ledger differs from exact approved baseline'; END IF;
 IF to_regclass('public.platform_sms_settings') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected preexisting SMS settings table'; END IF;
 IF NOT has_column_privilege('faji_runtime','public.platform_email_settings','draft_config','UPDATE')
 OR has_table_privilege('faji_runtime','public.platform_email_settings','UPDATE')
 OR has_table_privilege('faji_runtime','public.platform_email_settings','DELETE') THEN RAISE EXCEPTION 'Existing email-settings grant boundary differs'; END IF;
END $$;

-- ${next.name}
${next.sql}
INSERT INTO public._faji_migrations(name,checksum) VALUES ${tuple(next)};
GRANT SELECT,INSERT,UPDATE ON public.platform_sms_settings TO faji_runtime;
DO $$ BEGIN
 IF (SELECT count(*) FROM public._faji_migrations)<>84
 OR NOT has_table_privilege('faji_runtime','public.platform_sms_settings','SELECT')
 OR NOT has_table_privilege('faji_runtime','public.platform_sms_settings','INSERT')
 OR NOT has_table_privilege('faji_runtime','public.platform_sms_settings','UPDATE')
 OR has_table_privilege('faji_runtime','public.platform_sms_settings','DELETE')
 OR EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.oid='public.platform_sms_settings'::regclass AND a.grantee=0) THEN RAISE EXCEPTION 'Provider migration commit checks failed'; END IF;
END $$;
COMMIT;`);
