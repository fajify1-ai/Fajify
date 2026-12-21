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
    await context.addCookies([{ name: 'better-auth.session_token', value: session, url: origin }]);
    await page.goto(origin + '/customer#settings');
    await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
    await page.getByRole('button', { name: /Langue.*Français/ }).click();
    await page.getByRole('dialog', { name: 'Langue' }).getByRole('button', { name: 'Yorùbá' }).click();
    await page.getByRole('heading', { name: 'Ètò', exact: true }).waitFor();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Settings overflow at ${width}px`);
    }
    await page.reload();
    await page.getByRole('heading', { name: 'Ètò', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Padà' }).click();
    await page.getByRole('button', { name: 'Ìrànlọ́wọ́ àti àtìlẹ́yìn' }).click();
    await page.getByRole('heading', { name: 'Ìrànlọ́wọ́ àti àtìlẹ́yìn', exact: true }).waitFor();
    await page.getByRole('textbox', { name: 'Wá ìrànlọ́wọ́…' }).waitFor();
    await page.goto(origin + '/account-security');
    await page.getByLabel(/Ọ̀rọ̀ìpamọ́ lọ́wọ́lọ́wọ́/).first().waitFor();
    await page.waitForFunction(() => document.documentElement.lang === 'yo-NG');
    console.log('PASS Customer language change, persisted reload, Settings → Profile → Help, responsive Settings');
  } else {
    console.log('SKIP signed-in Customer workflow: set FAJI_TEST_ACCOUNT_LANGUAGE_SESSION to a local fixture session');
  }

  assert.deepEqual(errors, []);
  console.log('PASS Customer login in five locales, French registration, fixture MFA UI, deferred recovery pages and responsive login');
} finally {
  await browser.close();
}
