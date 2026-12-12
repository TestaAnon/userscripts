// ==UserScript==
// @name         BibleGateway Audio - Fine Playback Speed
// @namespace    https://www.biblegateway.com/
// @version      1.0.0
// @description  Adds fine-grained playback speed control (0.05x steps from 0.5x to 3x) to the BibleGateway audio player: slider, +/- buttons, quick presets and [ ] keyboard shortcuts.
// @match        https://www.biblegateway.com/audio*
// @run-at       document-idle
// @grant        none
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Configuration
   * ------------------------------------------------------------------ */

  const MIN_RATE = 0.5;
  const MAX_RATE = 3;
  const STEP = 0.05;

  // BibleGateway keeps its own playback speed in this cookie and reads it back
  // on every page load, so writing it keeps our choice across chapters/pages.
  const SITE_COOKIE = 'bg-audio-rate';
  const LOCAL_KEY = 'bgfs-rate'; // our own backup copy

  const PANEL_ID = 'bgfs-panel';

  // Extra values that sit between the six fixed options in the site's menu.
  const PRESETS = [1.05, 1.1, 1.15, 1.2, 1.3, 1.4];

  /* ------------------------------------------------------------------ *
   *  Small helpers
   * ------------------------------------------------------------------ */

  const clamp = (n) => Math.min(MAX_RATE, Math.max(MIN_RATE, n));
  const roundRate = (n) => Math.round(n * 100) / 100;
  const sameRate = (a, b) => Math.abs(a - b) < 0.001;
  const formatRate = (n) => String(roundRate(n)) + 'x';

  function readCookie(name) {
    try {
      if (window.Cookies && typeof window.Cookies.get === 'function') {
        const viaSite = window.Cookies.get(name);
        if (viaSite != null && viaSite !== '') return viaSite;
      }
    } catch (e) { /* ignore */ }

    const pattern = new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)');
    const match = document.cookie.match(pattern);
    return match ? decodeURIComponent(match[1]) : undefined;
  }

  function writeCookie(name, value) {
    const expires = new Date(Date.now() + 365 * 864e5).toUTCString();
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    // Same domain/path as the site's own cookie helper, so both agree.
    document.cookie =
      name + '=' + encodeURIComponent(value) +
      '; expires=' + expires +
      '; path=/; domain=.biblegateway.com; SameSite=Lax' + secure;
  }

  function readInitialRate() {
    let value = NaN;
    try {
      value = parseFloat(localStorage.getItem(LOCAL_KEY));
    } catch (e) { /* ignore */ }

    if (!Number.isFinite(value)) {
      value = parseFloat(readCookie(SITE_COOKIE));
    }

    return Number.isFinite(value) ? clamp(roundRate(value)) : 1;
  }

  function persistRate(rate) {
    try {
      localStorage.setItem(LOCAL_KEY, String(rate));
    } catch (e) { /* ignore */ }
    try {
      writeCookie(SITE_COOKIE, String(rate));
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   *  State
   * ------------------------------------------------------------------ */

  let rate = readInitialRate();   // the speed this script wants
  let writing = false;            // true while we are the one changing playbackRate
  let presetClickAt = 0;          // timestamp of the last click on a built-in option

  /* ------------------------------------------------------------------ *
   *  Audio element
   * ------------------------------------------------------------------ */

  function getAudio() {
    return document.getElementById('audio-player-element') || document.querySelector('audio');
  }

  function applyRate(next, options) {
    const persist = !options || options.persist !== false;

    rate = clamp(roundRate(next));

    const audio = getAudio();
    if (audio) {
      writing = true;
      try {
        audio.defaultPlaybackRate = rate;
        audio.playbackRate = rate;
        // Keep voices natural (this is the browser default, set explicitly for safety).
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        else if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
        else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      } catch (e) {
        /* ignore: some streams briefly refuse a rate change */
      } finally {
        writing = false;
      }
    }

    updateSiteLabel();
    syncPanel();

    if (persist) persistRate(rate);
  }

  function updateSiteLabel() {
    const label = document.querySelector('.speed-value');
    const text = formatRate(rate);
    if (label && label.textContent !== text) label.textContent = text;
  }

  /* ------------------------------------------------------------------ *
   *  Panel UI
   * ------------------------------------------------------------------ */

  function buildPanel() {
    const panel = document.createElement('div');
    panel.id = PANEL_ID;

    const presetButtons = PRESETS.map(
      (value) => '<button type="button" class="bgfs-preset" data-rate="' + value + '">' + formatRate(value) + '</button>'
    ).join('');

    panel.title = 'Tip: press [ or ] to change speed';

    panel.innerHTML =
      '<div class="bgfs-head">' +
        '<span class="bgfs-heading">Fine speed</span>' +
        '<span class="bgfs-readout" aria-live="polite">' + formatRate(rate) + '</span>' +
      '</div>' +
      '<div class="bgfs-controls">' +
        '<button type="button" class="bgfs-btn" data-step="-' + STEP + '" aria-label="Slower by ' + STEP + 'x">\u2212</button>' +
        '<input class="bgfs-range" type="range" min="' + MIN_RATE + '" max="' + MAX_RATE + '" step="' + STEP + '" value="' + rate + '" aria-label="Playback speed">' +
        '<button type="button" class="bgfs-btn" data-step="' + STEP + '" aria-label="Faster by ' + STEP + 'x">+</button>' +
      '</div>' +
      '<div class="bgfs-scale"><span>' + MIN_RATE + 'x</span><span>' + MAX_RATE + 'x</span></div>' +
      '<div class="bgfs-presets">' + presetButtons + '</div>';

    return panel;
  }

  function syncPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;

    const readout = panel.querySelector('.bgfs-readout');
    if (readout) readout.textContent = formatRate(rate);

    const range = panel.querySelector('.bgfs-range');
    if (range) {
      range.value = String(rate);
      range.setAttribute('aria-valuetext', formatRate(rate));
    }

    panel.querySelectorAll('[data-step]').forEach((button) => {
      const next = roundRate(rate + parseFloat(button.dataset.step));
      button.disabled = next < MIN_RATE - 1e-9 || next > MAX_RATE + 1e-9;
    });

    panel.querySelectorAll('[data-rate]').forEach((button) => {
      button.classList.toggle('is-active', sameRate(parseFloat(button.dataset.rate), rate));
    });
  }

  function handlePanelClick(target) {
    const stepButton = target.closest('[data-step]');
    if (stepButton && !stepButton.disabled) {
      applyRate(rate + parseFloat(stepButton.dataset.step));
      return;
    }

    const presetButton = target.closest('[data-rate]');
    if (presetButton) {
      applyRate(parseFloat(presetButton.dataset.rate));
    }
  }

  /* ------------------------------------------------------------------ *
   *  Keep the site's own menu in sync with us
   * ------------------------------------------------------------------ */

  // The site binds click handlers to every div inside .playback-speed (including
  // this panel) and to the player area. A capture listener on the dropdown stops
  // our own controls from triggering those handlers and from closing the menu
  // halfway through a slider drag.
  function installDropdownGuard(dropdown) {
    if (dropdown.dataset.bgfsGuard === '1') return;
    dropdown.dataset.bgfsGuard = '1';

    dropdown.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (target.closest('#' + PANEL_ID)) {
        event.stopPropagation();
        handlePanelClick(target);
        return;
      }

      // One of the site's six built-in options: let it run, then adopt the value.
      if (target.closest('[data-value]')) {
        presetClickAt = Date.now();
      }
    }, true);

    dropdown.addEventListener('input', (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.classList.contains('bgfs-range')) {
        event.stopPropagation();
        applyRate(parseFloat(target.value));
      }
    }, true);

    dropdown.addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('#' + PANEL_ID)) {
        event.stopPropagation();
      }
    }, true);

    // The menu opens upwards. Our extra controls make it taller, so cap it to
    // the space above and let it scroll instead of leaving the viewport.
    new MutationObserver(() => fitDropdown(dropdown)).observe(dropdown, {
      attributes: true,
      attributeFilter: ['class']
    });
  }

  function fitDropdown(dropdown) {
    const menu = dropdown || document.querySelector('.playback-speed');
    if (!menu || menu.classList.contains('hidden')) return;

    const wrapper = menu.closest('.playback-speed-wrapper');
    if (!wrapper) return;

    const spaceAbove = wrapper.getBoundingClientRect().top - 12;
    const fullHeight = menu.scrollHeight;
    const maxHeight = Math.max(180, Math.min(fullHeight, spaceAbove));

    const scrolls = fullHeight > maxHeight;
    menu.style.maxHeight = maxHeight + 'px';
    menu.style.overflowY = scrolls ? 'auto' : '';
    menu.classList.toggle('bgfs-scrollable', scrolls);
  }

  window.addEventListener('resize', () => fitDropdown());

  /* ------------------------------------------------------------------ *
   *  Following the audio element (chapters, continuous play, reloads)
   * ------------------------------------------------------------------ */

  const boundAudio = new WeakSet();

  function bindAudio(audio) {
    if (!audio || boundAudio.has(audio)) return;
    boundAudio.add(audio);

    audio.addEventListener('loadedmetadata', () => {
      if (!sameRate(audio.playbackRate, rate)) applyRate(rate, { persist: false });
    });

    audio.addEventListener('play', () => {
      if (!sameRate(audio.playbackRate, rate)) applyRate(rate, { persist: false });
    });

    audio.addEventListener('ratechange', () => {
      if (writing) return;
      if (sameRate(audio.playbackRate, rate)) return;

      if (presetClickAt && Date.now() - presetClickAt < 1000) {
        // The user picked one of the site's own options; follow it.
        presetClickAt = 0;
        applyRate(audio.playbackRate);
      } else {
        // Something reset the player (new chapter, late init): put our speed back.
        applyRate(rate, { persist: false });
      }
    });
  }

  /* ------------------------------------------------------------------ *
   *  Injection
   * ------------------------------------------------------------------ */

  function ensureInjected() {
    const dropdown = document.querySelector('.playback-speed');
    if (!dropdown) return;

    const audio = getAudio();
    bindAudio(audio);

    if (!dropdown.querySelector('#' + PANEL_ID)) {
      const heading = dropdown.querySelector('.dropdown-heading');
      const panel = buildPanel();
      dropdown.insertBefore(panel, heading ? heading.nextSibling : dropdown.firstChild);
      installDropdownGuard(dropdown);
      syncPanel();
      fitDropdown(dropdown);
    }

    if (audio && !sameRate(audio.playbackRate, rate)) {
      applyRate(rate, { persist: false });
    } else {
      updateSiteLabel();
    }
  }

  /* ------------------------------------------------------------------ *
   *  Keyboard shortcuts
   * ------------------------------------------------------------------ */

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.isContentEditable) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    }

    const slower = event.key === '[' || event.code === 'BracketLeft';
    const faster = event.key === ']' || event.code === 'BracketRight';
    if (!slower && !faster) return;

    event.preventDefault();
    applyRate(rate + (faster ? STEP : -STEP));
  }, true);

  /* ------------------------------------------------------------------ *
   *  Styling
   * ------------------------------------------------------------------ */

  const style = document.createElement('style');
  style.textContent = [
    '#bgfs-panel {',
    '  --bgfs-line: var(--neutral-200-gray-color, #ccd1d7);',
    '  --bgfs-soft: var(--neutral-50-gray-color, #f3f4f5);',
    '  --bgfs-accent: var(--primary-link-color, #126abb);',
    '  border-bottom: 1px solid var(--bgfs-line);',
    '  cursor: default;',
    '  padding: 9px 16px 11px;',
    '  text-align: left;',
    '  white-space: normal;',
    '  width: 236px;',
    '}',
    '#bgfs-panel:hover { background-color: inherit; color: inherit; }',
    '#bgfs-panel .bgfs-head {',
    '  align-items: baseline;',
    '  display: flex;',
    '  justify-content: space-between;',
    '  padding: 0 0 6px;',
    '}',
    '#bgfs-panel .bgfs-heading {',
    '  color: var(--neutral-500-gray-color, #5b6670);',
    '  font-size: 1.1rem;',
    '  font-weight: 600;',
    '  letter-spacing: .04em;',
    '  text-transform: uppercase;',
    '}',
    '#bgfs-panel .bgfs-controls {',
    '  align-items: center;',
    '  display: flex;',
    '  gap: 8px;',
    '  justify-content: space-between;',
    '}',
    '#bgfs-panel button {',
    '  font-family: inherit;',
    '  margin: 0;',
    '}',
    '#bgfs-panel .bgfs-btn {',
    '  align-items: center;',
    '  background: transparent;',
    '  border: 1px solid var(--bgfs-line);',
    '  border-radius: 6px;',
    '  color: inherit;',
    '  cursor: pointer;',
    '  display: inline-flex;',
    '  flex: 0 0 auto;',
    '  font-size: 1.6rem;',
    '  height: 26px;',
    '  justify-content: center;',
    '  line-height: 1;',
    '  padding: 0;',
    '  width: 28px;',
    '}',
    '#bgfs-panel .bgfs-btn:hover:not(:disabled) { border-color: currentColor; }',
    '#bgfs-panel .bgfs-btn:disabled { cursor: default; opacity: .35; }',
    '#bgfs-panel .bgfs-readout {',
    '  font-size: 1.7rem;',
    '  font-variant-numeric: tabular-nums;',
    '  font-weight: 600;',
    '  text-align: right;',
    '}',
    '#bgfs-panel .bgfs-range {',
    '  -webkit-appearance: none;',
    '  appearance: none;',
    '  background: transparent;',
    '  cursor: pointer;',
    '  flex: 1 1 auto;',
    '  height: 20px;',
    '  margin: 0;',
    '  padding: 0;',
    '  width: auto;',
    '}',
    '#bgfs-panel .bgfs-range::-webkit-slider-runnable-track {',
    '  background: var(--bgfs-line);',
    '  border-radius: 2px;',
    '  height: 4px;',
    '}',
    '#bgfs-panel .bgfs-range::-webkit-slider-thumb {',
    '  -webkit-appearance: none;',
    '  background: var(--bgfs-accent);',
    '  border: 0;',
    '  border-radius: 50%;',
    '  height: 16px;',
    '  margin-top: -6px;',
    '  width: 16px;',
    '}',
    '#bgfs-panel .bgfs-range::-moz-range-track {',
    '  background: var(--bgfs-line);',
    '  border-radius: 2px;',
    '  height: 4px;',
    '}',
    '#bgfs-panel .bgfs-range::-moz-range-thumb {',
    '  background: var(--bgfs-accent);',
    '  border: 0;',
    '  border-radius: 50%;',
    '  height: 16px;',
    '  width: 16px;',
    '}',
    '#bgfs-panel .bgfs-range:focus-visible {',
    '  border-radius: 4px;',
    '  outline: 2px solid var(--bgfs-accent);',
    '  outline-offset: 2px;',
    '}',
    '#bgfs-panel .bgfs-scale {',
    '  color: var(--neutral-500-gray-color, #5b6670);',
    '  display: flex;',
    '  font-size: 1rem;',
    '  justify-content: space-between;',
    '  margin-top: -3px;',
    '  padding: 0 2px;',
    '}',
    '#bgfs-panel .bgfs-presets {',
    '  display: grid;',
    '  gap: 4px;',
    '  grid-template-columns: repeat(6, 1fr);',
    '  margin-top: 6px;',
    '}',
    '#bgfs-panel .bgfs-preset {',
    '  background: var(--bgfs-soft);',
    '  border: 1px solid transparent;',
    '  border-radius: 5px;',
    '  color: inherit;',
    '  cursor: pointer;',
    '  font-size: 1rem;',
    '  font-variant-numeric: tabular-nums;',
    '  padding: 4px 0;',
    '}',
    '#bgfs-panel .bgfs-preset:hover,',
    '#bgfs-panel .bgfs-preset.is-active {',
    '  background: var(--bgfs-accent);',
    '  color: #fff;',
    '}',
    '.playback-speed.bgfs-scrollable {',
    '  overscroll-behavior: contain;',
    '  scrollbar-color: var(--neutral-300-gray-color, #a8b1b9) transparent;',
    '  scrollbar-width: thin;',
    '}',
    '.playback-speed.bgfs-scrollable::-webkit-scrollbar { width: 8px; }',
    '.playback-speed.bgfs-scrollable::-webkit-scrollbar-thumb {',
    '  background: var(--neutral-300-gray-color, #a8b1b9);',
    '  border-radius: 4px;',
    '}',
    '.playback-speed.bgfs-scrollable::-webkit-scrollbar-track { background: transparent; }'
  ].join('\n');
  document.head.appendChild(style);

  /* ------------------------------------------------------------------ *
   *  Go
   * ------------------------------------------------------------------ */

  ensureInjected();
  [50, 300, 1000, 2500].forEach((delay) => setTimeout(ensureInjected, delay));
  setInterval(ensureInjected, 1000);
})();
