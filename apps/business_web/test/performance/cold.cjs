const { chromium } = require("playwright");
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
    for (let i = 0; i < 3; i++)
      for (const port of i % 2 ? [3132, 3131] : [3131, 3132]) {
        const p = await b.newPage({
          viewport: { width, height },
          hasTouch: true,
        });
        const s = await p.context().newCDPSession(p);
        await s.send("Network.enable");
        await s.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 80,
          downloadThroughput: 500000,
          uploadThroughput: 200000,
        });
        await p.addInitScript(() => {
          if (location.pathname === "/")
            document.addEventListener(
              "click",
              () =>
                sessionStorage.setItem(
                  "start",
                  performance.timeOrigin + performance.now(),
                ),
              { capture: true, once: true },
            );
          if (location.pathname !== "/login") return;
          const since = () =>
            Math.round(
              performance.timeOrigin +
                performance.now() -
                Number(sessionStorage.getItem("start")),
            );
          function read() {
            const e = document.querySelector("input[name=password]");
            if (!e || e.getBoundingClientRect().height === 0) {
              requestAnimationFrame(read);
              return;
            }
            requestAnimationFrame(() =>
              requestAnimationFrame(() => (window.card = since())),
            );
            document
              .querySelector(".auth-art img")
              .decode()
              .then(() =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => (window.art = since())),
                ),
              );
          }
          requestAnimationFrame(read);
        });
        await p.goto("http://127.0.0.1:" + port + "/");
        await p.locator(".v2-welcome-login").tap();
        await p.waitForURL("**/login");
        await p.waitForFunction(() => window.art && window.card);
        console.log(
          width,
          port,
          ...(await p.evaluate(() => [window.card, window.art])),
        );
        await p.close();
      }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
