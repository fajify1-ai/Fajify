import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Run against a local development server with a disposable or mocked customer session.
// No emails, authenticator verification, or production requests are performed.
const origin = process.env.FAJI_WEB_TEST_ORIGIN ?? 'http://127.0.0.1:3916';
if (!['127.0.0.1', 'localhost'].includes(new URL(origin).hostname)) throw Error('Use a local test server');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  page.setDefaultNavigationTimeout(240_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/auth/sign-in/email', async route => {
    assert.equal(route.request().headers()['x-faji-auth-audience'], 'customer');
    if (route.request().postDataJSON().password === 'fixture-incorrect-password') {
      await route.fulfill({ status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Fixture upstream credential rejection' } });
      return;
    }
    await route.fulfill({ json: { twoFactorRedirect: true } });
  });
  await page.goto(origin + '/login');
  await page.getByRole('heading', { name: 'Welcome back', exact: true }).waitFor();
  // The SSR label is visible before React can handle a native select change.
  await page.waitForFunction(() => document.documentElement.lang === 'en-NG');
  const locales = [
    ['pcm', 'Language', 'Email address', 'pcm-NG'],
    ['yo', 'Èdè', 'Àdírẹ́sì ímeèlì', 'yo-NG'],
    ['ig', 'Asụsụ', 'Adreesị ozi-e', 'ig-NG'],
    ['ha', 'Harshe', 'Adireshin imel', 'ha-NG'],
    ['fr', 'Langue', 'Adresse e-mail', 'fr-FR'],
  ];
  for (const [code, label, email, locale] of locales) {
    await page.getByRole('combobox').selectOption(code);
    await page.getByRole('combobox', { name: label, exact: true }).waitFor();
    await page.getByRole('textbox', { name: email, exact: true }).waitFor();
    await page.waitForFunction(locale => document.documentElement.lang === locale, locale).catch(async error => {
      const [actual, preference] = await page.evaluate(() => [document.documentElement.lang, localStorage.getItem('fajify.customer.language')]);
      throw new Error(`Expected ${code} to set document language ${locale}; found ${actual}, preference ${preference}`, { cause: error });
    });
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Auth overflow at ${width}px`);
  }
  await page.getByRole('textbox', { name: 'Adresse e-mail', exact: true }).fill('locale@example.invalid');
  await page.getByLabel('Mot de passe', { exact: true }).fill('fixture-incorrect-password');
  const denied = page.waitForResponse(response => response.url().endsWith('/api/auth/sign-in/email'));
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  assert.equal((await denied).status(), 401);
  await page.locator('form').getByRole('alert').filter({ hasText: 'Adresse e-mail ou mot de passe incorrect.' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/login');
  assert.equal(await page.getByRole('button', { name: 'Se connecter', exact: true }).isEnabled(), true);
  await page.getByLabel('Mot de passe', { exact: true }).fill('fixture-only-password');
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.getByRole('heading', { name: 'Vérifiez votre deuxième facteur' }).waitFor();
  await page.getByRole('button', { name: 'Utiliser un code de récupération' }).click();
  await page.getByLabel('Code de récupération').waitFor();

  await page.goto(origin + '/register');
  await page.getByRole('heading', { name: 'Créez votre compte' }).waitFor();
  await page.getByRole('textbox', { name: 'Nom complet' }).waitFor();
  for (const route of ['/recover', '/reset-password', '/phone-login', '/phone-recovery']) {
    await page.goto(origin + route);
    await page.getByRole('heading', { name: 'L’envoi d’e-mails et de SMS n’est pas encore disponible' }).waitFor();
  }

  const session = process.env.FAJI_TEST_ACCOUNT_LANGUAGE_SESSION;
  if (session) {
    // The signed-in app loads a separate client bundle after the initial response.
    page.setDefaultTimeout(90_000);
    await context.addCookies([{ name: 'better-auth.session_token', value: session, url: origin }]);
    await page.goto(origin + '/customer#settings');
    await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
    const languageTrigger = page.getByRole('button', { name: /Langue.*Français/ });
    await languageTrigger.focus();
    await page.keyboard.press('Enter');
    const languageDialog = page.getByRole('dialog', { name: 'Langue' });
    await languageDialog.waitFor();
    assert.equal(await languageDialog.getByRole('button', { name: 'Français', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Tab');
    assert.equal(await languageDialog.getByRole('button', { name: 'Fermer', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await languageDialog.getByRole('button', { name: 'Français', exact: true }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Escape');
    await languageDialog.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-haspopup') === 'dialog');
    assert.equal(await languageTrigger.evaluate(el => el === document.activeElement), true);
    assert.equal(await languageTrigger.getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Enter');
    await languageDialog.getByRole('button', { name: 'Yorùbá' }).click();
    await page.getByRole('heading', { name: 'Ètò', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-haspopup') === 'dialog');
    assert.equal(await page.getByRole('button', { name: /Èdè.*Yorùbá/ }).evaluate(el => el === document.activeElement), true);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Settings overflow at ${width}px`);
    }
    await page.reload();
    await page.getByRole('heading', { name: 'Ètò', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Padà', exact: true }).click();
    await page.getByRole('button', { name: 'Ìrànlọ́wọ́ àti àtìlẹ́yìn' }).click();
    await page.getByRole('heading', { name: 'Ìrànlọ́wọ́ àti àtìlẹ́yìn', exact: true }).waitFor();
    const helpSearch = page.getByRole('searchbox', { name: 'Wá ìrànlọ́wọ́…' });
    const supportForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Fi ìbéèrè ránṣẹ́ sí ẹgbẹ́ àtìlẹ́yìn' }) });
    const supportRequests = [];
    await page.route('**/api/platform/customer/support', async route => {
      assert.equal(route.request().method(), 'POST');
      supportRequests.push(route.request().postDataJSON());
      await route.fulfill(supportRequests.length === 1
        ? { status: 503, json: { message: 'Fixture transient failure' } }
        : { status: 201, json: { id: 'fixture-support-case' } });
    });
    await helpSearch.fill('no-such-help-topic');
    await page.getByRole('status').filter({ hasText: 'Kò sí àkòrí ìrànlọ́wọ́ tó bá ìwádìí rẹ mu.' }).waitFor();
    await helpSearch.fill('booking');
    await page.getByRole('button', { name: /Bí a ṣe ń ṣe ìfipamọ́/ }).click();
    assert.equal(await supportRequests.length, 0, 'Opening a support topic must not send anything');
    const subject = supportForm.getByRole('textbox', { name: 'Àkòrí', exact: true });
    assert.equal(await subject.inputValue(), 'Bí a ṣe ń ṣe ìfipamọ́');
    assert.equal(await subject.evaluate(el => el === document.activeElement), true);
    await supportForm.getByRole('textbox', { name: 'Ìfiránṣẹ́', exact: true }).fill(' Local fixture message ');
    const send = supportForm.getByRole('button', { name: 'Fi ìbéèrè ránṣẹ́', exact: true });
    await send.click();
    await supportForm.getByRole('alert').filter({ hasText: 'A kò lè fi ìbéèrè rẹ ránṣẹ́.' }).waitFor();
    await send.click();
    await supportForm.getByRole('status').filter({ hasText: 'A ti gba ìbéèrè rẹ.' }).waitFor();
    assert.match(supportRequests[0].requestKey, /^[A-Za-z0-9_-]{8,100}$/);
    assert.deepEqual(supportRequests[0], supportRequests[1], 'Retry should preserve the request key and payload');
    assert.deepEqual({ ...supportRequests[0], requestKey: undefined }, {
      requestKey: undefined, category: 'other', subject: 'Bí a ṣe ń ṣe ìfipamọ́', message: 'Local fixture message',
    });
    assert.equal(await subject.inputValue(), '');
    await page.goto(origin + '/account-security');
    await page.getByLabel(/Ọ̀rọ̀ìpamọ́ lọ́wọ́lọ́wọ́/).first().waitFor();
    await page.waitForFunction(() => document.documentElement.lang === 'yo-NG');
    console.log('PASS Customer language change, persisted reload, dialog focus / wrapping / Escape / focus restore, Settings → Profile → Help, localized support search/submission/retry, responsive Settings');
  } else {
    console.log('SKIP signed-in Customer workflow: set FAJI_TEST_ACCOUNT_LANGUAGE_SESSION to a local fixture session');
  }

  assert.deepEqual(errors, []);
  console.log('PASS Customer login in five locales, localized French 401 and registration, fixture MFA UI, deferred recovery pages and responsive login');
} finally {
  await browser.close();
}
