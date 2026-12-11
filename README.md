# netflix-ad-mute-ext

A small Chrome extension that mutes Netflix in the browser while an ad is playing and unmutes when the show comes back.

It does not block, skip or hide ads. It only turns the sound off for their duration.

## How it works

During an ad break, Netflix's web player shows a badge such as "Ad 1 of 5". Twice a second the extension checks the page text for that badge:

- while it is there, every video player on the page is muted;
- when it goes away, the players the extension muted are unmuted. If you muted the player yourself, it stays muted.

A small status pill in the top-left corner of the page shows what it is doing: grey "ad-mute: on" normally, red "ad-mute: AD, muted" during an ad. Click the pill to hide it until the next page load. The pill is not visible in fullscreen.

## Install

The extension is not in the Chrome Web Store, so it is loaded from this folder.

1. Download this repository (Code > Download ZIP, then unzip) or clone it.
2. In Chrome, open `chrome://extensions`.
3. Turn on "Developer mode" (top right).
4. Click "Load unpacked" and choose the folder containing `manifest.json`.
5. Open or refresh Netflix.

After changing any file, click the reload arrow on the extension's card in `chrome://extensions` and refresh the Netflix tab.

## Limits

- **Tested lightly:** confirmed muting ad breaks in Chrome on a Mac in December 2026, on one account.
- **It depends on Netflix's badge text.** If Netflix rewords or removes the "Ad 1 of 5" badge, detection stops and `AD_PATTERN` in `content.js` needs updating. The pill staying grey during an ad is the sign.
- **English only.** The badge is matched as English text, so other display languages need a different pattern.
- **Browser playback only.** It does nothing for the Netflix app on a TV, phone or streaming stick.

## Related

[roku-ad-mute](https://github.com/arouzati/roku-ad-mute) does the same job for HBO Max and Hulu on a Roku TV.
