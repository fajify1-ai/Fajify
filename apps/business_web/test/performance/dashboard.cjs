const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const me = {
  subject: "owner1",
  accountType: "business",
  roles: [],
  memberships: [
    {
      resourceType: "business",
      resourceId: "b1",
      name: "Demo",
      status: "approved",
      role: "owner",
    },
  ],
};
let valid = true;
const server = require("http")
  .createServer((req, res) => {
    res.writeHead(valid ? 200 : 401, { "Content-Type": "application/json" });
    res.end(JSON.stringify(valid ? me : {}));
  })
  .listen(3398, "127.0.0.1");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const base = "http://127.0.0.1:3132";
  p.on("pageerror", (e) => console.log("error", e.message));
  await p.goto(base + "/dashboard");
  await p.waitForURL(base + "/login", { timeout: 5000 });
  await p
    .context()
    .addCookies([
      { name: "better-auth.session_token", value: "fixture", url: base },
    ]);
  let calls = [];
  await p.route("**/api/platform/**", async (r) => {
    let path = new URL(r.request().url()).pathname,
      tail = path.split("/").pop();
    calls.push(tail);
    const json =
      {
        me,
        branches: [
          { id: "br1", business_id: "b1", name: "Central", active: true },
        ],
        workspace: {
          id: "b1",
          display_name: "Venue",
          registration_kind: "tickets",
          status: "approved",
        },
        kyc: { data: { status: "verified" } },
        finance: { payableMinor: "0" },
        overview: {},
      }[tail] ?? [];
    await new Promise((resolve) =>
      setTimeout(resolve, tail === "workspace" ? 160 : 80),
    );
    await r.fulfill({ json });
  });
  await p.goto(base + "/dashboard");
  await p.waitForTimeout(1200);
  assert.equal(
    calls.includes("orders") || calls.includes("reservations"),
    false,
  );
  assert.equal(calls.filter((v) => v === "catalogue").length, 1);
  console.log(
    p.url(),
    calls,
    (await p.locator("body").innerText()).slice(0, 260),
  );
  for (const tab of ["Events", "Home", "Events", "Home"]) {
    let button = p
      .locator(".merchant-nav button")
      .filter({ hasText: tab })
      .first();
    assert.ok(await button.count());
    let start = Date.now();
    await button.click({ timeout: 3000 });
    await p
      .locator('[data-business-tab="' + tab + '"]')
      .waitFor({ timeout: 3000 });
    console.log(tab, Date.now() - start);
    await p.waitForTimeout(350);
  }
  assert.equal(calls.filter((v) => v === "availability").length, 1);
  console.log(calls);
  valid = false;
  await p.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    if (document.documentElement.style.visibility !== "hidden")
      throw Error("history exposed");
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await p.waitForURL(base + "/login", { timeout: 5000 });
  console.log("revoked redirect passed");
  await b.close();
  server.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
