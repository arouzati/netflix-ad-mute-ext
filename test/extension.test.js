// End-to-end tests: loads the real extension into Chromium and serves a fake
// player page at a netflix.com URL (intercepted locally; nothing goes to Netflix).
//
// Run: npm test   (first time: npm install && npx playwright install chromium)
//
// These check the extension's own logic. They cannot tell you whether Netflix
// still shows the "Ad 1 of 5" badge; turn on debug logging for that.

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { chromium } = require("playwright");

const EXT = path.resolve(__dirname, "..", "extension");
const FIXTURE = fs.readFileSync(path.join(__dirname, "fixture.html"), "utf8");
const URL = "https://www.netflix.com/watch/12345";

let context, worker, userDataDir;

before(async () => {
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "quietsync-test-"));
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium", // full Chromium: the headless shell cannot load extensions
    // Optional: point at an already-installed Chromium instead of Playwright's own.
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: [
      `--disable-extensions-except=${EXT}`,
      `--load-extension=${EXT}`,
      "--autoplay-policy=no-user-gesture-required", // let the fake player play() unmuted
      // Every page request is answered locally by context.route() below, but Chromium
      // still opens connections to the host on its own (preconnect). Keep the test
      // browser off the real network so it never contacts Netflix.
      "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
  });
  await context.route("https://www.netflix.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: FIXTURE })
  );
  worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
});

after(async () => {
  await context?.close();
  fs.rmSync(userDataDir, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const p of context.pages()) await p.close();
  await worker.evaluate(() => chrome.storage.local.set({ enabled: true, debug: false }));
  await worker.evaluate(() => self.quietSync.setEnabled(true));
});

async function openPlayer() {
  const page = await context.newPage();
  await page.goto(URL);
  await page.waitForFunction(() => document.querySelector("[data-quietsync-pill]"));
  return page;
}

// Poll until fn() deep-equals expected, or fail with the last value seen.
async function eventually(fn, expected, timeout = 4000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await fn();
    try {
      assert.deepEqual(last, expected);
      return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.deepEqual(last, expected);
}

const muted = (page) => () => page.evaluate(() => fake.muted());
const pill = (page) => () => page.evaluate(() => fake.pillText());
const badge = () =>
  worker.evaluate(async () => {
    // Tests keep exactly one tab open. (Filtering by URL would need the "tabs" permission.)
    const tabs = await chrome.tabs.query({});
    return chrome.action.getBadgeText({ tabId: tabs[tabs.length - 1].id });
  });

test("mutes every player during an ad and unmutes after", async () => {
  const page = await openPlayer();
  await eventually(muted(page), [false, false]);
  await eventually(pill(page), "QuietSync: on (2 players)");

  await page.evaluate(() => fake.showAd(1, 3));
  await eventually(muted(page), [true, true]);
  await eventually(pill(page), "QuietSync: AD, muted (2 players)");
  await eventually(badge, "AD");

  await page.evaluate(() => fake.endAd());
  await eventually(muted(page), [false, false]);
  await eventually(badge, "");
});

test("a player you muted yourself stays muted after the ad", async () => {
  const page = await openPlayer();
  await page.evaluate(() => (document.getElementById("show").muted = true));
  await page.evaluate(() => fake.showAd());
  await eventually(muted(page), [true, true]);
  await page.evaluate(() => fake.endAd());
  await eventually(muted(page), [true, false]);
});

test("re-mutes if the page unmutes during the ad", async () => {
  const page = await openPlayer();
  await page.evaluate(() => fake.showAd());
  await eventually(muted(page), [true, true]);
  await page.evaluate(() => (document.getElementById("ad").muted = false));
  await eventually(muted(page), [true, true]);
});

test("badge text variants that count as an ad", async () => {
  const page = await openPlayer();
  for (const text of ["Ad 1 of 5", "Ads 2 of 3", "Ad1 of 5", "Ad · 1 of 5", "Ad 1/5", "AD 3 OF 4"]) {
    await page.evaluate((t) => fake.setOverlay(t), text);
    await eventually(muted(page), [true, true]).catch(() => assert.fail(`not detected: "${text}"`));
    await page.evaluate(() => fake.endAd());
    await eventually(muted(page), [false, false]);
  }
});

test("text that must not count as an ad", async () => {
  const page = await openPlayer();
  for (const text of ["Bad 1 of 5", "Episode 1 of 5", "Read 2 of 3", "Ad-free plan"]) {
    await page.evaluate((t) => fake.setOverlay(t), text);
    await new Promise((r) => setTimeout(r, 1200)); // a couple of checks
    assert.deepEqual(await muted(page)(), [false, false], `false positive: "${text}"`);
  }
});

test("turning it off unmutes and shows OFF; turning it on mutes again", async () => {
  const page = await openPlayer();
  await page.evaluate(() => fake.showAd());
  await eventually(muted(page), [true, true]);

  const now = await worker.evaluate(() => self.quietSync.toggleEnabled());
  assert.equal(now, false);
  await eventually(muted(page), [false, false]);
  await eventually(badge, "OFF");
  await eventually(pill(page), null);

  await worker.evaluate(() => self.quietSync.toggleEnabled());
  await eventually(muted(page), [true, true]);
  await eventually(badge, "AD");
});

test("when off before the page loads, it never mutes", async () => {
  await worker.evaluate(() => self.quietSync.setEnabled(false));
  const page = await context.newPage();
  await page.goto(URL);
  await page.evaluate(() => fake.showAd());
  await new Promise((r) => setTimeout(r, 1500));
  assert.deepEqual(await muted(page)(), [false, false]);
  await eventually(badge, "OFF");
});

test("clicking the pill hides it", async () => {
  const page = await openPlayer();
  await page.click("[data-quietsync-pill]");
  await page.evaluate(() => fake.showAd());
  await eventually(muted(page), [true, true]); // still mutes
  assert.equal(await pill(page)(), null);
});

test("debug logging flags a short video playing with no badge", async () => {
  await worker.evaluate(() => chrome.storage.local.set({ debug: true }));
  const page = await openPlayer();
  const warnings = [];
  page.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await page.evaluate(() => fake.setOverlay("Anzeige 1 von 3")); // e.g. a reworded badge
  await page.evaluate(() => fake.fakePlaying("ad", 30));
  await eventually(() => warnings.some((w) => w.includes("30s video is playing")), true);
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(warnings.length, 1, "each video is reported once");
});

test("debug logging off: no warnings", async () => {
  const page = await openPlayer();
  const warnings = [];
  page.on("console", (m) => m.type() === "warning" && warnings.push(m.text()));
  await page.evaluate(() => fake.fakePlaying("ad", 30));
  await new Promise((r) => setTimeout(r, 1200));
  assert.deepEqual(warnings, []);
});
