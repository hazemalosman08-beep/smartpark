// Run against a local Vite production preview. No requests to deployed services.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const origin = "http://127.0.0.1:4178";
function store() {
  const rows = new Map();
  return {
    get: async (k) => rows.get(k) || null,
    setJSON: async (k, v) => rows.set(k, structuredClone(v)),
    delete: async (k) => rows.delete(k),
    list: async ({ prefix }) => ({
      blobs: [...rows.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })),
    }),
  };
}
async function main() {
  const { handle } = await import("../../netlify/functions/mosque.mjs");
  const { userKey, startSession } = await import("../../netlify/shared/staffAuth.mjs");
  const auth = store(),
    data = store(),
    errors = [],
    writes = [];
  const user = { name: "Test", email: "staff@example.test", role: "staff", ver: 1 };
  await auth.setJSON(await userKey(user.email), user);
  const token = await startSession(auth, user);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--enable-unsafe-swiftshader"],
  });
  let fail = false;
  async function client(admin = false) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: "block",
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6500);
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("**/*", async (route) => {
      const r = route.request();
      if (!r.url().startsWith(origin + "/")) return route.abort();
      if (r.url().includes("/.netlify/functions/staff"))
        return route.fulfill({ json: admin ? { user } : { ownerExists: true } });
      if (!r.url().endsWith("/.netlify/functions/mosque")) return route.continue();
      if (fail) return route.abort();
      if (r.method() !== "GET") writes.push(r.postDataJSON());
      const req = new Request(r.url(), { method: r.method(), headers: r.headers(), body: r.postData() });
      const res = await handle(req, data, auth);
      await route.fulfill({ status: res.status, json: await res.json() });
    });
    if (admin)
      await page.addInitScript(
        ({ token, user }) => localStorage.setItem("smartpark.staffSession", JSON.stringify({ token, user })),
        { token, user },
      );
    return page;
  }
  const shot = (page, name) =>
    process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + ".png"), fullPage: true });
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const wait = (p, t) => p.getByText(t, { exact: true }).first().waitFor();
  try {
    const driver = await client(),
      staff = await client(true);
    await driver.goto(origin + "/mosque/staff");
    await wait(driver, "Staff sign-in");
    await driver.goto(origin + "/mosque");
    await wait(driver, "Unknown");
    assert.equal(await driver.getByText("Unknown", { exact: true }).count(), 2);
    await shot(driver, "empty");
    await staff.goto(origin + "/mosque/staff");
    const set = async (name, status) => {
      await button(staff.getByRole("region", { name }), status).click();
      await wait(staff, name + " · " + status);
    };
    await set("Front lot", "Full");
    await set("East lot", "Available");
    await shot(staff, "staff");
    await driver.reload();
    await wait(driver, "Try the east lot");
    const href = await driver.getByRole("link", { name: /Directions to east/ }).getAttribute("href");
    assert(href.includes("42.498092,-83.400022"));
    await shot(driver, "driver");
    for (const width of [320, 375, 430, 1280]) {
      await driver.setViewportSize({ width, height: 760 });
      assert(await driver.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    }
    await driver.setViewportSize({ width: 390, height: 844 });
    await button(driver, "My car").click();
    await button(driver, "Save my car").click();
    await driver.locator(".mp-edit svg").tap();
    await driver.locator("input").fill("Private marker");
    await button(driver, "Save on this phone").click();
    await wait(driver, "Manually placed pin · Private marker");
    assert.equal(writes.length, 2);
    await driver.goto(origin + "/find");
    await wait(driver, "Manually placed pin · Private marker");
    await shot(driver, "car");
    await button(driver, "Camera guide").click();
    await wait(driver, "Enable camera guide");
    await button(driver, "Close camera").click();
    await button(driver, "Share that I parked here").click();
    await wait(driver, "Check-in shared · East lot");
    assert.deepEqual(Object.keys(writes.at(-1)).sort(), ["area", "visit"]);
    await staff.reload();
    await wait(staff, "1 active check-ins · 1 in the last 10 min");
    await button(driver, "I’ve left").click();
    await wait(driver, "Check-in ended. Your pin is still saved on this phone.");
    await button(driver, "Parking").click();
    await wait(driver, "Someone left recently · Space unverified");
    await set("East lot", "Full");
    await driver.reload();
    await wait(driver, "Both lots reported full");
    assert.equal(await driver.getByRole("link", { name: /Directions to/ }).count(), 0);
    fail = true;
    await driver.reload();
    await driver.getByText(/Updates unavailable/).waitFor();
    await button(driver, "My car").click();
    await wait(driver, "Manually placed pin · Private marker");
    await button(driver, "Forget").click();
    await button(driver, "Save my car").click();
    await button(driver, "Use GPS").click();
    await driver.getByText(/Location unavailable or outside/).waitFor();
    fail = false;
    await driver.context().grantPermissions(["geolocation"]);
    await driver.context().setGeolocation({ latitude: 42.49952, longitude: -83.40091, accuracy: 4 });
    await button(driver, "Use GPS").click();
    await wait(driver, "GPS ±4 m");
    await button(driver, "Save on this phone").click();
    await wait(driver, "Front lot");
    await driver.goto(origin + "/phone-camera");
    await wait(driver, "Start camera");
    await driver.goto(origin + "/find?test=mosque");
    await wait(driver, "Exit test");
    await driver.goto(origin + "/mosque?view=car");
    await wait(driver, "GPS ±4 m");
    // Replay a synthetic trip, including an in-app tab change. No real GPS.
    await button(driver, "Forget").click();
    await driver.evaluate(() => {
      navigator.geolocation.watchPosition = (cb) => {
        window.testFix = cb;
        return 42;
      };
      navigator.geolocation.clearWatch = (id) => {
        window.stopped = id;
      };
    });
    await driver.locator("summary").click();
    await button(driver, "Start auto-save").click();
    await button(driver, "Parking").click();
    await button(driver, "Stop").waitFor();
    const writesBefore = writes.length;
    await driver.evaluate(() => {
      const original = Date.now,
        base = original();
      for (const [t, speed, lon] of [
        [0, 5, -83.4011],
        [5, 0, -83.4009],
        [15, 0, -83.4009],
        [25, 0, -83.4009],
        [33, 1, -83.4008],
        [39, 1, -83.40072],
      ]) {
        Date.now = () => base + t * 1000;
        window.testFix({
          timestamp: Date.now(),
          coords: { longitude: lon, latitude: 42.49952, accuracy: 4, speed },
        });
      }
      Date.now = original;
    });
    await button(driver, "My car").click();
    await wait(driver, "Auto-saved · GPS ±4 m");
    assert.equal(await driver.evaluate(() => window.stopped), 42);
    assert.equal(writes.length, writesBefore);
    assert.deepEqual(errors, []);
    console.log(
      "PASS staff access, phone layout, gate switch, private pin, lens intro, opt-in, checkout, full lots, offline, GPS, camera and practice",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
