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
      for (const path of ["/", "/login"])
        for (const port of i % 2 ? [3132, 3131] : [3131, 3132]) {
          const p = await b.newPage({ viewport: { width, height } });
          const s = await p.context().newCDPSession(p);
          await s.send("Network.enable");
          await s.send("Network.emulateNetworkConditions", {
            offline: false,
            latency: 80,
            downloadThroughput: 500000,
            uploadThroughput: 200000,
          });
          await p.addInitScript(() => {
            window.m = { cls: 0, long: 0, shifts: [] };
            for (const type of [
              "layout-shift",
              "longtask",
              "largest-contentful-paint",
            ])
              new PerformanceObserver((l) =>
                l.getEntries().forEach((e) => {
                  if (type === "layout-shift" && !e.hadRecentInput) {
                    m.cls += e.value;
                    m.shifts.push(e.sources.map((s) => s.node?.nodeName));
                  }
                  if (type === "longtask") m.long++;
                  if (type.startsWith("largest"))
                    m.lcp = Math.round(e.startTime);
                }),
              ).observe({ type, buffered: true });
          });
          for (let warm = 0; warm < 2; warm++) {
            await p.goto("http://127.0.0.1:" + port + path);
            await p.evaluate(() => document.fonts.ready);
            await p.waitForTimeout(420);
            const result = await p.evaluate(() => {
              const r = performance.getEntriesByType("resource");
              return {
                ...m,
                fcp: performance.getEntriesByName("first-contentful-paint")[0]
                  ?.startTime,
                n: r.length,
                bytes: r.reduce((a, e) => a + e.transferSize, 0),
                art: Math.round(
                  r.find((e) => /(host|bottles)\.(webp|jpg)/.test(e.name))
                    ?.responseEnd,
                ),
                js: r.filter((e) => e.name.endsWith(".js")).length,
                fonts: r.filter((e) => /woff|ttf/.test(e.name)).length,
              };
            });
            console.log(
              JSON.stringify({ width, i, path, port, warm, ...result }),
            );
          }
          await p.close();
        }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
