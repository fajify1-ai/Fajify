#!/usr/bin/env bash
# Hosted runner only: use a disposable DB container, never a configured DB URL.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" = true ]] || { echo 'Hosted disposable runner required'; exit 1; }
name="admin-migration-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" -e POSTGRES_PASSWORD=synthetic-ci-only-password postgis/postgis:16-3.4-alpine >/dev/null
for n in $(seq 1 60); do if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi; sleep 1; done
psql_admin(){ docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres "$@"; }
psql_admin -d postgres <<'SQL'
CREATE ROLE faji_migrator LOGIN;
CREATE ROLE faji_runtime LOGIN;
CREATE DATABASE fajify_staging_local OWNER faji_migrator;
SQL
psql_admin -d fajify_staging_local <<'SQL'
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
SQL
node --input-type=module <<'JS' | psql_admin -d fajify_staging_local
import {readFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';
const dir='packages/database/migrations/',add=new Set(['0138_admin_staff_only_grants.sql','0139_restored_staff_access_grants.sql','0140_admin_staff_invitations.sql','0141_admin_staff_password_resets.sql','0144_business_sales_suspension.sql','0145_platform_email_settings.sql']);
console.log("SET ROLE faji_migrator; BEGIN; CREATE TABLE _faji_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());");
const files=readdirSync(dir).filter(n=>/^\d{4}_[a-z0-9_]+\.sql$/.test(n)&&!add.has(n)).sort();if(files.length!==77)throw Error('Baseline changed');
for(const n of files){const s=readFileSync(dir+n,'utf8');console.log(s+'\nINSERT INTO _faji_migrations(name,checksum) VALUES (\''+n+'\',\''+createHash('sha256').update(s).digest('hex')+'\');');}
console.log('GRANT USAGE ON SCHEMA public TO faji_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON auth_user,auth_account,auth_session TO faji_runtime; GRANT SELECT ON business_onboarding,business_catalogue,business_branches,customer_catalogue TO faji_runtime; COMMIT;');
JS
# Verify the old writer before the additive migration; no real identities.
psql_admin -d fajify_staging_local <<'SQL'
SET ROLE faji_runtime;
INSERT INTO auth_user(id,name,email,account_type) VALUES ('before-customer','Fixture','before-customer@example.invalid','customer');
INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES ('before-customer-credential','before-customer','credential','before-customer','synthetic');
SQL
# The exact operator transaction includes the grants and ledger in the same commit.
{ printf 'SET ROLE faji_migrator;\n'; node tooling/prepare-admin-vps-migration.mjs; } | psql_admin -d fajify_staging_local
# Same old runtime role, no new App deployment or elevated privileges in these statements.
psql_admin -d fajify_staging_local <<'SQL'
SET ROLE faji_runtime;
UPDATE auth_account SET password='synthetic-updated' WHERE id='before-customer-credential';
INSERT INTO auth_user(id,name,email,account_type) VALUES ('after-business','Fixture','after-business@example.invalid','business');
INSERT INTO auth_account(id,account_id,provider_id,user_id,password) VALUES ('after-business-credential','after-business','credential','after-business','synthetic');
INSERT INTO auth_session(id,token,user_id,expires_at) VALUES ('after-business-session','synthetic-token','after-business',now()+interval '1 hour');
SELECT count(*) FROM customer_catalogue;
DO $$ BEGIN IF NOT has_table_privilege(current_user,'admin_staff_password_resets','SELECT') OR has_table_privilege(current_user,'admin_staff_password_resets','UPDATE') THEN RAISE EXCEPTION 'Runtime grant boundary incorrect'; END IF; IF NOT has_column_privilege(current_user,'platform_email_settings','draft_config','UPDATE') OR has_table_privilege(current_user,'platform_email_settings','UPDATE') OR has_table_privilege(current_user,'platform_email_settings','DELETE') THEN RAISE EXCEPTION 'Email settings grant boundary incorrect'; END IF; END $$;
SQL
psql_admin -d fajify_staging_local -Atc 'SELECT count(*) FROM _faji_migrations' | grep -Fx 83
