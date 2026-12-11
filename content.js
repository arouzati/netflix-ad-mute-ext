// Netflix Ad Mute: mutes the Netflix web player while an ad is playing.
//
// How it decides an ad is on: it looks for Netflix's own "Ad 1 of 5" badge text
// anywhere on the page. That is layout-independent on purpose, since Netflix's
// class names change often. isAdPlaying() is the only place that depends on it.
//
// A small status pill in the top-left corner shows what the extension is doing,
// so you can tell at a glance whether it is loaded, whether it saw the ad, and
// how many video players it muted. Click the pill to hide it.

// Matches "Ad 1 of 5", "Ads 2 of 3", "Ad1 of 5", "Ad · 1 of 5", "Ad 1/5".
const AD_PATTERN = /(?:^|[^a-z])Ads?\s*[·:|\-]?\s*\d+\s*(?:of|\/)\s*\d+/i;
const CHECK_EVERY_MS = 500;

const mutedByUs = new Set(); // video elements WE muted (never ones you muted yourself)
let pill = null;
let pillHidden = false;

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
    pill.title = "Netflix Ad Mute (click to hide)";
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

function check() {
  const videos = [...document.querySelectorAll("video")];
  if (videos.length === 0) {
    mutedByUs.clear();
    if (pill) pill.remove();
    return;
  }

  if (isAdPlaying()) {
    // Netflix can play the ad in a second <video> beside the paused show, so mute
    // every player on the page, and re-apply each tick in case the page unmutes.
    for (const v of videos) {
      if (!v.muted) {
        v.muted = true;
        mutedByUs.add(v);
      }
    }
    showStatus(`ad-mute: AD, muted (${videos.length} player${videos.length === 1 ? "" : "s"})`, true);
  } else {
    // Only undo our own mutes. If you muted the player yourself, it stays muted.
    for (const v of mutedByUs) v.muted = false;
    mutedByUs.clear();
    showStatus(`ad-mute: on (${videos.length} player${videos.length === 1 ? "" : "s"})`, false);
  }
}

setInterval(check, CHECK_EVERY_MS);
