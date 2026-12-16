// Run against a local production build with FAJI_API_URL=http://127.0.0.1:4188.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const origin = 'http://127.0.0.1:3003';
const output = process.env.WEB_EVIDENCE_DIR;
if (output) await mkdir(output, { recursive: true });
let count = 1,
  locations = 1,
  role = 'owner';
const names = ['Shiro Lagos', 'Shiro Market', 'Shiro Beauty'];
const statuses = ['approved', 'approved', 'pending'];
const memberships = () =>
  names.slice(0, count).map((name, i) => ({
    resourceId: 'biz' + i,
    role,
    status: statuses[i],
    resourceType: 'business',
  }));
let uploads = 0;
const api = createServer((req, res) => {
  const path = req.url.split('?')[0],
    i = Number(path.match(/biz(\d)/)?.[1] ?? 0);
  const id = 'biz' + i;
  let body = [];
  if (path.endsWith('/auth/me'))
    body = {
      accountType: 'business',
      subject: 'demo',
      memberships: memberships(),
      roles: [],
    };
  if (path.endsWith('/workspace'))
    body = { id, display_name: names[i], status: statuses[i] };
  if (path.endsWith('/branches/located')) { locations++; body={id:id+'1'}; }
  if (path.endsWith('/branches')) {
    body = ['Victoria Island', 'Lekki']
      .slice(0, i === 0 ? locations : i === 1 ? 1 : 0)
      .map((name, n) => ({
        id: id + n,
        name,
        business_id: id,
        active: true,
        address: name + ', Lagos',
      }));
    if (req.method === 'POST') {
      locations++;
      body = { id: id + '1' };
    }
  }
  if (path.endsWith('/location'))
    body = { approved: {}, proposal: null, history: [] };
  if (path.endsWith('/overview'))
    body = {
      branches: locations,
      orders: 2,
      reservations: 3,
      catalogue_items: 4,
      fulfilled_order_total_minor: '14000000',
      health_score: 91,
      review_count: 27,
      customer_rating: 4.8,
    };
  if (path.endsWith('/finance'))
    body = {
      payableMinor: '32000000',
      recoveryDebtMinor: '0',
      payments: [],
      batches: [],
    };
  if (path.endsWith('/availability')) body = [{ id: 'fixture-slot', catalogue_id: 'fixture-service', starts_at: new Date(Date.now()+86400000).toISOString(), ends_at: new Date(Date.now()+90000000).toISOString(), active: true, capacity: 12, reserved: 8 }];
  if (path.endsWith('/onboarding') && req.method === 'POST') {
    count = 2;
    statuses[1] = 'pending';
    body = { id: 'biz1' };
  }
  if (path.endsWith('/biz1/verification-documents') && req.method === 'POST') {
    uploads++;
    body = { data: {} };
  }
  if (path.endsWith('/draft/current'))
    body = {
      data: {
        data: {
          step: 6,
          businessName: 'Shiro Market',
          fields: JSON.stringify({
            category: 'restaurant',
            services: ['reservations'],
            scale: 'small',
            fullName: 'Example Owner',
            email: 'owner@example.test',
            phone: '+2348012345678',
            bizAddr: 'Lagos',
            city: 'Lagos',
            lga: 'Lekki',
            latitude: 6.45,
            longitude: 3.35,
            idType: 'business_registration',
          }),
        },
        revision: 0,
      },
    };
  if (path.endsWith('/kyc')) body = { data: { status: 'verified' } };
  if (path.endsWith('/unread-count')) body = { data: { unread: 1 } };
  if (path.endsWith('/notifications'))
    body = { data: { items: [], nextOffset: null } };
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}).listen(4188, '127.0.0.1');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', message => { if (message.type() === 'error') console.error('BROWSER ERROR:', message.text()); });
page.setDefaultTimeout(Number(process.env.WEB_TEST_TIMEOUT_MS ?? 5000));
await page
  .context()
  .addCookies([
    { name: 'better-auth.session_token', value: 'fixture', url: origin },
  ]);
