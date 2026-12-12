# userscripts

Tampermonkey userscripts for Microsoft Edge (also works in Chrome, Firefox, Safari and any other Tampermonkey host).

## Install

Click an install link while Tampermonkey is enabled. Tampermonkey opens its install page; confirm to add the script.

| Script | Install |
| --- | --- |
| [BibleGateway Audio - Fine Playback Speed](#biblegateway-audio---fine-playback-speed) | [install](https://raw.githubusercontent.com/TestaAnon/userscripts/main/biblegateway-audio-fine-playback-speed.user.js) |
| [CHZZK Live: Keep 1.00x (No Auto Catch-Up)](#chzzk-live-keep-100x-no-auto-catch-up) | [install](https://raw.githubusercontent.com/TestaAnon/userscripts/main/chzzk-live-keep-1.00x.user.js) |

---

## BibleGateway Audio - Fine Playback Speed

`biblegateway-audio-fine-playback-speed.user.js` · v1.0.0 · runs on `https://www.biblegateway.com/audio*`

Adds fine-grained playback speed control to the BibleGateway audio player.

- 0.05x steps from 0.5x to 3x, in place of the site's six fixed options.
- Slider, `-` / `+` buttons and quick presets (1.05x, 1.1x, 1.15x, 1.2x, 1.3x, 1.4x).
- `[` and `]` keyboard shortcuts for one step down or up.
- Writes the site's own `bg-audio-rate` cookie and a local backup, so the chosen speed survives chapter and page changes.

## CHZZK Live: Keep 1.00x (No Auto Catch-Up)

`chzzk-live-keep-1.00x.user.js` · v1.0.0 · runs on `https://chzzk.naver.com/*` and `https://*.chzzk.naver.com/*`

Keeps CHZZK live streams at 1.00x and blocks the automatic 1.03x speed-up the player applies once playback delay passes its latency threshold.

- Patches `HTMLMediaElement.prototype.playbackRate` and `defaultPlaybackRate` before the page runs, which also covers the `<video>` element inside the player's shadow root.
- A `ratechange` listener restores 1.00x if a rate change slips past the patched setter.
- `LOCK_RATE` and `AUTO_RATE_ABOVE` at the top of the script are the two knobs, for example `AUTO_RATE_ABOVE = 1.2` if another tool of yours speeds live streams up on purpose.

## License

MIT
