import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QRCodeSVG} from 'qrcode.react';
import {chromium} from 'playwright';

// Use a local Next server configured with FAJI_API_URL pointing at this fixture port.
const origin = process.env.FAJI_WEB_TEST_ORIGIN ?? 'http://127.0.0.1:49277';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const upstreamPort = Number(process.env.FAJI_RECEIPT_FIXTURE_PORT ?? 49278);
const suffix = '3a4ff020-f0d8-45ba-beae-1c30fdd4345c';
const path = '/receipts/' + suffix;
const evidenceDir = process.env.FAJI_RECEIPT_EVIDENCE_DIR;
const upstreamReceiptPath = '/api/v1/customer/payments/' + suffix + '/receipt';
const receiptPayload = {
 id: suffix, verified_at: '2026-12-20T21:00:00Z', amount_minor: '250000', currency: 'NGN', payment_mode: 'test',
 content: 'FAJIFY PAYMENT RECEIPT\nSecret synthetic evidence marker must not enter visible UI or QR.',
 filename: 'ignored-old-filename.txt', contentType: 'text/plain',
};
let mode = 'test', requests = 0, failOnce = false;
const upstream = createServer(async (req, res) => {
 const session = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('better-auth.session_token='))?.split('=')[1];
 const json = (status, result) => {
  res.writeHead(status, {'content-type':'application/json'});
  res.end(JSON.stringify(result));
 };
 if (req.url === '/api/auth/sign-in/email' && req.method === 'POST') {
  const parts = [];
  for await (const part of req) parts.push(part);
  const data = JSON.parse(Buffer.concat(parts).toString());
  if (!['receipt-owner@example.test','receipt-mfa-owner@example.test'].includes(data.email) || req.headers['x-faji-auth-audience'] !== 'customer') {
   return json(400, {message: 'Invalid local fixture'});
  }
  if (data.email === 'receipt-mfa-owner@example.test') return json(200, {twoFactorRedirect:true});
  res.setHeader('set-cookie', 'better-auth.session_token=receipt-owner; Path=/; HttpOnly; SameSite=Lax');
  return json(200, {user:{name:'Local receipt fixture'}});
 }
 if (req.url === '/api/auth/two-factor/verify-totp' && req.method === 'POST') {
  const parts = [];
  for await (const part of req) parts.push(part);
  if (JSON.parse(Buffer.concat(parts).toString()).code !== '123456') return json(400, {message:'Invalid local fixture code'});
  res.setHeader('set-cookie', 'better-auth.session_token=receipt-owner; Path=/; HttpOnly; SameSite=Lax');
  return json(200, {user:{name:'Local MFA receipt fixture'}});
 }
 if (req.url === '/api/v1/auth/me') {
  if (!['receipt-owner', 'other-customer'].includes(session)) return json(401, {message:'Sign in'});
  return json(200, {subject:session,roles:[],accountType:'customer'});
 }
 if (req.url === upstreamReceiptPath) {
  requests++;
  if (!session) return json(401, {message:'Sign in'});
  if (session !== 'receipt-owner') return json(404, {message:'Payment receipt not found'});
  if (failOnce) {failOnce = false; return json(503, {message:'Synthetic upstream outage'});}
  return json(200, {data:{...receiptPayload, payment_mode:mode}});
 }
 return json(200, {items:[],nextOffset:null});
});
await new Promise(resolve => upstream.listen(upstreamPort, '127.0.0.1', resolve));
let browser;
try {
 browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',args:['--no-sandbox']});
 const context = await browser.newContext({acceptDownloads:true,viewport:{width:390,height:845}});
 const page = await context.newPage();
 page.setDefaultTimeout(60000);
 page.setDefaultNavigationTimeout(180000);
 const pageErrors = [];
 page.on('pageerror', error => pageErrors.push(error.message));
 await page.goto(origin + path);
 await page.waitForURL(url=>url.pathname==='/login');
 await page.waitForLoadState('networkidle');
 assert.equal(new URL(page.url()).pathname, '/login');
 assert.equal(new URL(page.url()).searchParams.get('returnTo'), path);
 assert.equal(requests, 0);
 assert.equal(await page.locator('.customer-receipt-scan').count(), 0);
 await page.getByLabel('Email address').fill('receipt-owner@example.test');
 await page.getByLabel('Password',{exact:true}).fill('FixturePassword123!');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.waitForURL(origin + path);
 await page.getByRole('heading',{name:'Payment receipt'}).waitFor();
 const scan = page.locator('.customer-receipt-scan svg');
 await page.getByText('Test payment · No real charge',{exact:true}).waitFor();
 await scan.waitFor();
 assert.equal(await page.locator('html').getAttribute('data-dark'), 'false');
 assert.equal(await scan.locator('title').textContent(),'Scan to open receipt');
 const expected = renderToStaticMarkup(createElement(QRCodeSVG,{
  value:origin + path, title:'Scan to open receipt', size:160, level:'M', marginSize:4, bgColor:'#ffffff', fgColor:'#181418',
 }));
 assert.deepEqual(await scan.locator('path').evaluateAll(paths=>paths.map(node=>node.getAttribute('d'))),[...expected.matchAll(/ d="([^"]+)"/g)].map(match=>match[1]));
 assert.doesNotMatch(await page.locator('main').textContent(), /Secret synthetic evidence marker/);
 const beforeDownload = requests;
 const downloading = page.waitForEvent('download');
 await page.getByRole('button',{name:'Download payment receipt',exact:true}).click();
 const download = await downloading;
 assert.equal(download.suggestedFilename(), 'fajify-receipt-' + suffix + '.pdf');
 const chunks = [];
 for await (const chunk of await download.createReadStream()) chunks.push(chunk);
 assert.equal(Buffer.concat(chunks).subarray(0,5).toString(),'%PDF-');
 assert.equal(requests,beforeDownload,'PDF export must reuse the authenticated receipt response');
 if (evidenceDir) {
  await mkdir(evidenceDir,{recursive:true});
  await download.saveAs(join(evidenceDir,'receipt-test.pdf'));
  await scan.screenshot({path:join(evidenceDir,'receipt-qr.png'),scale:'device'});
 }
 for (const theme of ['light','dark']) {
  await page.evaluate(value=>localStorage.setItem('fajify:customer-theme', value),theme);
  await page.reload();
  await page.getByRole('button',{name:'Download payment receipt',exact:true}).waitFor();
  for (const width of [320,390,600,768,1440]) {
   await page.setViewportSize({width,height:845});
   const layout = await page.locator('.customer-receipt-body').evaluate(el=>{
    const [details,scan]=Array.from(el.children).map(node=>node.getBoundingClientRect());
    return {sameRow:Math.abs(details.y-scan.y)<1,overflow:document.documentElement.scrollWidth>innerWidth,
     scanWidth:scan.width, dark:document.documentElement.dataset.dark};
   });
   assert.equal(layout.sameRow,width>=620,`${theme} ${width}: expected responsive layout`);
   assert.equal(layout.overflow,false,`${theme} ${width}: page overflow`);
   assert.ok(layout.scanWidth>=160);
   assert.equal(layout.dark,String(theme==='dark'));
   if (evidenceDir && [390,768,1440].includes(width)) await page.screenshot({path:join(evidenceDir,`${theme}-${width}.png`),fullPage:true});
  }
 }
 mode = 'simulated';
 await page.reload();
 await page.getByText('Simulated payment · No real charge',{exact:true}).waitFor();
 mode = 'live';
 failOnce = true;
 await page.reload();
 await page.getByText('Could not load this receipt.',{exact:true}).waitFor();
 assert.equal(await scan.count(),0);
 await page.getByRole('button',{name:'Try again',exact:true}).click();
 await page.getByText('Verified payment',{exact:true}).waitFor();

 const badPath = await page.goto(origin + '/receipts/invalid-id',{waitUntil:'domcontentloaded'});
 assert.ok([200,404].includes(badPath.status()),'Next may stream its not-found boundary');
 assert.equal(await page.locator('.customer-receipt-scan').count(),0);
 await page.getByText('This page could not be found.',{exact:true}).waitFor();

 const other = await browser.newContext();
 await other.addCookies([{name:'better-auth.session_token',value:'other-customer',url:origin}]);
 const visitor = await other.newPage();
 visitor.setDefaultNavigationTimeout(180000);
 await visitor.goto(origin + path);
 await visitor.getByText('This receipt is unavailable for this account.', {exact:true}).waitFor();
 assert.equal(await visitor.getByRole('button',{name:'Download payment receipt',exact:true}).count(),0);
 assert.equal(await visitor.getByText('₦2,500.00',{exact:true}).count(),0);
 assert.equal(await visitor.locator('.customer-receipt-scan').count(),0);
 const direct = await visitor.request.get(origin+'/api/platform/customer/payments/'+suffix+'/receipt');
 assert.equal(direct.status(),404);
 const mfa = await browser.newPage();
 mfa.setDefaultNavigationTimeout(180000);
 await mfa.goto(origin + path);
 await mfa.waitForURL(url=>url.pathname==='/login');
 await mfa.waitForLoadState('networkidle');
 await mfa.getByLabel('Email address').fill('receipt-mfa-owner@example.test');
 await mfa.getByLabel('Password',{exact:true}).fill('FixturePassword123!');
 await mfa.getByRole('button',{name:'Sign in',exact:true}).click();
 await mfa.getByRole('heading',{name:'Verify your second factor',exact:true}).waitFor();
 await mfa.getByLabel('Verification code').fill('123456');
 await mfa.getByRole('button',{name:'Continue',exact:true}).click();
 await mfa.waitForURL(origin + path);
 await mfa.getByText('Verified payment',{exact:true}).waitFor();
 assert.deepEqual(pageErrors,[]);
 console.log('PASS: UUID receipt sign-in and MFA return, exact same-origin QR, contact-free PDF export, light/dark responsive layouts, payment modes/retry, and wrong-account denial.');
} finally {
 await browser?.close();
 upstream.close();
}
