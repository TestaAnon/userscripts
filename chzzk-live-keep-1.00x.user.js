// ==UserScript==
// @name         CHZZK Live: Keep 1.00x (No Auto Catch-Up)
// @name:ko      CHZZK 라이브: 1배속 고정 (자동 따라잡기 차단)
// @namespace    https://chzzk.naver.com/
// @version      1.0.0
// @description  Keeps CHZZK live streams at 1.00x and blocks the automatic 1.03x speed-up that the player applies when the playback delay passes its latency threshold.
// @description:ko  치지직 라이브 재생 속도를 1.00배속으로 고정하여, 지연이 기준을 넘을 때 플레이어가 자동으로 적용하는 1.03배속 따라잡기를 차단합니다.
// @match        https://chzzk.naver.com/*
// @match        https://*.chzzk.naver.com/*
// @run-at       document-start
// @grant        none
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  // ---------------------------------------------------------------- settings
  // The speed the script enforces on live media.
  const LOCK_RATE = 1;

  // Any rate above this value is treated as the player's automatic catch-up.
  // Raise this value (for example to 1.2) if another tool of yours is meant
  // to speed live streams up on purpose.
  const AUTO_RATE_ABOVE = 1;

  // -------------------------------------------------------------------- setup
  // The live <video> element is created inside the player's shadow root, so it
  // cannot be reached with a document selector. Patching the HTMLMediaElement
  // prototype instead covers every media element, including future ones, and
  // the assignment is blocked before the browser applies it.
  //
  // @grant none is required: the patch has to live in the page's own context,
  // not in the userscript manager's isolated sandbox.
  const mediaPrototype = HTMLMediaElement.prototype;
  const rateProperty = Object.getOwnPropertyDescriptor(mediaPrototype, 'playbackRate');
  const defaultRateProperty = Object.getOwnPropertyDescriptor(mediaPrototype, 'defaultPlaybackRate');

  if (!rateProperty || typeof rateProperty.get !== 'function' || typeof rateProperty.set !== 'function') {
    return;
  }

  const readRate = rateProperty.get;
  const writeRate = rateProperty.set;
  const readDefaultRate = defaultRateProperty && defaultRateProperty.get;
  const writeDefaultRate = defaultRateProperty && defaultRateProperty.set;

  // A live stream has no finite duration. The route test covers the moment
  // before the metadata arrives and the mini player that keeps playing after
  // client-side navigation away from the live page.
  function isLiveMedia(element) {
    if (!(element instanceof HTMLMediaElement)) return false;
    if (element.duration === Infinity) return true;
    return location.pathname.startsWith('/live/');
  }

  function isCatchUpRate(value) {
    const rate = Number(value);
    return Number.isFinite(rate) && rate > AUTO_RATE_ABOVE;
  }

  // ------------------------------------------------------- playback rate lock
  Object.defineProperty(mediaPrototype, 'playbackRate', {
    configurable: true,
    enumerable: rateProperty.enumerable,
    get: function () {
      return readRate.call(this);
    },
    set: function (value) {
      // The player raises the rate above real time to reduce the delay.
      // Dropping the assignment leaves the stream at its current speed.
      if (isLiveMedia(this) && isCatchUpRate(value)) return;
      writeRate.call(this, value);
    },
  });

  // defaultPlaybackRate is reapplied by the browser whenever the media source
  // is reloaded, so it is locked for the same reason.
  if (typeof readDefaultRate === 'function' && typeof writeDefaultRate === 'function') {
    Object.defineProperty(mediaPrototype, 'defaultPlaybackRate', {
      configurable: true,
      enumerable: defaultRateProperty.enumerable,
      get: function () {
        return readDefaultRate.call(this);
      },
      set: function (value) {
        if (isLiveMedia(this) && isCatchUpRate(value)) return;
        writeDefaultRate.call(this, value);
      },
    });
  }

  // ------------------------------------------------------------ safety net
  // Restores normal speed if a rate change bypasses the patched setter (for
  // example through an instance-level property definition). Media events are
  // not composed, so this listener only receives events from elements in the
  // regular document tree; the setter above is the primary mechanism and
  // covers the shadow-DOM player as well.
  document.addEventListener(
    'ratechange',
    function (event) {
      const media = event.target;
      if (!isLiveMedia(media)) return;
      if (readRate.call(media) > AUTO_RATE_ABOVE) {
        writeRate.call(media, LOCK_RATE);
      }
    },
    true
  );
})();
