# QuietSync

QuietSync is a small Chrome extension that mutes Netflix in the browser while an ad is playing and unmutes when the show comes back.

It does not block, skip or hide ads. It only turns the sound off for their duration. Not affiliated with Netflix.

## How it works

During an ad break, Netflix's web player shows a badge such as "Ad 1 of 5". Twice a second the extension checks the page text for that badge:

- while it is there, every video player on the page is muted;
- when it goes away, the players the extension muted are unmuted. If you muted the player yourself, it stays muted.

## Using it

- **Toolbar icon.** Shows a red **AD** badge while it is muting an ad, including in fullscreen. Hover over it for details.
- **On/off.** Click the toolbar icon to turn muting off (the badge shows **OFF**) and click again to turn it back on. The setting is kept across browser restarts.
- **Status pill.** A small pill in the top-left corner of the Netflix page shows the same state outside fullscreen. Click it to hide it until the next page load.
- **Debug logging.** Right-click the toolbar icon and tick "Debug logging". The Netflix tab's console (View > Developer > JavaScript Console) then logs each state change and warns when a short video plays with no ad badge found, listing nearby text that looks like a badge. That is what it looks like when Netflix rewords the badge, and the logged text is what `AD_PATTERN` in `extension/content.js` needs to match.

Tip: pin the extension (puzzle-piece icon in the toolbar > pin) so the badge is always visible.

## Install

The extension is not in the Chrome Web Store, so it is loaded from this folder.

1. Download this repository (Code > Download ZIP, then unzip) or clone it.
2. In Chrome, open `chrome://extensions`.
3. Turn on "Developer mode" (top right).
4. Click "Load unpacked" and choose the **`extension`** folder inside this repository (the one containing `manifest.json`).
5. Open or refresh Netflix.

After changing any file, click the reload arrow on the extension's card in `chrome://extensions` and refresh the Netflix tab.

Upgrading from 0.2: the files moved into `extension/`, so remove the old card in `chrome://extensions` and load the `extension` folder again.

## Tests

The tests load the real extension into Chromium and drive a fake player page served at a `netflix.com` address. The page is intercepted locally, so nothing is sent to Netflix and no account is needed. They cover muting and unmuting, leaving your own mutes alone, which badge texts count as an ad, the on/off toggle and toolbar badge, the pill, and debug logging.

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test
```

The tests check the extension's own logic. They cannot tell you whether Netflix still shows the "Ad 1 of 5" badge; debug logging is for that.

## Files

- `extension/manifest.json`: extension manifest (Manifest V3). Permissions: `storage` for the on/off and debug settings, `contextMenus` for the right-click menu. It runs only on `www.netflix.com` and collects nothing.
- `extension/content.js`: ad detection and muting on the Netflix page.
- `extension/background.js`: toolbar click, right-click menu and badge.
- `extension/icons/`: toolbar and extension icons.
- `test/`: the automated tests and the fake player page.

## Limits

- **Tested lightly against real Netflix:** confirmed muting ad breaks in Chrome on a Mac in December 2026, on one account (version 0.2; the detection logic is unchanged since).
- **It depends on Netflix's badge text.** If Netflix rewords or removes the "Ad 1 of 5" badge, detection stops. The badge on the toolbar icon staying blank during an ad is the sign; turn on debug logging to see what to match.
- **English only.** The badge is matched as English text, so other display languages need a different pattern.
- **Browser playback only.** It does nothing for the Netflix app on a TV, phone or streaming stick.

## Related

[roku-ad-mute](https://github.com/arouzati/roku-ad-mute) does the same job for HBO Max and Hulu on a Roku TV.
