// ==UserScript==
// @name         Video OLED shift (YouTube, Nebula)
// @description  Slowly drifts the video 1px at a time inside the letterbox/pillarbox bars to reduce OLED burn-in
// @match        https://www.youtube.com/*
// @match        https://nebula.tv/*
// @match        https://*.nebula.tv/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  // ---- config ----
  const RANGE = 100;                    // max px from center. 0 = bounce between the screen edges
  const INTERVAL = 30;                  // seconds per 1px step. 0 = static random offset per video
  const START_CENTERED = false;         // start every video at center instead of a random offset
  const START_RANDOM_DIRECTION = false; // false = first head toward center
  // Generic (non-YouTube) sites: extra elements to shift along with the video, e.g. site-drawn subtitles.
  // CSS selectors. Nebula draws its subtitles in a container marked with data-subtitles-container.
  const EXTRA_SELECTORS = ['[data-subtitles-container]'];

  const IS_YT = location.hostname === 'www.youtube.com';
  const $ = (s) => document.querySelector(s);
  const rndInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const rndSign = () => (Math.random() < 0.5 ? -1 : 1);

  // { pos (px from center), dir (+1/-1) }. null = pick a new start on the next apply().
  let state = null;

  if (IS_YT) {
    const style = document.createElement('style');
    style.textContent = `
      #movie_player .html5-video-container,
      #movie_player .ytp-caption-window-container,
      #movie_player .ytp-ce-element {
        translate: var(--shift-x, 0px) var(--shift-y, 0px);
      }
      #movie_player .ytp-caption-window-container { z-index: 40; }
    `;
    document.head.append(style);
  } else if (EXTRA_SELECTORS.length) {
    const style = document.createElement('style');
    style.textContent = `
      ${EXTRA_SELECTORS.join(',\n      ')} {
        translate: var(--shift-x, 0px) var(--shift-y, 0px);
      }
    `;
    document.head.append(style);
  }

  // ---- per-site targets ----
  // Each returns { el, boxW, boxH, picW, picH, watch, set(x, y) } or null:
  //   box = area the picture can move around in, pic = the picture itself.

  const youtubeTarget = () => {
    const player = $('#movie_player');
    const video = $('video.html5-main-video');
    if (!player || !video) return null;
    return {
      el: player,
      boxW: player.clientWidth, boxH: player.clientHeight,
      picW: video.offsetWidth, picH: video.offsetHeight,
      watch: [player, video],
      set: (x, y) => {
        player.style.setProperty('--shift-x', `${x}px`);
        player.style.setProperty('--shift-y', `${y}px`);
      },
    };
  };

  // Generic: the largest <video> on the page, translated directly.
  const pickVideo = () => {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      const a = v.clientWidth * v.clientHeight;
      if (a > area) { area = a; best = v; }
    }
    return best;
  };

  const genericTarget = () => {
    const video = pickVideo();
    const parent = video?.parentElement;
    if (!video || !parent || !video.videoWidth || !video.videoHeight) return null;
    const bw = video.clientWidth, bh = video.clientHeight;
    let pw = bw, ph = bh;
    const fit = getComputedStyle(video).objectFit;
    if (fit === 'contain' || fit === 'scale-down') { // picture letterboxed inside the element
      const s = Math.min(bw / video.videoWidth, bh / video.videoHeight);
      pw = video.videoWidth * s;
      ph = video.videoHeight * s;
    }
    return {
      el: video,
      boxW: parent.clientWidth, boxH: parent.clientHeight,
      picW: pw, picH: ph,
      watch: [video, parent],
      set: (x, y) => {
        video.style.setProperty('translate', `${x}px ${y}px`);
        // extras are styled via CSS (so elements created later, like each new subtitle, are covered)
        document.documentElement.style.setProperty('--shift-x', `${x}px`);
        document.documentElement.style.setProperty('--shift-y', `${y}px`);
      },
    };
  };

  const getTarget = IS_YT ? youtubeTarget : genericTarget;

  // ---- shifting ----
  let lastEl = null;

  // Free space around the picture and which axis it's on (pillarbox -> x, letterbox -> y)
  const measure = () => {
    const t = getTarget();
    if (!t) return null;
    const fx = t.boxW - t.picW;
    const fy = t.boxH - t.picH;
    let limit = Math.floor(Math.max(fx, fy) / 2); // never move off-screen
    if (RANGE > 0) limit = Math.min(limit, RANGE);
    return { t, axis: limit >= 1 ? (fx >= fy ? 'x' : 'y') : null, limit };
  };

  const initState = (limit) => {
    const pos = START_CENTERED ? 0 : rndInt(-limit, limit);
    const dir = (START_CENTERED || START_RANDOM_DIRECTION || pos === 0) ? rndSign() : -Math.sign(pos);
    state = { pos, dir };
  };

  const apply = () => {
    const m = measure();
    if (!m) return;
    const { t, axis, limit } = m;
    if (lastEl && lastEl !== t.el && !IS_YT) lastEl.style.removeProperty('translate'); // site swapped its <video>
    lastEl = t.el;
    let x = 0, y = 0;
    if (axis) {
      if (!state) initState(limit);
      state.pos = Math.max(-limit, Math.min(limit, state.pos));
      if (axis === 'x') x = state.pos; else y = state.pos;
    }
    t.set(x, y);
  };

  const step = () => {
    const m = measure();
    if (!m || !m.axis) return;
    if (!state) initState(m.limit);
    const { limit } = m;
    let { pos, dir } = state;
    pos = Math.max(-limit, Math.min(limit, pos + dir));
    if (pos >= limit) dir = -1;
    else if (pos <= -limit) dir = 1;
    state = { pos, dir };
    apply();
  };

  // ---- wiring ----
  let resizeObs = null;
  const observe = () => {
    const t = getTarget();
    if (!t) return;
    resizeObs?.disconnect();
    resizeObs = new ResizeObserver(apply); // window / fullscreen / theater / layout changes
    t.watch.forEach((el) => resizeObs.observe(el));
  };

  const onNewVideo = () => {
    state = null; // new random start for every video, chosen once the player has a size
    observe();
    apply();
  };

  // Media events don't bubble, so listen in the capture phase.
  // 'resize' = the video's own dimensions changed (aspect ratio change without a box resize).
  document.addEventListener('resize', (e) => { if (e.target instanceof HTMLVideoElement) apply(); }, true);

  if (IS_YT) {
    document.addEventListener('yt-navigate-finish', onNewVideo);
  } else {
    // No site-specific navigation event: treat a new video load in the main <video> as a new video.
    document.addEventListener('loadedmetadata', (e) => {
      if (e.target === pickVideo()) onNewVideo();
    }, true);
  }

  if (INTERVAL > 0) setInterval(step, INTERVAL * 1000); // runs while paused too
  onNewVideo();
})();
