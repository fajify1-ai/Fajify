#!/usr/bin/env bash
# Run only on disposable CI runner, using local synthetic API and HTTPS.
set -euo pipefail
app="${1:?business_web, customer_web, ticket_web or admin_web}"
image="${2:?local tested image}"
case "$app" in business_web|customer_web|ticket_web|admin_web) ;; *) exit 2;; esac
tmp="$(mktemp -d)"
container="faji-standalone-${app//_/-}-$$"
proxy_pid=""
cleanup(){ docker rm -f "$container" >/dev/null 2>&1 || true; if [ -n "$proxy_pid" ]; then kill "$proxy_pid" 2>/dev/null || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 1 -keyout "$tmp/key.pem" -out "$tmp/cert.pem" -subj '/CN=127.0.0.1' -addext 'subjectAltName=IP:127.0.0.1' >/dev/null 2>&1
cat > "$tmp/proxy.cjs" <<'JS'
const https=require('node:https'),http=require('node:http'),fs=require('node:fs');
https.createServer({key:fs.readFileSync(process.argv[2]),cert:fs.readFileSync(process.argv[3])},(req,res)=>{
 const forward=http.request({hostname:'127.0.0.1',port:3219,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}},up=>{res.writeHead(up.statusCode,up.headers);up.pipe(res)});
 forward.on('error',()=>{res.statusCode=502;res.end()});req.pipe(forward);
}).listen(3220,'127.0.0.1');
JS
node "$tmp/proxy.cjs" "$tmp/key.pem" "$tmp/cert.pem" &
proxy_pid=$!
export NODE_EXTRA_CA_CERTS="$tmp/cert.pem"
origin=https://127.0.0.1:3220
boot(){
 local api_port="$1"
 docker rm -f "$container" >/dev/null 2>&1 || true
 docker run -d --rm --network host --name "$container" -e HOSTNAME=127.0.0.1 -e PORT=3219 -e FAJI_WEB_ORIGIN="$origin" -e FAJI_API_URL="http://127.0.0.1:$api_port" -e FAJI_ALLOW_INTERNAL_HTTP=true -e FAJI_BUSINESS_REGISTRATION_V2=true "$image" >/dev/null
 for i in $(seq 1 60);do if curl --cacert "$tmp/cert.pem" -fsS "$origin/" -o /dev/null;then return;fi;sleep 1;done
 docker logs "$container";return 1
}
export CHROMIUM_PATH="$(command -v google-chrome || command -v chromium || true)"
if [ -z "$CHROMIUM_PATH" ]; then
 playwright_app="$app"
 if [ "$app" = admin_web ]; then playwright_app=customer_web; fi
 pnpm --filter "./apps/$playwright_app" exec playwright install --with-deps chromium
 export CHROMIUM_PATH="$(pnpm --filter "./apps/$playwright_app" exec node -p 'require("playwright").chromium.executablePath()')"
fi
if [ "$app" = business_web ];then
 # Exercise the ticketing release gates first; retain the complete onboarding and role matrix below.
 boot 4198
 EVENT_TEST_ORIGIN="$origin" EVENT_TEST_API_PORT=4198 node apps/business_web/test/ticket-history.browser.mjs
 TICKET_STORE_WEB_ORIGIN="$origin" TICKET_STORE_API_PORT=4198 node apps/business_web/test/ticket-store-link.browser.mjs
 boot 4197
 EVENT_SCANNER_WEB_ORIGIN="$origin" EVENT_SCANNER_API_PORT=4197 node apps/business_web/test/event-scanner.browser.mjs
 boot 4191
 STANDALONE_TEST_ORIGIN="$origin" node apps/business_web/test/standalone-routes.browser.mjs
 REGISTRATION_TEST_ORIGIN="$origin" node apps/business_web/test/registration-connected.browser.mjs
 REGISTRATION_TEST_ORIGIN="$origin" REGISTRATION_KIND=tickets node apps/business_web/test/registration-connected.browser.mjs
 REGISTRATION_TEST_ORIGIN="$origin" REGISTRATION_KIND=tickets REGISTRATION_FIXED=false REGISTRATION_DEFER_LOCATION=true REGISTRATION_FAST=true node apps/business_web/test/registration-connected.browser.mjs
 REGISTRATION_TEST_ORIGIN="$origin" REGISTRATION_DEFER_LOCATION=true REGISTRATION_FAST=true node apps/business_web/test/registration-connected.browser.mjs
 boot 4198
 RECOVERY_TEST_ORIGIN="$origin" node apps/business_web/test/recovery-connected.browser.mjs
 DOOR_WEB_ORIGIN="$origin" DOOR_API_PORT=4198 node apps/business_web/test/event-door-staff.browser.mjs
 DOOR_WEB_ORIGIN="$origin" DOOR_API_PORT=4198 node apps/business_web/test/custom-roles.browser.mjs
 FINANCE_REPORT_WEB_ORIGIN="$origin" FINANCE_REPORT_API_PORT=4198 node apps/business_web/test/finance-report.browser.mjs

elif [ "$app" = ticket_web ];then
 boot 4191
 FAJI_TICKET_TEST_ORIGIN="$origin" FAJI_TICKET_FIXTURE_API_PORT=4191 FAJI_TICKET_TEST_OUTPUT="$tmp/ticket-qa" node apps/ticket_web/test/storefront.browser.mjs
elif [ "$app" = admin_web ];then
 boot 4191
 ADMIN_TEST_ORIGIN="$origin" ADMIN_TEST_API_PORT=4191 node tooling/admin-performance-browser.mjs
else
 boot 4191
 # No authenticated or provider requests; validate fixed external navigation and auth audience.
 node --input-type=module - "$origin" <<'JS'
import assert from 'node:assert/strict';const base=process.argv[2];
for(const path of ['/business','/business/login','/business/register','/business/dashboard']){
 const r=await fetch(base+path,{redirect:'manual'});assert.equal(r.status,307,path);
 assert.equal(new URL(r.headers.get('location')).origin,'https://business.fajify.com');
}
const r=await fetch(base+'/api/platform/businesses/example/finance',{redirect:'manual'});assert.equal(r.status,404);
const wrong=await fetch(base+'/api/auth/sign-in/email',{method:'POST',headers:{origin:base,'x-faji-auth-audience':'business','content-type':'application/json'},body:'{}'});assert.equal(wrong.status,400);
console.log('Customer standalone host and audience isolation accepted');
JS
fi
