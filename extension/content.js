// Ad Mute for Netflix: mutes the Netflix web player while an ad is playing.
//
// How it decides an ad is on: it looks for Netflix's own "Ad 1 of 5" badge text
// anywhere on the page. That is layout-independent on purpose, since Netflix's
// class names change often. isAdPlaying() is the only place that depends on it.
//
// Feedback:
// - The toolbar icon shows a red "AD" badge during an ad (works in fullscreen)
//   and "OFF" when the extension is turned off. background.js draws it from the
//   state this script reports.
// - A small status pill in the top-left corner of the page shows the same thing
//   outside fullscreen. Click the pill to hide it until the next page load.
//
// Settings (chrome.storage.local, changed from the toolbar icon):
// - enabled: click the icon to turn muting off and on.
// - debug: right-click the icon > "Debug logging". Logs state changes to this
//   tab's console, and flags short videos that play with no ad badge found, which
//   is what it looks like when Netflix rewords the badge.

// Matches "Ad 1 of 5", "Ads 2 of 3", "Ad1 of 5", "Ad · 1 of 5", "Ad 1/5".
const AD_PATTERN = /(?:^|[^a-z])Ads?\s*[·:|\-]?\s*\d+\s*(?:of|\/)\s*\d+/i;
const CHECK_EVERY_MS = 500;
// Debug only: a playing video this short, with no badge found, may be a missed ad.
const SUSPECT_AD_MAX_SECONDS = 120;

const mutedByUs = new Set(); // video elements WE muted (never ones you muted yourself)
const flaggedVideos = new WeakSet(); // debug: videos already reported as suspect
let pill = null;
let pillHidden = false;
let enabled = true;
let debug = false;
let lastReported = "";
let timer = null;

function log(...args) {
  if (debug) console.log("[ad-mute]", ...args);
}

function isAdPlaying() {
  return AD_PATTERN.test(document.body.innerText);
}

function showStatus(text, isAd) {
  if (pillHidden) return;
  if (!pill || !pill.isConnected) {
    pill = document.createElement("div");
    pill.style.cssText =
      "position:fixed;top:8px;left:8px;z-index:2147483647;padding:4px 8px;border-radius:6px;" +
      "font:12px/1.3 -apple-system,system-ui,sans-serif;color:#fff;cursor:pointer;opacity:.85";
    pill.title = "Ad Mute for Netflix (click to hide)";
    pill.dataset.adMutePill = "";
    pill.addEventListener("click", () => {
      pillHidden = true;
      pill.remove();
    });
    // Attach to <html>, not <body>, so the pill's own text never feeds isAdPlaying().
    document.documentElement.appendChild(pill);
  }
  pill.textContent = text;
  pill.style.background = isAd ? "#b3261e" : "#333";
}

function hideStatus() {
  if (pill) pill.remove();
}

// Tell background.js our state so it can set the toolbar badge. Sent only on change.
function report(state, players) {
  const key = `${state}:${players}`;
  if (key === lastReported) return;
  lastReported = key;
  log("state", state, `(${players} player${players === 1 ? "" : "s"})`);
  try {
    chrome.runtime.sendMessage({ type: "state", state, players }).catch(() => {});
  } catch (e) {
    // The extension was reloaded or removed; this copy of the script is orphaned.
    stop();
  }
}

function releaseOurMutes() {
  for (const v of mutedByUs) v.muted = false;
  mutedByUs.clear();
}

// Debug: describe a short playing video when no ad badge was found.
function flagSuspectVideos(videos) {
  for (const v of videos) {
    if (flaggedVideos.has(v)) continue;
    const d = v.duration;
    if (v.paused || !Number.isFinite(d) || d <= 0 || d > SUSPECT_AD_MAX_SECONDS) continue;
    flaggedVideos.add(v);
    const candidates = document.body.innerText
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s && s.length < 80 && (/\bads?\b/i.test(s) || /\d+\s*(of|\/)\s*\d+/i.test(s)))
      .slice(0, 10);
    console.warn(
      `[ad-mute] A ${Math.round(d)}s video is playing but no ad badge matched. ` +
        "If this is an ad, Netflix may have changed the badge text. Lines that look close:",
      candidates.length ? candidates : "(none)"
    );
  }
}

function check() {
  if (!chrome.runtime || !chrome.runtime.id) return stop(); // orphaned after extension reload

  const videos = [...document.querySelectorAll("video")];

  if (!enabled) {
    releaseOurMutes();
    hideStatus();
    report("off", videos.length);
    return;
  }

  if (videos.length === 0) {
    mutedByUs.clear();
    hideStatus();
    report("idle", 0);
    return;
  }

  const players = `${videos.length} player${videos.length === 1 ? "" : "s"}`;
  if (isAdPlaying()) {
    // Netflix can play the ad in a second <video> beside the paused show, so mute
    // every player on the page, and re-apply each tick in case the page unmutes.
    for (const v of videos) {
      if (!v.muted) {
        v.muted = true;
        mutedByUs.add(v);
      }
    }
    showStatus(`ad-mute: AD, muted (${players})`, true);
    report("ad", videos.length);
  } else {
    // Only undo our own mutes. If you muted the player yourself, it stays muted.
    releaseOurMutes();
    showStatus(`ad-mute: on (${players})`, false);
    report("on", videos.length);
    if (debug) flagSuspectVideos(videos);
  }
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.enabled) enabled = changes.enabled.newValue !== false;
  if (changes.debug) {
    debug = !!changes.debug.newValue;
    console.log(`[ad-mute] debug logging ${debug ? "on" : "off"}`);
  }
  check();
});

// Load settings before the first check, so a turned-off extension never mutes.
chrome.storage.local.get({ enabled: true, debug: false }).then((s) => {
  enabled = s.enabled;
  debug = s.debug;
  log("loaded", s);
  check();
  timer = setInterval(check, CHECK_EVERY_MS);
});
