const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  for (const path of ["/login", "/"]) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const s = await p.context().newCDPSession(p);
    await s.send("Network.enable");
    await s.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 80,
      downloadThroughput: 500000,
      uploadThroughput: 200000,
    });
    await p.addInitScript(() => {
      window.metrics = { cls: 0, long: 0 };
      for (const type of [
        "layout-shift",
        "longtask",
        "largest-contentful-paint",
      ])
        new PerformanceObserver((l) =>
          l.getEntries().forEach((e) => {
            if (type === "layout-shift" && !e.hadRecentInput)
              metrics.cls += e.value;
            if (type === "longtask") metrics.long++;
            if (type.startsWith("largest"))
              metrics.lcp = Math.round(e.startTime);
          }),
        ).observe({ type, buffered: true });
      new MutationObserver((_, o) => {
        if (document.querySelector("input")) {
          metrics.input = Math.round(performance.now());
          o.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await p.goto("http://127.0.0.1:" + process.argv[2] + path);
    await p.waitForTimeout(600);
    console.log(
      path,
      await p.evaluate(() => {
        let r = performance.getEntriesByType("resource");
        return {
          ...metrics,
          fcp: performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime,
          n: r.length,
          bytes: r.reduce((a, e) => a + e.encodedBodySize, 0),
          assets: r
            .filter((e) => /ttf|woff|jpg|webp/.test(e.name))
            .map((e) => [
              e.name.split("/").pop(),
              e.encodedBodySize,
              Math.round(e.responseEnd),
            ]),
        };
      }),
    );
    await p.close();
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
