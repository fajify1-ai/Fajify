#!/usr/bin/env bash
# GitHub-hosted disposable PostgreSQL only. No production credentials or database URL are consumed.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" = true ]] || { echo 'Hosted disposable runner required'; exit 1; }
name="registration-provider-migration-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
fixture=$(mktemp -d)
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$fixture"' EXIT
# The generator is deliberately guarded to the historical provider release.
# Reconstruct only its pinned migration prefix for this disposable rehearsal.
mkdir -p "$fixture/tooling" "$fixture/packages/database/migrations"
cp tooling/prepare-admin-vps-migration.mjs "$fixture/tooling/"
for file in packages/database/migrations/*.sql; do
  [[ "$(basename "$file")" > 0146_platform_sms_settings.sql ]] && continue
  cp "$file" "$fixture/packages/database/migrations/"
done
cd "$fixture"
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
const dir='packages/database/migrations/';
const files=readdirSync(dir).filter(n=>/^\d{4}_[a-z0-9_]+\.sql$/.test(n)&&n!=='0146_platform_sms_settings.sql').sort();
if(files.length!==83)throw Error('Baseline changed');
console.log('SET ROLE faji_migrator; BEGIN; CREATE TABLE _faji_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());');
for(const n of files){const s=readFileSync(dir+n,'utf8');console.log(s+"\nINSERT INTO _faji_migrations(name,checksum) VALUES ('"+n+"','"+createHash('sha256').update(s).digest('hex')+"');");}
console.log('GRANT USAGE ON SCHEMA public TO faji_runtime; GRANT SELECT,UPDATE (revision,draft_config,active_config,tested_at,last_test_at) ON platform_email_settings TO faji_runtime; COMMIT;');
JS
{ printf 'SET ROLE faji_migrator;\n'; node tooling/prepare-admin-vps-migration.mjs; } | psql_admin -d fajify_staging_local
psql_admin -d fajify_staging_local <<'SQL'
SET ROLE faji_runtime;
INSERT INTO platform_sms_settings(singleton,enabled) VALUES(true,false);
UPDATE platform_sms_settings SET enabled=false WHERE singleton;
SELECT count(*) FROM platform_sms_settings;
DO $$ BEGIN
 IF has_table_privilege(current_user,'platform_sms_settings','DELETE')
 OR has_table_privilege(current_user,'platform_email_settings','UPDATE')
 OR has_table_privilege(current_user,'platform_email_settings','DELETE') THEN RAISE EXCEPTION 'Provider grant boundary incorrect'; END IF;
END $$;
SQL
psql_admin -d fajify_staging_local -Atc 'SELECT count(*) FROM _faji_migrations' | grep -Fx 84