const button = (name) => page.getByRole('button', { name, exact: true });
const click = (name) => button(name).click();
const wait = (name) => page.getByText(name, { exact: true }).first().waitFor();
async function capture(name) {
  await page.waitForTimeout(680);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    name,
  );
  const list = page.locator('.workspace-list');
  if (await list.count()) {
    const box = await list.boundingBox();
    const title = await page.locator('.merchant-page-heading').boundingBox();
    const width = page.viewportSize().width;
    assert.ok(Math.abs(2 * box.x + box.width - width) < 2, name + ' centered');
    assert.ok(Math.abs(box.x - title.x) < 2, name + ' title alignment');
    const group = await page.locator('.account-group').first().count();
    if (group) {
      const personal = await page.locator('.account-group').boundingBox();
      const theme = await page.locator('.account-theme').boundingBox();
      assert.ok(
        width >= 760
          ? theme.x >= personal.x + personal.width && Math.abs(theme.y - personal.y) < 1
          : theme.y >= personal.y + personal.height,
        name + ' account layout',
      );
    }
  }
  if (output)
    await page.screenshot({
      path: output + '/' + name + '.png',
      fullPage: false,
    });
}
async function load() {
  await page.goto(origin + '/dashboard');
  if (!count) await wait('Continue business setup');
  if (count) await wait('Active branch');
}
async function state(business, branch) {
  assert.equal(await button('Switch business').count(), Number(business));
  assert.equal(await button('Select branch').count(), Number(branch));
}
async function reservationRegression() {
  // Regression: duplicate sibling keys previously left orphaned setup panels on Home.
  for (let cycle = 0; cycle < 4; cycle++) {
    await click('Reservations');
    const panel = page.locator('.table-calendar');
    await panel.waitFor();
    assert.equal(await panel.count(), 1, 'single reservation setup panel');
    const heading = panel.locator('summary');
    if (!(await panel.evaluate(node => node.open))) await heading.click();
    await panel.getByLabel('Reservation name').fill('Draft seating');
    await panel.getByRole('button', { name: 'Add special date' }).click();
    assert.equal(await panel.getByLabel('Reservation name').inputValue(), 'Draft seating');
    assert.equal(await panel.count(), 1);
    await heading.click();
    assert.equal(await panel.evaluate(node => node.open), false);
    await click('Home');
    assert.equal(await page.locator('.table-calendar').count(), 0, 'no orphan panel on Dashboard');
  }
}
try {
  if (process.env.WEB_RESERVATION_ONLY === '1') {
    count = 1;
    locations = 2;
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:900});
      await load();
      for (const mode of ['Dark','Light']) {
        await click('My account');
        await page.getByRole('button',{name:new RegExp(mode+' mode')}).click();
        await click('Home');
        await reservationRegression();
        await click('Reservations');
        const panel=page.locator('.table-calendar');
        await panel.waitFor();
        assert.equal(await panel.count(),1);
        if (!(await panel.evaluate(node=>node.open))) await panel.locator('summary').click();
        await capture('reservation-'+mode+'-'+width);
        const input=panel.getByLabel('Reservation name');
        const colours=await input.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]);
        assert.equal(colours[0],mode==='Dark'?'rgb(11, 11, 11)':'rgb(246, 246, 248)');
        await click('Home');
        assert.equal(await page.locator('.table-calendar').count(),0);
      }
      console.log('PASS reservation stability, light/dark theme and no horizontal overflow at '+width+'px');
    }
    assert.deepEqual(errors,[]);
  } else {
  count = 0;
  await load();
  await state(false, false);
  count = 1;
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 1030 : 1024 });
    count = 1;
    locations = 1;
    await load();
    await state(false, false);
    await capture('default-' + width);
    await click('Orders');
    await click('Verify order recipient');
    await wait('No pickups ready');
    await capture('pickup-' + width);
    await reservationRegression();
    await click('Reservations');
    await page.locator('.reservation-checkin').click();
    const input = page.getByLabel('Ticket ID', { exact: true });
    await input.fill('not-a-ticket');
    await click('Verify and check in');
    await page.getByText(/Enter the full ticket ID/).waitFor();
    await capture('guest-' + width);
    await click('Close scanner');
    await page.locator('.reservation-checkin').waitFor();
    await click('Business Management');
    await wait('Verified');
    await capture('single-' + width);
    await click('My account');
    await capture('dark-' + width);
    assert.match(
      await page
        .locator('.merchant-shell')
        .evaluate((e) => getComputedStyle(e).transitionDuration),
      /0.6s/,
    );
    await page.getByText('Light mode', { exact: false }).click();
    await capture('light-' + width);
    await click('Help & Support');
    await wait('Frequently asked questions');
    await click('Back');
    await button('Help & Support').waitFor();
    await page.reload();
    await wait('Active branch');
    assert.equal(
      await page.locator('.merchant-shell').getAttribute('data-theme'),
      'light',
    );
    await click('My account');
    await page.getByText('Dark mode', { exact: false }).click();
    locations = 2;
    await load();
    await state(false, true);
    count = 3;
    await load();
    await state(true, true);
    await capture('growth-' + width);
    await click('Business Management');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .waitFor();
    await capture('management-' + width);
    await click('Switch business');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .waitFor();
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Market' })
      .click();
    await wait('Active branch');
    await state(true, false);
    await click('Switch business');
    await page
      .locator('.workspace-row')
      .filter({ hasText: 'Shiro Lagos' })
      .click();
    await wait('Active branch');
    await click('Select branch');
    await page.locator('.workspace-row').filter({ hasText: 'Lekki' }).click();
    await page
      .locator('.workspace-location')
      .filter({ hasText: 'Lekki' })
      .waitFor();
    await load();
    await page
      .locator('.workspace-location')
      .filter({ hasText: 'Lekki' })
      .waitFor();
    await click('Notifications');
    await page.getByRole('tablist').waitFor();
    console.log('passed', width);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await click('My account');
  assert.ok(
    await page
      .locator('.merchant-shell')
      .evaluate(
        (e) => parseFloat(getComputedStyle(e).transitionDuration) < 0.001,
      ),
  );
  count = 1;
  locations = 1;
  for (role of ['staff', 'manager', 'owner']) {
    await load();
    await click('Business Management');
    await click('Options for Shiro Lagos');
    assert.equal(
      await button('Business profile').count(),
      Number(role !== 'staff'),
    );
    assert.equal(
      await button('Delete business').count(),
      Number(role === 'owner'),
    );
  }
  await click('Manage branches');
  await page.locator('.branch-list article').first().waitFor();
  await page.getByText('+ Add branch',{exact:true}).click();
  for (const [label,value] of Object.entries({
    'Branch name':'Lekki','Address':'Lekki, Lagos','Contact email':'test@example.test',
    'City':'Lagos','LGA / Area':'Lekki'
  })) await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByText('Enter coordinates',{exact:true}).click();
  await page.getByLabel('Latitude').fill('6.52');
  await page.getByLabel('Longitude').fill('3.34');
  await page.getByText('Use coordinates',{exact:true}).click();
  const create=page.getByText('Create branch and submit location',{exact:true});
  assert.ok(await create.isDisabled());
  await page.getByText('Confirm location',{exact:true}).click();
  await create.click();
  await page.getByRole('heading',{name:'Lekki',exact:true}).first().waitFor();
  await state(false, true);
  await click('Business Management');
  await page.getByText(/Register another business/).click();
  const image = {
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
      'base64',
    ),
  };
  await page.getByLabel('Upload ID document').setInputFiles(image);
  await page
    .getByLabel('Business Photos', { exact: true })
    .setInputFiles(image);
  await click('Continue');
  await click('Continue');
  await click('Submit Application');
  await page.getByText(/Use a separate business photo/).waitFor();
  assert.equal(uploads, 0);
  await page.getByRole('button', { name: 'Edit', exact: true }).nth(5).click();
  await page.getByLabel('Business Photos', { exact: true }).setInputFiles({
    name: 'location.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('ffd8ff112233445566', 'hex'),
  });
  await click('Continue');
  await click('Continue');
  await click('Submit Application');
  await button('Switch business').waitFor();
  assert.equal(uploads, 2);
  await click('Business Management');
  await wait('Under review');
  statuses[1] = 'rejected';
  await load();
  await click('Business Management');
  await wait('Rejected');
  statuses[1] = 'approved';
  await load();
  await click('Switch business');
  await page
    .locator('.workspace-row')
    .filter({ hasText: 'Shiro Market' })
    .click();
  await wait('Active branch');
  await page.reload();
  await wait('Active branch');
  assert.match(await page.locator('.workspace-name').innerText(), /Market/);
  count = 1;
  locations = 1;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await wait('Shiro Lagos');
  await wait('Active branch');
  await state(false, false);
  console.log(
    'passed roles, branch creation, registration entry, status, restoration, revocation',
  );
  assert.deepEqual(errors, []);
  }
} catch (error) {
  console.log((await page.locator('body').innerText()).slice(0, 500), errors);
  throw error;
} finally {
  await browser.close();
  api.close();
}
