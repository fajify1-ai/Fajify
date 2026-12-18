const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');

const origin = new URL(process.env.FAJI_WEB_TEST_ORIGIN);
assert.equal(process.env.FAJI_UNIFIED_TEST_DISPOSABLE, '1');
assert.ok(['localhost', '127.0.0.1'].includes(origin.hostname));

const email = 'onboarding-' + randomUUID() + '@example.test';
const password = 'Disposable-business-resume-71!';
const business = 'Onboarding Test Kitchen ' + randomUUID().slice(0, 6);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=', 'base64');
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const setup = '/business/onboarding';

async function api(page, path, method = 'GET', data, expected) {
  const response = await page.request.fetch(new URL('/api/platform/' + path, origin).href, {
    method, data, headers: { origin: origin.origin },
  });
  const json = await response.json();
  if (expected) assert.equal(response.status(), expected, JSON.stringify(json));
  else assert.ok(response.ok(), JSON.stringify(json));
  return json;
}

const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const step = (page, n) => page.locator('.business-onboarding[data-step="' + n + '"]').waitFor();
async function signIn(page) {
  await page.goto(new URL('/business/login', origin).href);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in to Business').click();
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const newPage = () => browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 850 } });
  try {
    let page = await newPage();
    await page.goto(new URL('/business/register', origin).href);
    await page.getByLabel('Full name').fill('Business Setup Tester');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Phone number').fill('+2348012345678');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password', { exact: true }).fill(password);
    await page.getByLabel(/I agree to the Fajify Terms/).check();
    await button(page, 'Create account').click();
    await page.waitForURL('**' + setup);
    await page.getByRole('heading', { name: 'Set up your business' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Dashboard', exact: true }).count(), 0);
    await page.getByLabel('Government-issued ID', { exact: true }).setInputFiles({
      name: 'synthetic-id.png', mimeType: 'image/png', buffer: png,
    });
    await button(page, 'Submit identity verification').click();
    await step(page, 1);
    console.log('PASS signup opened setup, and identity verification advanced to the business wizard');

    await button(page, /Restaurant \/ Bar/).click();
    await button(page, 'Continue').click();
    await step(page, 2);
    await button(page, /Table \/ Seat Reservations/).click();
    await button(page, /Continue .*1 selected/).click();
    await step(page, 3);
    await button(page, /Solo \/ Micro/).click();
    await button(page, 'Continue').click();
    await step(page, 4);
    await page.getByLabel('Full Name', { exact: true }).fill('Business Setup Tester');
    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Phone Number', { exact: true }).fill('+2348012345678');
    await button(page, 'Continue').click();
    await step(page, 5);
    await page.getByLabel('Business Name', { exact: true }).fill(business);
    await button(page, 'Sign out').click();
    await page.waitForURL('**/business/login');
    await page.context().close();
    page = await newPage();
    await signIn(page);
    await page.waitForURL('**' + setup);
    await step(page, 5);
    assert.equal(await page.getByLabel('Business Name', { exact: true }).inputValue(), business);
    const saved = await api(page, 'business/onboarding/draft/current');
    assert.equal(saved.data.data.step, 5);
    assert.equal(saved.data.data.businessName, business);
    await page.reload();
    await step(page, 5);
    console.log('PASS saved step and fields survived sign-out, a fresh browser context, and reload');

    await button(page, 'Continue').click();
    await step(page, 6);
    await page.getByLabel('Corporate Registration (CAC)').check();
    await page.getByLabel('Upload ID document').setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.getByText('synthetic.pdf', { exact: true }).waitFor();
    await page.getByLabel('Business Photos', { exact: true }).setInputFiles({ name: 'branch.png', mimeType: 'image/png', buffer: png });
    await page.getByText('1 photo(s) selected', { exact: true }).waitFor();
    await button(page, 'Continue').click();
    await step(page, 7);
    const picker = page.getByRole('region', { name: 'Select business location' });
    const manual = process.env.FAJI_TEST_MANUAL_ADDRESS === '1';
    const failures = manual ? [503, 429] : [];
    await page.route('**/api/platform/business/onboarding/location-search', async (route) => {
      const input = route.request().postDataJSON();
      assert.deepEqual(input, { query: 'Synthetic Kitchen' });
      if (failures.length) return route.fulfill({ status: failures.shift(), json: {message:'Maps unavailable'} });
      await route.fulfill({ json: [{ address: '12 Synthetic Street, Lekki, Lagos',
        city: 'Lagos', area: 'Lekki', latitude: 6.5244, longitude: 3.3792 }] });
    });
    await button(picker, 'Use my current location').click();
    await picker.getByText(/Location access was denied or unavailable/).waitFor();
    assert.equal(await picker.getByLabel(/latitude|longitude/i).count(), 0);
    await picker.getByLabel('Find my business').fill('Synthetic Kitchen');
    if (manual) {
      for (const status of [503, 429]) {
        const response = page.waitForResponse(r => r.url().endsWith('/location-search') && r.status() === status);
        await button(picker, 'Search').click();
        await response;
        await picker.getByText(/Location search is unavailable/).waitFor();
        await button(page, 'Enter address manually').click();
        if (status === 429) assert.equal(await page.getByLabel('City', {exact:true}).inputValue(), 'Lagos');
        await page.getByLabel('City', {exact:true}).fill('');
        assert.ok(await button(page, 'Continue').isDisabled());
        await page.getByLabel('Business address', {exact:true}).fill('24 Manual Street');
        await page.getByLabel('City', {exact:true}).fill('Lagos');
        await page.getByLabel('LGA / Area').fill('Ikeja');
        assert.ok(await button(page, 'Continue').isEnabled());
        if (status === 503) {
          await button(page, 'Use search or a map pin').click();
          await picker.getByLabel('Find my business').fill('Synthetic Kitchen');
        }
      }
    } else {
      await button(picker, 'Search').click();
      await button(picker, '12 Synthetic Street, Lekki, Lagos').click();
      await button(picker, 'Confirm business location').click();
      await picker.getByText('Confirmed address', { exact: true }).waitFor();
      console.log('PASS address search and confirmation worked after device location was denied');
    }
    const savedAddress = manual && page.waitForResponse(r =>
      r.url().endsWith('/draft/current') && r.request().method() === 'PUT' &&
      r.request().postDataJSON().step === 8 && r.ok());
    await button(page, 'Continue').click();
    await step(page, 8);
    if (savedAddress) await savedAddress;
    if (manual) {
      const draft = await api(page, 'business/onboarding/draft/current');
      const fields = JSON.parse(draft.data.data.fields);
      assert.equal(fields.bizAddr, '24 Manual Street');
      assert.equal(fields.latitude, undefined);
      assert.equal(fields.longitude, undefined);
    }
    await button(page, 'Submit Application').click();
    await page.waitForURL('**/business/dashboard');
    await page.getByRole('heading', { name: 'Business under review' }).waitFor();
    const me = await api(page, 'auth/me');
    const member = me.memberships.find((row) => row.resourceType === 'business');
    assert.equal(member.status, 'pending');
    const docs = await api(page, 'business/onboarding/' + member.resourceId + '/verification-documents');
    assert.equal(docs.data.items.length, 2);
    const branches = await api(page, 'businesses/' + member.resourceId + '/branches');
    const branch = branches.find((row) => row.active);
    assert.ok(branch);
    if (manual) assert.equal(branch.address, '24 Manual Street');
    const scope = 'businesses/' + member.resourceId + '/branches/' + branch.id;
    console.log('PASS submission saved evidence and opened the under-review dashboard with a branch');

    for (const [kind, title] of [
      ['product', 'In-Venue Ordering'], ['service', 'Table & Seat Reservations'],
      ['event', 'Event Tickets'], ['package', 'Curated Date Packages'],
    ]) {
      await button(page, 'Services').click();
      const card = page.locator('article.service-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
      await button(card, 'Create draft').click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      assert.equal(await dialog.locator('select[name="kind"]').inputValue(), kind);
      await dialog.getByLabel('Name', { exact: true }).fill('Test draft ' + kind);
      await dialog.getByLabel('Category', { exact: true }).selectOption('Mains');
      await dialog.getByLabel('Price (NGN)', { exact: true }).fill('500');
      assert.ok(await dialog.locator('input[name="publish"]').isDisabled());
      await dialog.getByRole('button', { name: /save/i }).click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Test draft ' + kind, exact: true }).waitFor();
    }
    const catalogue = await api(page, scope + '/catalogue');
    for (const kind of ['product', 'service', 'event', 'package']) {
      const row = catalogue.find((item) => item.kind === kind);
      assert.equal(row?.published, false, kind);
      await api(page, scope + '/catalogue/' + row.id, 'PATCH', { published: true }, 409);
    }
    console.log('PASS all four catalogue types could be drafted, and publication remained blocked by the API');

    await page.goto(new URL('/business/login', origin).href);
    await page.waitForURL('**/business/dashboard');
    await page.getByRole('heading', { name: 'Business under review' }).waitFor();
    console.log('PASS returning owners with submitted setup landed on the dashboard');
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
