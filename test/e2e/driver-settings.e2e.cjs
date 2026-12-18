// Playwright smoke test against a local server. Run with BASE_URL=http://localhost:5199.
// A mock speech engine records the settings sent by the browser. It cannot assess audio quality.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = (process.env.BASE_URL || "http://localhost:5199") + "/?test=directions";

async function check(browser, width, fallback) {
  const mobile = width < 500;
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 810 : 870 }, isMobile: mobile, hasTouch: mobile,
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(noWebGL2 => {
    localStorage.setItem("smartpark.guide.dim", "2d");
    localStorage.setItem("smartpark.guide.view", "bird");
    if (noWebGL2) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === "webgl2" ? null : get.call(this, kind, ...args);
      };
    }
    const synth = new EventTarget();
    const voices = ["Samantha (Enhanced)", "Ava (Premium)"].map(name =>
      ({ name, voiceURI: name, localService: true, lang: "en-US" }));
    synth.getVoices = () => voices;
    window.spoken = [];
    synth.speak = u => {
      window.spoken.push({ text: u.text, name: u.voice?.name, rate: u.rate });
      u.onstart?.();
      setTimeout(() => u.onend?.(), 500);
    };
    synth.cancel = () => {};
    Object.defineProperty(window, "speechSynthesis", { value: synth });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class {
      constructor(text) { this.text = text; }
    } });
  }, fallback);
  const button = name => page.getByRole("button", { name, exact: true });
  const settings = () => button("View settings").click();
  const is3d = () => page.locator('canvas[aria-label^="3D parking lot"]').waitFor();
  await page.goto(url, {waitUntil:"domcontentloaded"});
  if (fallback) {
    await page.locator('svg[aria-label^="Parking lot map"]').waitFor();
    await settings();
    await page.getByText(/3D requires WebGL/).waitFor();
  } else {
    await is3d();
    if (process.env.OUT_DIR) {
      await page.waitForTimeout(1700);
      await page.screenshot({path: process.env.OUT_DIR + "/driver-" + width + ".jpg", quality: 90});
    }
    await settings();
    for (const name of ["3D", "Driver"]) assert.equal(await button(name).getAttribute("aria-pressed"), "true");
    await button("2D").click();
    await page.locator('canvas[aria-label^="Map of the parking lot"]').waitFor();
    await button("3D").click();
    await is3d();
    const speed = page.getByLabel("Speech speed");
    assert.equal(await speed.inputValue(), "0.9");
    await button("Test voice").click();
    const first = await page.evaluate(() => window.spoken.at(-1));
    assert.match(first.text, /Voice directions are on.*[A-Z], /);
    assert.equal(first.name, "Ava (Premium)");
    assert.equal(first.rate, 0.9);
    await speed.selectOption("0.8");
    await page.getByLabel("Navigation voice").selectOption("Samantha (Enhanced)");
    await button("Test voice").click();
    const second = await page.evaluate(() => window.spoken.at(-1));
    assert.equal(second.name, "Samantha (Enhanced)");
    assert.equal(second.rate, 0.8);
    await button("Mute directions").click();
    await button("2D").click();
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem("smartpark.guide.dim"),
      localStorage.getItem("smartpark.guide.view")]), ["2d","bird"]);
    await page.reload({waitUntil:"domcontentloaded"});
    await is3d();
    await settings();
    assert.equal(await button("Driver").getAttribute("aria-pressed"), "true");
    assert.equal(await speed.inputValue(), "0.8");
    await button("Enable voice directions").waitFor();
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS", width, fallback ? "WebGL 2 unavailable" : "3D driver, 2D switch, speech and reload");
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args:["--enable-unsafe-swiftshader"] });
  try {
    await check(browser, 390, false);
    await check(browser, 1440, false);
    await check(browser, 390, true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
