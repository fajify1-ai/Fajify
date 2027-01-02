#!/usr/bin/env bash
# Hosted-only disposable fixtures. No AWS credentials or external mail recipients.
set -Eeuo pipefail
[[ "${GITHUB_ACTIONS:-}" = true ]] || { echo 'Hosted runner only'; exit 1; }
name="phase2-db-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
mail="phase2-mail-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
trap 'docker rm -f "$name" "$mail" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" -e POSTGRES_PASSWORD=synthetic-ci-only-password -p 127.0.0.1::5432 postgis/postgis:16-3.4-alpine >/dev/null
docker run -d --name "$mail" -p 127.0.0.1::1025 -p 127.0.0.1::8025 axllent/mailpit:v1.27 >/dev/null
for n in $(seq 1 60); do if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi; sleep 1; done
pg_port="$(docker port "$name" 5432/tcp | cut -d: -f2)"
smtp_port="$(docker port "$mail" 1025/tcp | cut -d: -f2)"
mail_port="$(docker port "$mail" 8025/tcp | cut -d: -f2)"
export SMTP_URL="smtp://127.0.0.1:$smtp_port"
export FAJI_TEST_MAILPIT_URL="http://127.0.0.1:$mail_port"
for n in $(seq 1 60); do if curl -fsS "$FAJI_TEST_MAILPIT_URL/api/v1/messages" >/dev/null; then break; fi; sleep 1; done
psql_admin(){ docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres "$@"; }
psql_admin -d postgres <<'SQL'
CREATE ROLE phase2_migrator LOGIN PASSWORD 'synthetic-migrator-password';
CREATE ROLE phase2_runtime LOGIN PASSWORD 'synthetic-runtime-password';
SQL
export NODE_ENV=test FAJI_RIDE_STORAGE_ENABLED=false FAJI_BACKGROUND_JOBS_ENABLED=false FAJI_REGISTRATION_ENABLED=true FAJI_EMAIL_DELIVERY_ENABLED=true
export BETTER_AUTH_URL=http://127.0.0.1:3001 BETTER_AUTH_SECRET=disposable-test-secret-over-thirty-two-characters FAJI_WEB_ORIGINS=http://127.0.0.1:3002
export REDIS_URL=redis://127.0.0.1:1 AUTH_EMAIL_FROM='Fajify Fixture <auth@fixture.test>'
expected_migrations=$(find packages/database/migrations -maxdepth 1 -name '*.sql' | wc -l)
for suite in managed staff security directory staff_status business_suspension; do
 export FAJI_DISPOSABLE_DATABASE="fajify_m8_test_phase2_$suite"
 psql_admin -d postgres -v db="$FAJI_DISPOSABLE_DATABASE" <<'SQL'
CREATE DATABASE :"db" OWNER phase2_migrator;
COMMENT ON DATABASE :"db" IS 'fajify:m8:disposable';
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO phase2_runtime;
SQL
 psql_admin -d "$FAJI_DISPOSABLE_DATABASE" <<'SQL'
CREATE EXTENSION postgis;
CREATE EXTENSION pg_trgm;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
 export FAJI_DATABASE_URL="postgresql://phase2_migrator:synthetic-migrator-password@127.0.0.1:$pg_port/$FAJI_DISPOSABLE_DATABASE"
 export FAJI_RUNTIME_DATABASE_URL="postgresql://phase2_runtime:synthetic-runtime-password@127.0.0.1:$pg_port/$FAJI_DISPOSABLE_DATABASE"
 pnpm --filter @faji/database migrate
 pnpm --filter @faji/database migrate
 pnpm --filter @faji/database exec tsx scripts/grant-m7-runtime.ts
 # Match the existing 0146 provider migration grant on the disposable role.
 psql_admin -d "$FAJI_DISPOSABLE_DATABASE" -c "GRANT SELECT,INSERT,UPDATE ON platform_sms_settings TO phase2_runtime"
 psql_admin -d "$FAJI_DISPOSABLE_DATABASE" -Atc 'SELECT count(*) FROM _faji_migrations' | grep -Fx "$expected_migrations"
 case "$suite" in
 managed) pnpm --filter @faji/api exec tsx --test test/admin-email-settings-acceptance.ts ;;
 staff) pnpm --filter @faji/api exec tsx --test test/admin-invitations-acceptance.ts ;;
 security) pnpm --filter @faji/api exec tsx --test test/auth-security-acceptance.ts ;;
 directory) pnpm --filter @faji/api exec tsx --test test/admin-directory-acceptance.ts ;;
 staff_status) pnpm --filter @faji/api exec tsx --test test/admin-staff-status-acceptance.ts ;;
 business_suspension) pnpm --filter @faji/api exec tsx --test test/admin-business-suspension-acceptance.ts ;;
 esac
done
