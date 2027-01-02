const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  for (const [width, height] of [
    [390, 844],
    [820, 1180],
    [1440, 900],
  ])
    for (const theme of ["light", "dark"]) {
      const p = await b.newPage({
        viewport: { width, height },
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(7000);
      await p.addInitScript(
        (t) => localStorage.setItem("fajify:merchant-theme", t),
        theme,
      );
      const base = "http://127.0.0.1:3132";
      let errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(base + "/");
      await p.locator(".v2-welcome-primary").click();
      await p.locator(".v2-slide-dots button").nth(1).waitFor();
      await p.locator(".v2-welcome-login").click();
      await p.waitForURL(base + "/login");
      await p.locator('input[type="email"][autocomplete="email"]').fill("merchant@example.test");
      await p.keyboard.press("Tab");
      await p.locator('input[type="password"][autocomplete="current-password"]').waitFor();
      await p.evaluate(async () => {
        await document.fonts.ready;
        await document.querySelector('main[data-connected-auth] img[src="/reference/v2/bottles.webp"]').decode();
      });
      assert.equal(
        await p.evaluate(() => document.documentElement.dataset.merchant),
        theme,
      );
      assert(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector('main[data-connected-auth] img[src="/reference/v2/bottles.webp"]').naturalWidth > 0,
        ),
      );
      assert.deepEqual(errors, []);
      await p.goBack();
      await p.locator(".v2-welcome-login").waitFor();
      console.log("pass", width, theme);
      await p.close();
    }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
