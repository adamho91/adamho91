/* Homepage silh-title parity for identities-variations (synced from dist-webflow/site-scripts). */
(function () {
  if (!document.getElementById('pretext-ui-bar-theme-style')) {
    var st = document.createElement('style');
    st.id = 'pretext-ui-bar-theme-style';
    st.textContent = "/* Shared tokens — panel bars + recent activity hover/cards */\n:root {\n  --ui-bar: #888888;\n  --ui-bar-hover: #666666;\n  --ui-bar-text: #ffffff;\n  --ui-bar-border: #888888;\n  --ui-activity-hover: #fff200;\n  --ui-activity-text: #212122;\n  --ui-card-bg: #ffffff;\n  --ui-card-border: #000000;\n  --ui-card-text: #212122;\n}\n\n.nav-input-container {\n  background-color: var(--ui-bar) !important;\n  border-top-color: var(--ui-bar-border) !important;\n}\n.nav-input-container:hover {\n  background-color: var(--ui-bar-hover) !important;\n  border-top-color: var(--ui-bar-hover) !important;\n}\n.nav-input-container.cap {\n  border-bottom-color: var(--ui-bar-border) !important;\n}\n.nav-input-container .caption-text-a,\n.nav-input-container.top-banner .caption-text-a {\n  color: var(--ui-bar-text) !important;\n}\n.nav-input-container .nav-spacer img {\n  filter: var(--ui-bar-icon-filter, none);\n}\n\n.update-indiv:hover,\n.update-indiv.pretext-sand-hover,\n.update-indiv.pretext-activity-open {\n  background-color: var(--ui-activity-hover) !important;\n  color: var(--ui-activity-text);\n}\n.update-indiv:hover .t-body-1,\n.update-indiv.pretext-sand-hover .t-body-1,\n.update-indiv.pretext-activity-open .t-body-1 {\n  color: var(--ui-activity-text);\n}\n\n.recent-cards {\n  background-color: #ffffff !important;\n  --portfolio-lazy-color: #ffffff;\n  border-color: var(--ui-card-border) !important;\n  color: var(--ui-card-text);\n  contain: layout style paint;\n  /* Hidden from first paint so they never flash before the hover script\n     runs; the hover handler sets inline display:block to reveal on hover. */\n  display: none;\n}\n/* White chrome — no extracted portfolio-lazy color bars under caption. */\n.recent-cards .div-block-257,\n.recent-cards .div-block-258,\n.recent-cards .portfolio-lazy-host,\n.recent-cards .peak-container,\n.recent-cards .recent-description-container {\n  background-color: #ffffff !important;\n  --portfolio-lazy-color: #ffffff;\n}\n/* Unpinned hover previews follow the cursor but never steal hits — yellow\n   row hover + pin stay on the .update-indiv trigger (browse and brush). */\n.recent-cards:not(.recent-card-pinned),\n.recent-cards:not(.recent-card-pinned) * {\n  pointer-events: none !important;\n}\n/* In brush mode keep unpinned previews under the paint host so strokes win. */\nbody:has(.pretext-sand-screen-brush-host:not(.pretext-sand-screen-brush-host--disabled))\n  .recent-cards:not(.recent-card-pinned) {\n  z-index: 100000001 !important;\n}\n/* Pinned cards keep their normal chrome (border, text, label) and can be\n   dragged around the canvas. Cursor (grab / grabbing) is driven inline by the\n   drag handlers, so don't force one here. */\n.recent-card-pinned {\n  -webkit-user-select: none;\n  user-select: none;\n}";
    (document.head || document.documentElement).appendChild(st);
  }
})();

/* ---- sound.js ---- */

(function () {
  var MAX_CONCURRENT = 3;
  var PRELOAD_GAP_MS = 100;
  var PRETEXT_SFX_VOLUME = 0.135;
  window.__pretextSfxVolume = PRETEXT_SFX_VOLUME;
  window.__pretextApplySfxVolume = function (el) {
    el.volume = PRETEXT_SFX_VOLUME;
  };
  var activePlays = 0;
  var tier1Queue = [];
  var tier2Queue = [];
  var drainingTier1 = false;
  var drainingTier2 = false;
  var playUnlocked = false;
  var heavyUnlocked = false;
  var pendingPlayRetries = [];
  var audioCtx = null;
  var flushingPlayRetries = false;
  var htmlUnlockEl = null;

  function getAudioCtx() {
    if (!audioCtx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      } catch (e) {}
    }
    return audioCtx;
  }

  function resumeAudioCtx() {
    var ctx = getAudioCtx();
    if (!ctx || ctx.state !== 'suspended') return Promise.resolve();
    return ctx.resume().catch(function () {});
  }

  function playSilentTick(ctx) {
    try {
      var buf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (e) {}
  }

  /**
   * Safari treats HTMLMediaElement autoplay separately from AudioContext.
   * Muted play does NOT lift the unmuted autoplay gate — prime unmuted at ~0 volume.
   */
  function primeHtmlMediaUnlock() {
    try {
      if (!htmlUnlockEl) {
        // Minimal valid silent WAV
        htmlUnlockEl = new Audio(
          'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA='
        );
        htmlUnlockEl.preload = 'auto';
        htmlUnlockEl.setAttribute('playsinline', '');
      }
      var el = htmlUnlockEl;
      el.muted = false;
      el.volume = 0.01;
      var p = el.play();
      if (p && p.then) {
        p.then(function () {
          el.pause();
          el.currentTime = 0;
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function flushPendingPlayRetries() {
    if (flushingPlayRetries || !pendingPlayRetries.length) return;
    flushingPlayRetries = true;
    var retries = pendingPlayRetries.slice();
    pendingPlayRetries.length = 0;
    retries.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
    flushingPlayRetries = false;
  }

  function unlockPlay() {
    // Light interaction marker only — Safari does NOT treat hover/move as media unlock.
    playUnlocked = true;
  }

  function unlockHeavy() {
    unlockPlay();
    // Must run in click/pointerdown/touchstart/keydown (or music play) for Safari SFX.
    var firstHeavy = !heavyUnlocked;
    var ctx = getAudioCtx();
    if (ctx && ctx.state === 'suspended') {
      resumeAudioCtx().then(function () { playSilentTick(ctx); });
    } else if (ctx && firstHeavy) {
      playSilentTick(ctx);
    }
    // First gesture only: unmuted HTML prime (muted play does NOT unlock Safari).
    // Later gestures still flush retries so brush SFX queued on NotAllowed recover.
    if (firstHeavy) primeHtmlMediaUnlock();
    else resumeAudioCtx();
    heavyUnlocked = true;
    // Flush synchronously in this gesture so HTMLAudioElement.play() is allowed.
    flushPendingPlayRetries();
    if (firstHeavy) drainTier2Queue();
  }

  // Capture phase so unlock runs BEFORE brush/nav/silh target handlers play SFX.
  // Not once: every real gesture must flush retries queued after a prior unlock.
  document.addEventListener('click', unlockHeavy, { capture: true });
  document.addEventListener('pointerdown', unlockHeavy, { capture: true, passive: true });
  document.addEventListener('touchstart', unlockHeavy, { capture: true, passive: true });
  document.addEventListener('keydown', unlockHeavy, { capture: true });
  document.addEventListener('pointermove', unlockPlay, { once: true, passive: true });

  function bindHoverUnlock() {
    var selectors = '.gui-nav-container, .update-indiv, .case-peak-link, .nav-input-container, .nav-input-link, #pretext-reading-history, #pretext-lotgd-forest, #lotgd-device-chassis, #pretext-lotgd-side-dock, #pretext-lotgd-power';
    document.querySelectorAll(selectors).forEach(function (el) {
      el.addEventListener('pointerenter', unlockPlay, { once: true, passive: true });
      el.addEventListener('mouseenter', unlockPlay, { once: true, passive: true });
    });
  }

  window.__pretextAudioUnlock = unlockHeavy;
  window.__pretextAudioResume = resumeAudioCtx;
  window.__pretextAudioGetCtx = getAudioCtx;
  window.__pretextAudioQueueRetry = queuePlayRetry;
  window.__pretextAudioDeferTier1 = function (task) {
    tier1Queue.push(task);
    scheduleTier1Drain();
  };
  window.__pretextAudioDefer = function (task) {
    tier2Queue.push(task);
    if (heavyUnlocked) drainTier2Queue();
  };

  function scheduleTier1Drain() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', drainTier1Queue, { once: true });
    } else {
      drainTier1Queue();
    }
  }

  function drainTier1Queue() {
    drainQueue(tier1Queue, 'drainingTier1');
    bindHoverUnlock();
  }

  function drainTier2Queue() {
    drainQueue(tier2Queue, 'drainingTier2');
  }

  function drainQueue(queue, drainingFlag) {
    if (drainingFlag === 'drainingTier1' ? drainingTier1 : drainingTier2) return;
    if (drainingFlag === 'drainingTier1') drainingTier1 = true;
    else drainingTier2 = true;
    (function step() {
      if (!queue.length) {
        if (drainingFlag === 'drainingTier1') drainingTier1 = false;
        else drainingTier2 = false;
        return;
      }
      var task = queue.shift();
      Promise.resolve()
        .then(task)
        .catch(function () {})
        .then(function () {
          setTimeout(step, PRELOAD_GAP_MS);
        });
    })();
  }

  function queuePlayRetry(fn) {
    pendingPlayRetries.push(fn);
    // Never flush here. Hover-only playUnlocked used to retry outside a gesture and
    // Safari kept rejecting — wait for unlockHeavy (pointer/key/music play).
  }

  function preloadElement(url) {
    return new Promise(function (resolve) {
      var el = new Audio(url);
      window.__pretextApplySfxVolume(el);
      el.preload = 'auto';
      el.load();
      var done = function () { resolve(el); };
      el.addEventListener('canplaythrough', done, { once: true });
      el.addEventListener('loadeddata', done, { once: true });
      setTimeout(done, 1200);
    });
  }

  function playElement(base, onEnd) {
    if (!base || activePlays >= MAX_CONCURRENT) return { stop: function () {} };
    activePlays += 1;
    // Prefer a fresh element over cloneNode — Safari clones of remote <audio>
    // often stay at readyState 0 and never audible even after unlock.
    var src = base.currentSrc || base.src;
    var el = src ? new Audio(src) : base.cloneNode();
    el.preload = 'auto';
    window.__pretextApplySfxVolume(el);
    try { el.currentTime = 0; } catch (e) {}
    var released = false;
    function release() {
      if (released) return;
      released = true;
      activePlays = Math.max(0, activePlays - 1);
    }
    el.addEventListener('ended', function () {
      release();
      if (onEnd) onEnd();
    }, { once: true });
    // Resume is best-effort; keep play() synchronous so Safari user-activation
    // from unlockHeavy / click handlers is not lost across a promise tick.
    resumeAudioCtx();
    el.play().catch(function (err) {
      if (err && err.name === 'NotAllowedError') {
        release();
        queuePlayRetry(function () { playElement(base, onEnd); });
        return;
      }
      release();
    });
    return {
      stop: function () {
        el.pause();
        el.currentTime = 0;
        release();
      }
    };
  }

  function onReady() {
    /* SOUND 1: NAV + CASE PEAK LINK SOUND */
    (function () {
      var navBaseAudio = null;
      var navHandle = null;
      var navCooldown = false;
      var navPendingPlays = [];
      var NAV_COOLDOWN_MS = 80;

      window.__pretextAudioDeferTier1(function () {
        return preloadElement('https://raw.githubusercontent.com/adamho91/adamho91/main/MenuToggleA.wav')
          .then(function (el) {
            window.__pretextApplySfxVolume(el);
            navBaseAudio = el;
            console.log('[Nav Sound] Fast audio preloaded');
            if (navPendingPlays.length) {
              var pending = navPendingPlays.slice();
              navPendingPlays.length = 0;
              pending.forEach(function (fn) { fn(); });
            }
          });
      });

      function stopNavSound() {
        if (navHandle) {
          navHandle.stop();
          navHandle = null;
        }
      }

      function playNavNow(label, i) {
        if (!navBaseAudio) {
          navPendingPlays[0] = function () { playNavNow(label, i); };
          return;
        }
        if (navCooldown) return;
        navCooldown = true;
        setTimeout(function () { navCooldown = false; }, NAV_COOLDOWN_MS);
        // Don't cut the previous beep — 3D cube spins used to fire mouseleave
        // and kill the clip before it was audible.
        navHandle = playElement(navBaseAudio);
        console.log('[Nav Sound] Triggered on', label, i);
      }

      window.__pretextPlayNavHoverSound = function () {
        playNavNow('.nav-input-container', 0);
      };

      var navHoverRow = null;
      var navRoot = document.querySelector('.gui-nav-container') || document;
      navRoot.addEventListener('pointerover', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var row = t.closest('.nav-input-container');
        if (!row || (navRoot !== document && !navRoot.contains(row))) return;
        if (navHoverRow === row) return;
        navHoverRow = row;
        playNavNow('.nav-input-container', 0);
      }, true);
      navRoot.addEventListener('pointerout', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var row = t.closest('.nav-input-container');
        if (!row || navHoverRow !== row) return;
        var next = e.relatedTarget;
        if (next && row.contains(next)) return;
        navHoverRow = null;
      }, true);

      var selectBaseAudio = null;
      var selectPendingPlays = [];

      window.__pretextAudioDeferTier1(function () {
        return preloadElement('https://raw.githubusercontent.com/adamho91/adamho91/main/MenuSelectA.wav')
          .then(function (el) {
            window.__pretextApplySfxVolume(el);
            selectBaseAudio = el;
            if (selectPendingPlays.length) {
              var pending = selectPendingPlays.slice();
              selectPendingPlays.length = 0;
              pending.forEach(function (fn) { fn(); });
            }
          });
      });

      function playSelectNow(label, i) {
        if (!selectBaseAudio) {
          selectPendingPlays[0] = function () { playSelectNow(label, i); };
          return;
        }
        if (navCooldown) return;
        navCooldown = true;
        setTimeout(function () { navCooldown = false; }, NAV_COOLDOWN_MS);
        playElement(selectBaseAudio);
        console.log('[Select Sound] Triggered on', label, i);
      }

      window.__pretextPlayMenuSelectSound = function () {
        playSelectNow('menu-select', 0);
      };

      document.querySelectorAll('.case-peak-link').forEach(function (link, i) {
        link.addEventListener('mouseenter', function () { playNavNow('.case-peak-link hover', i); });
        link.addEventListener('click', function () { playSelectNow('.case-peak-link click', i); });
        link.addEventListener('mouseleave', stopNavSound);
      });
    })();

    /* SOUND 2: SILH TITLE JIGGLE SOUNDS */
    (function () {
      var silhUrls = [
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_01.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_02.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_03.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_04.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_05.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_06.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_07.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_08.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_09.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_10.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_12.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_13.wav',
        'https://raw.githubusercontent.com/adamho91/adamho91/main/TextJiggleA_11.wav'
      ];

      var sounds = [];
      var currentIndex = 0;

      silhUrls.forEach(function (url, i) {
        window.__pretextAudioDefer(function () {
          return preloadElement(url).then(function (el) {
            window.__pretextApplySfxVolume(el);
            sounds[i] = el;
            console.log('[Silh Sound] Preloaded:', i);
          });
        });
      });

      document.addEventListener('click', function (e) {
        var silhElement = e.target.closest('.silh-title');
        if (!silhElement) return;
        var sound = sounds[currentIndex];
        if (!sound) return;
        console.log('[Silh Sound] Playing index:', currentIndex);
        playElement(sound);
        currentIndex = (currentIndex + 1) % silhUrls.length;
      }, true);
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();

/* ---- pause-audio.js ---- */



function __pretextReadyBoot_0() {
  const sounds = {
    // jsDelivr serves audio/wav (raw.githubusercontent.com is octet-stream).
    morning: "https://cdn.jsdelivr.net/gh/adamho91/adamho91@main/1Dreaming_MistLogic.wav",
    afternoon: "https://cdn.jsdelivr.net/gh/adamho91/adamho91@main/2Thinking_SignalSorting.wav",
    night: "https://cdn.jsdelivr.net/gh/adamho91/adamho91@main/3Doing_ProcessBloom_260316.wav"
  };

  /** Eastern wall-clock parts (America/New_York — follows EST/EDT). */
  function easternClockParts(now = new Date()) {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      hourCycle: 'h23',
    });
    const bag = Object.create(null);
    for (const p of fmt.formatToParts(now)) {
      if (p.type !== 'literal') bag[p.type] = p.value;
    }
    let hour = Number(bag.hour);
    if (hour === 24) hour = 0;
    return {
      year: Number(bag.year),
      month: Number(bag.month),
      day: Number(bag.day),
      hour: Number.isFinite(hour) ? hour : now.getHours(),
    };
  }

  function currentTrackSlot() {
    const hour = easternClockParts().hour;
    // Three equal 8-hour cycles from 04:00 Eastern: morning · afternoon · night.
    // Afternoon starts at noon Eastern (DST-safe — not the old 1pm local gate).
    if (hour >= 4 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 20) return 'afternoon';
    return 'night';
  }

  /** Filename stem of the daypart WAV — shown next to pause in the panel. */
  function trackTitleForSlot(slot) {
    const url = sounds[slot] || '';
    const file = url.split('/').pop() || '';
    return file.replace(/\.[^.]+$/, '') || slot;
  }

  let activeSlot = currentTrackSlot();
  let trackTickerEl = null;
  let trackTickerTrack = null;
  const TRACK_TICKER_GAP_PX = 28;
  const TRACK_TICKER_DURATION_SEC = 14;

  function ensureTrackTickerStyles() {
    // Upsert so a later pass can refresh clip rules after an earlier embed.
    let st = document.getElementById('pretext-track-ticker-style');
    if (!st) {
      st = document.createElement('style');
      st.id = 'pretext-track-ticker-style';
      (document.head || document.documentElement).appendChild(st);
    }
    st.textContent =
      /* Keep play/pause content-sized (nav cube rows are width:100% for labels). */
      '.gui-nav-container .nav-menu,' +
      '.gui-nav-container .w-nav-menu{' +
      'overflow-x:hidden;' +
      '}' +
      '.gui-nav-container .div-block-254{' +
      'display:flex;align-items:center;width:100%;min-width:0;max-width:100%;overflow:hidden;' +
      '}' +
      '.gui-nav-container .div-block-254 > .nav-ia-container{' +
      'flex:0 0 auto;width:auto;' +
      '}' +
      '.gui-nav-container .div-block-254 .startaudio,' +
      '.gui-nav-container .div-block-254 .stopaudio{' +
      'width:auto;flex:0 0 auto;' +
      '}' +
      '.gui-nav-container .div-block-254 .startaudio .nav-input-container[data-nav-cube],' +
      '.gui-nav-container .div-block-254 .stopaudio .nav-input-container[data-nav-cube]{' +
      'width:auto;max-width:max-content;flex-grow:0;' +
      '}' +
      '.gui-nav-container .div-block-254 .startaudio .nav-spacer img,' +
      '.gui-nav-container .div-block-254 .stopaudio .nav-spacer img{' +
      'width:15px;height:12px;max-width:15px;max-height:12px;display:block;' +
      '}' +
      '.gui-nav-container .pretext-track-ticker{' +
      'display:flex;align-items:center;align-self:stretch;margin-left:8px;' +
      'flex:1 1 auto;min-width:0;max-width:100%;overflow:hidden;white-space:nowrap;color:#212122;' +
      'background:transparent;pointer-events:none;user-select:none;line-height:1;min-height:100%;' +
      // Soft clip: ~7px fade to transparent on both edges (fills to panel right).
      '-webkit-mask-image:linear-gradient(to right,transparent 0,black 7px,black calc(100% - 7px),transparent 100%);' +
      'mask-image:linear-gradient(to right,transparent 0,black 7px,black calc(100% - 7px),transparent 100%);' +
      '}' +
      '.gui-nav-container .pretext-track-ticker-track{' +
      'display:inline-flex;align-items:center;width:max-content;will-change:transform;' +
      'animation:pretext-track-ticker-marquee var(--pretext-track-ticker-duration,14s) linear infinite;' +
      'animation-play-state:paused;' +
      '}' +
      '.gui-nav-container .pretext-track-ticker-item{' +
      'flex:0 0 auto;padding-right:var(--pretext-track-ticker-gap,28px);' +
      '}' +
      '.gui-nav-container .pretext-track-ticker.is-playing .pretext-track-ticker-track{' +
      'animation-play-state:running;' +
      '}' +
      /* Two equal segments (title+gap); -50%→0 scrolls right without a jump. */
      '@keyframes pretext-track-ticker-marquee{' +
      '0%{transform:translateX(-50%);}100%{transform:translateX(0);}' +
      '}';
  }

  function isMainTrackAudiblyPlaying() {
    return isPlaying && !userStopped && !audio.paused && !audio.ended;
  }

  function syncTrackTickerMotion() {
    if (!trackTickerEl) return;
    trackTickerEl.classList.toggle('is-playing', isMainTrackAudiblyPlaying());
  }

  function fillTrackTicker(title) {
    if (!trackTickerTrack) return;
    trackTickerTrack.replaceChildren();
    // Two copies so the rightward loop can seam without a jump.
    for (let i = 0; i < 2; i++) {
      const span = document.createElement('span');
      span.className = 'pretext-track-ticker-item';
      span.textContent = title;
      if (i === 1) span.setAttribute('aria-hidden', 'true');
      trackTickerTrack.appendChild(span);
    }
    trackTickerTrack.style.setProperty('--pretext-track-ticker-gap', TRACK_TICKER_GAP_PX + 'px');
    trackTickerTrack.style.setProperty(
      '--pretext-track-ticker-duration',
      TRACK_TICKER_DURATION_SEC + 's',
    );
  }

  function mountTrackTicker() {
    ensureTrackTickerStyles();
    const host = document.querySelector('.gui-nav-container .div-block-254');
    if (!host) return;
    if (!trackTickerEl) {
      trackTickerEl = host.querySelector('.pretext-track-ticker');
    }
    if (!trackTickerEl) {
      trackTickerEl = document.createElement('div');
      trackTickerEl.className = 'pretext-track-ticker caption-text-a mono';
      trackTickerEl.setAttribute('aria-live', 'polite');
      host.appendChild(trackTickerEl);
    }
    trackTickerTrack = trackTickerEl.querySelector('.pretext-track-ticker-track');
    if (!trackTickerTrack) {
      trackTickerTrack = document.createElement('div');
      trackTickerTrack.className = 'pretext-track-ticker-track';
      trackTickerEl.replaceChildren(trackTickerTrack);
    }
    fillTrackTicker(trackTitleForSlot(activeSlot));
    syncTrackTickerMotion();
  }

  function updateTrackTicker() {
    if (!trackTickerEl || !trackTickerTrack) {
      mountTrackTicker();
      return;
    }
    fillTrackTicker(trackTitleForSlot(activeSlot));
    syncTrackTickerMotion();
  }

  const audio = document.createElement('audio');
  audio.preload = 'auto';
  audio.loop = false;
  audio.volume = 0;
  audio.playsInline = true;
  audio.setAttribute('playsinline', '');
  audio.style.display = 'none';
  document.body.appendChild(audio);

  // Declared early so ticker motion helpers can read play state above.
  let isPlaying = false;
  let userStopped = false;

  function notifyMainTrackPlayingChange() {
    syncTrackTickerMotion();
    document.dispatchEvent(new CustomEvent('pretext-main-track-playing', {
      detail: { playing: isMainTrackAudiblyPlaying() }
    }));
  }
  window.__pretextIsMainTrackPlaying = function () {
    return isMainTrackAudiblyPlaying();
  };

  // Prefer typed blob: URLs so play stays reliable across hosts/MIME quirks.
  const trackBlobUrls = Object.create(null);
  const trackBlobPending = Object.create(null);

  let fadeInterval = null;
  let watchdogInterval = null;
  let playGeneration = 0;
  const TARGET_VOLUME = 0.5;
  const MAIN_TRACK_PLAY_KEY = 'pretext-main-track-played';

  function mainTrackDayKey() {
    // Cycle day rolls at 04:00 Eastern so the night window (20–04) stays one gate.
    const p = easternClockParts();
    let year = p.year;
    let month = p.month;
    let day = p.day;
    if (p.hour < 4) {
      const prev = new Date(Date.UTC(year, month - 1, day) - 86400000);
      year = prev.getUTCFullYear();
      month = prev.getUTCMonth() + 1;
      day = prev.getUTCDate();
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  let mainTrackCalendarDay = mainTrackDayKey();

  function playedSlotsForDay(day) {
    try {
      const raw = localStorage.getItem(MAIN_TRACK_PLAY_KEY);
      if (!raw) return [];
      if (raw.charAt(0) !== '{') {
        // Legacy once-per-day flag — that day used up all auto slots.
        return raw === day ? ['morning', 'afternoon', 'night'] : [];
      }
      const data = JSON.parse(raw);
      return Array.isArray(data[day]) ? data[day] : [];
    } catch (e) {
      return [];
    }
  }

  function hasPlayedMainTrackSlotToday(slot) {
    return playedSlotsForDay(mainTrackDayKey()).indexOf(slot) !== -1;
  }

  function markMainTrackSlotPlayed(slot) {
    try {
      const day = mainTrackDayKey();
      const slots = playedSlotsForDay(day).slice();
      if (slots.indexOf(slot) === -1) slots.push(slot);
      localStorage.setItem(MAIN_TRACK_PLAY_KEY, JSON.stringify({ [day]: slots }));
    } catch (e) {}
  }

  function canStartMainTrackToday() {
    return !hasPlayedMainTrackSlotToday(currentTrackSlot());
  }

  function resolveTrackBlobUrl(slot) {
    if (trackBlobUrls[slot]) return Promise.resolve(trackBlobUrls[slot]);
    if (trackBlobPending[slot]) return trackBlobPending[slot];
    trackBlobPending[slot] = fetch(sounds[slot])
      .then(res => {
        if (!res.ok) throw new Error('Main track fetch failed: ' + res.status);
        return res.arrayBuffer();
      })
      .then(buf => {
        const objectUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
        trackBlobUrls[slot] = objectUrl;
        delete trackBlobPending[slot];
        return objectUrl;
      })
      .catch(err => {
        delete trackBlobPending[slot];
        throw err;
      });
    return trackBlobPending[slot];
  }

  function applyTrackSrc(objectUrl) {
    if (audio.src === objectUrl) return;
    audio.src = objectUrl;
    try {
      audio.load();
    } catch (e) {}
  }

  function syncCurrentTrackSlot() {
    const slot = currentTrackSlot();
    if (slot === activeSlot) {
      updateTrackTicker();
      return slot;
    }
    activeSlot = slot;
    updateTrackTicker();
    if (!isPlaying) {
      if (trackBlobUrls[slot]) applyTrackSrc(trackBlobUrls[slot]);
    }
    return slot;
  }

  function syncMainTrackState() {
    const today = mainTrackDayKey();
    if (today !== mainTrackCalendarDay) {
      mainTrackCalendarDay = today;
      userStopped = false;
      isPlaying = false;
      notifyMainTrackPlayingChange();
    }
    syncCurrentTrackSlot();
    if (canStartMainTrackToday()) armUnlockPlayListener();
    else disarmUnlockPlayListener();
  }

  function disarmUnlockPlayListener() {
    document.removeEventListener('pointerdown', tryUnlockPlay, true);
    document.removeEventListener('keydown', tryUnlockPlay, true);
    document.removeEventListener('click', tryUnlockPlay, true);
  }

  function armUnlockPlayListener() {
    disarmUnlockPlayListener();
    // Capture + pointer/key so the first gesture after password gate still unlocks.
    document.addEventListener('pointerdown', tryUnlockPlay, true);
    document.addEventListener('keydown', tryUnlockPlay, true);
    document.addEventListener('click', tryUnlockPlay, true);
  }

  function clearFade() {
    if (fadeInterval) {
      clearInterval(fadeInterval);
      fadeInterval = null;
    }
  }

  function fadeTo(target, step = 0.02, speed = 50, onDone) {
    clearFade();

    fadeInterval = setInterval(() => {
      const diff = target - audio.volume;

      if (Math.abs(diff) <= step) {
        audio.volume = target;
        clearFade();
        if (onDone) onDone();
        return;
      }

      audio.volume += diff > 0 ? step : -step;
    }, speed);
  }

  function safePlay(resetToStart = false, opts = {}) {
    const manual = opts.manual === true;
    const autoDaily = opts.autoDaily === true;
    if (userStopped && !manual) return;
    if (resetToStart && !manual && !canStartMainTrackToday()) return;

    const generation = ++playGeneration;
    const slot = activeSlot;

    const attempt = () => {
      if (generation !== playGeneration) return;
      if (userStopped && !manual) return;
      if (resetToStart) {
        try {
          audio.currentTime = 0;
        } catch (e) {}
      }

      audio.play().then(() => {
        if (generation !== playGeneration) return;
        if (userStopped && !manual) {
          audio.pause();
          return;
        }
        if (autoDaily) markMainTrackSlotPlayed(currentTrackSlot());
        isPlaying = true;
        userStopped = false;
        fadeTo(TARGET_VOLUME);
        startWatchdog();
        notifyMainTrackPlayingChange();
        if (typeof opts.onStarted === 'function') opts.onStarted();
      }).catch(err => {
        if (generation !== playGeneration) return;
        console.log('Main track play failed:', err);
      });
    };

    resolveTrackBlobUrl(slot)
      .then(objectUrl => {
        if (generation !== playGeneration) return;
        applyTrackSrc(objectUrl);

        if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
          attempt();
          return;
        }

        let ready = false;
        const onReady = () => {
          if (ready) return;
          ready = true;
          audio.removeEventListener('canplay', onReady);
          audio.removeEventListener('loadeddata', onReady);
          clearTimeout(readyTimer);
          attempt();
        };
        const readyTimer = window.setTimeout(() => {
          console.log('Main track load slow — trying play anyway');
          onReady();
        }, 8000);
        audio.addEventListener('canplay', onReady);
        audio.addEventListener('loadeddata', onReady);
      })
      .catch(err => {
        if (generation !== playGeneration) return;
        console.log('Main track prepare failed:', err);
      });
  }

  function startAudio() {
    userStopped = false;
    isPlaying = false;
    clearFade();
    syncCurrentTrackSlot();
    safePlay(true, { manual: true });
  }

  function stopAudio() {
    userStopped = true;
    isPlaying = false;
    playGeneration += 1;
    stopWatchdog();
    clearFade();
    audio.volume = 0;
    audio.pause();
    notifyMainTrackPlayingChange();
  }

  function resumeMainTrackIfNeeded() {
    if (userStopped || !isPlaying || audio.ended) return;
    safePlay(false);
  }

  function startWatchdog() {
    stopWatchdog();

    // Only recover from unexpected pauses. Remote WAV buffering can sit on the
    // same currentTime for seconds without being broken — the old stall counter
    // treated that as failure and audio.load() restarted the track every ~6–10s.
    watchdogInterval = setInterval(() => {
      if (!isPlaying || userStopped) return;
      if (audio.paused && !audio.ended) {
        console.log('Main track paused unexpectedly — resuming');
        resumeMainTrackIfNeeded();
      }
    }, 2000);
  }

  function stopWatchdog() {
    if (watchdogInterval) {
      clearInterval(watchdogInterval);
      watchdogInterval = null;
    }
  }

  function bindMainTrackControls() {
    if (bindMainTrackControls._bound) return;
    bindMainTrackControls._bound = true;
    document.addEventListener('click', onMainTrackControlClick, true);
  }

  function onMainTrackControlClick(e) {
    if (!(e.target instanceof Element)) return;
    const start = e.target.closest('.startaudio');
    if (start) {
      e.preventDefault();
      e.stopPropagation();
      if (window.__pretextAudioUnlock) window.__pretextAudioUnlock();
      startAudio();
      return;
    }
    const stop = e.target.closest('.stopaudio');
    if (stop) {
      e.preventDefault();
      e.stopPropagation();
      stopAudio();
    }
  }

  bindMainTrackControls();
  window.addEventListener('load', bindMainTrackControls, { once: true });
  window.__pretextStartMainTrack = startAudio;
  window.__pretextStopMainTrack = stopAudio;

  audio.addEventListener('ended', () => {
    console.log('Track ended');
    isPlaying = false;
    stopWatchdog();
    clearFade();
    audio.volume = 0;
    notifyMainTrackPlayingChange();
    // Play once per start — only the play button restarts it.
  });

  audio.addEventListener('stalled', () => {
    console.log('Audio stalled');
  });

  audio.addEventListener('suspend', () => {
    console.log('Audio suspended');
  });

  audio.addEventListener('waiting', () => {
    console.log('Audio waiting');
  });

  audio.addEventListener('error', (e) => {
    if (userStopped) return;
    console.log('Main track error — retrying play:', e);
    resumeMainTrackIfNeeded();
  });

  function tryUnlockPlay() {
    syncMainTrackState();
    if (window.__pretextAudioUnlock) window.__pretextAudioUnlock();
    if (userStopped || isPlaying || !canStartMainTrackToday()) return;
    safePlay(true, {
      autoDaily: true,
      onStarted: () => disarmUnlockPlayListener(),
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncMainTrackState();
  });
  window.addEventListener('focus', syncMainTrackState);
  setInterval(syncMainTrackState, 60000);
  syncMainTrackState();
  mountTrackTicker();
  // Warm the current daypart track so the first gesture can play immediately.
  resolveTrackBlobUrl(activeSlot).catch(() => {});

  console.log('Main track slot:', activeSlot, sounds[activeSlot]);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextReadyBoot_0, { once: true });
} else {
  __pretextReadyBoot_0();
}

/* ---- superscript.js ---- */

(function () {
  var MIN = 2, MAX = 5;
  var FACTOR = 0.78;   // superscript size as a fraction of the letter's real size
  var RAISE  = 0.45;   // how far up, as a fraction of the real size

  function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }

  function run() {
    var candidates = Array.prototype.filter.call(
      document.querySelectorAll(".silh-title:not(.d0t):not(.ms)"),
      function (el) {
        var t = el.textContent.trim();
        return t.length === 1 && /[A-Za-z]/.test(t);
      }
    );
    if (!candidates.length) return;

    for (var i = candidates.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = candidates[i]; candidates[i] = candidates[j]; candidates[j] = t;
    }
    var count = Math.min(randInt(MIN, MAX), candidates.length);
    for (var k = 0; k < count; k++) {
      var el = candidates[k];
      var px = parseFloat(getComputedStyle(el).fontSize) || 16; // real rendered size
      el.style.fontSize = (px * FACTOR) + "px";
      el.style.verticalAlign = (px * RAISE) + "px";  // raise relative to real size
      el.style.position = "";
      el.style.top = "";
    }
  }

  window.addEventListener("load", run);
})();

/* ---- ui-bar-theme.js ---- */

(function () {
  /** 3 color sets — grey (default), black, magenta */
  var UI_BAR_THEMES = [
    {
      id: 'slate',
      label: 'Grey',
      bar: '#888888', barHover: '#666666', barText: '#ffffff', barBorder: '#888888',
      activityHover: '#fff200', activityText: '#212122',
      cardBg: '#ffffff', cardBorder: '#000000', cardText: '#212122',
      iconFilter: 'none'
    },
    {
      id: 'ink',
      label: 'Black',
      bar: '#000000', barHover: '#272727', barText: '#ffffff', barBorder: '#000000',
      activityHover: '#000000', activityText: '#ffffff',
      cardBg: '#f3f3f3', cardBorder: '#000000', cardText: '#212122',
      iconFilter: 'none'
    },
    {
      id: 'magenta',
      label: 'Magenta',
      bar: '#ff0084', barHover: '#d9006f', barText: '#ffffff', barBorder: '#ff0084',
      activityHover: '#ffd6eb', activityText: '#4a0020',
      cardBg: '#fff0f8', cardBorder: '#ff0084', cardText: '#4a0020',
      iconFilter: 'none'
    }
  ];

  function applyTheme(theme) {
    var root = document.documentElement;
    root.style.setProperty('--ui-bar', theme.bar);
    root.style.setProperty('--ui-bar-hover', theme.barHover);
    root.style.setProperty('--ui-bar-text', theme.barText);
    root.style.setProperty('--ui-bar-border', theme.barBorder);
    root.style.setProperty('--ui-activity-hover', theme.activityHover);
    root.style.setProperty('--ui-activity-text', theme.activityText);
    root.style.setProperty('--ui-card-bg', theme.cardBg);
    root.style.setProperty('--ui-card-border', theme.cardBorder);
    root.style.setProperty('--ui-card-text', theme.cardText);
    root.style.setProperty('--ui-bar-icon-filter', theme.iconFilter || 'none');
    root.setAttribute('data-ui-bar-theme', theme.id);
    // ~5% grey-text load: keep card/activity ink on #ACACAC across theme cycles.
    if (root.classList.contains('pretext-font-acacac')) {
      root.style.setProperty('--ui-activity-text', '#acacac');
      root.style.setProperty('--ui-card-text', '#acacac');
    }
  }

  var THEME_STORAGE_KEY = 'pretext.uiBarTheme';
  var MAGENTA_DISCOVERED_KEY = 'pretext.magentaDiscovered';

  function hasMagentaDiscovered() {
    try {
      return window.localStorage.getItem(MAGENTA_DISCOVERED_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function availableThemes() {
    if (hasMagentaDiscovered()) return UI_BAR_THEMES;
    return UI_BAR_THEMES.filter(function (theme) {
      return theme.id !== 'magenta';
    });
  }

  function hasThemeId(id) {
    var themes = availableThemes();
    for (var i = 0; i < themes.length; i++) {
      if (themes[i].id === id) return true;
    }
    return false;
  }

  function saveTheme(id) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch (e) {}
  }

  function loadSavedThemeId() {
    try {
      var saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && hasThemeId(saved)) return saved;
    } catch (e) {}
    return null;
  }

  function themeById(id) {
    for (var i = 0; i < UI_BAR_THEMES.length; i++) {
      if (UI_BAR_THEMES[i].id === id) return UI_BAR_THEMES[i];
    }
    return UI_BAR_THEMES[0];
  }

  function currentIndex() {
    var id = document.documentElement.getAttribute('data-ui-bar-theme') || 'slate';
    var themes = availableThemes();
    for (var i = 0; i < themes.length; i++) {
      if (themes[i].id === id) return i;
    }
    return 0;
  }

  function cycleTheme(dir) {
    var themes = availableThemes();
    var next = (currentIndex() + (dir || 1) + themes.length) % themes.length;
    var theme = themes[next];
    applyTheme(theme);
    saveTheme(theme.id);
  }

  window.UI_BAR_THEMES = UI_BAR_THEMES;
  window.applyUiBarTheme = function (id) {
    if (id === 'magenta' && !hasMagentaDiscovered()) id = 'slate';
    var theme = themeById(id);
    applyTheme(theme);
    saveTheme(theme.id);
  };
  window.cycleUiBarTheme = cycleTheme;
  window.pretextHasMagentaDiscovered = hasMagentaDiscovered;

  // Restore the last palette the user left it on (persisted in localStorage);
  // fall back to grey when nothing valid is saved. Magenta stays locked until
  // the 1% hot-pink typography roll has been discovered once.
  applyTheme(themeById(loadSavedThemeId() || 'slate'));

  const __pretextReadyBoot_1 = function () {
    var banner = document.querySelector('.nav-input-container.top-banner')
      || document.querySelector('.gui-nav-container .div-block-238');
    if (banner) {
      banner.style.cursor = 'pointer';
      banner.title = 'Click to cycle bar / activity color sets';
      banner.addEventListener('click', function (e) {
        e.preventDefault();
        cycleTheme(1);
      });
    }
  };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextReadyBoot_1, { once: true });
} else {
  __pretextReadyBoot_1();
}
})();

/* ---- silh-split.js ---- */

(function () {
  function isSilhWhitespace(char) {
    return char === ' ' || char === '\u00a0' || char === '\t';
  }

  window.pretextSplitSilhTitleEl = function (el) {
    if (!el || el.__silhSplitDone) return;
    const text = el.textContent || '';
    el.textContent = '';
    for (const char of text) {
      const span = document.createElement('span');
      if (isSilhWhitespace(char)) {
        span.className = 'silh-ch-space';
        span.textContent = '\u00a0';
        span.setAttribute('aria-hidden', 'true');
      } else {
        span.textContent = char;
      }
      span.style.display = 'inline-block';
      el.appendChild(span);
    }
    el.__silhSplitDone = true;
    if (typeof window.pretextWireSilhLetterTabFocus === 'function') {
      window.pretextWireSilhLetterTabFocus(el);
    }
  };

  window.pretextIsSilhWhitespace = isSilhWhitespace;
})();

/* ---- silh-axes.js ---- */

const DEFAULT_AXES = {
  wght: [88, 175],   // weight axis (locked during randomize; Shift+=/- adjust live)
  MONO: [0, 100],    // monospace axis
  SANS: [0, 100]     // sans↔serif axis ([/] step live; 100=sans, 0=serif)
};

let FIXED_WEIGHT = 122;            // starting locked weight value
let FIXED_SANS = 0;                // live SANS axis (0=serif … 100=sans)
const RANDOMIZE_EVERY_MS = 8000;   // every 8 seconds
const TRANSITION_MS = 350;         // smooth animation time
const IDLE_MS = 4000;              // 4s idle -> revert to passive

// ====== HELPERS ======
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function getAxesForEl(el) {
  try { return el.dataset.axes ? JSON.parse(el.dataset.axes) : DEFAULT_AXES; }
  catch (_) { return DEFAULT_AXES; }
}

function parseVFS(str) {
  const map = {};
  if (!str || str === 'normal') return map;
  str.split(',').forEach(part => {
    const m = part.trim().match(/["']?([A-Za-z0-9]{4})["']?\s+(-?\d+(\.\d+)?)/);
    if (m) map[m[1]] = parseFloat(m[2]);
  });
  return map;
}
function buildVFS(map) {
  return Object.entries(map).map(([tag, val]) => `'${tag}' ${Math.round(val)}`).join(', ');
}

function pickAxisValue(tag, el, axes) {
  const [min, max] = axes[tag];

  if (tag === 'SANS' && (el.classList.contains('d0t') || el.classList.contains('dummyproof'))) {
    return Math.random() < 0.05 ? 0 : 100;
  }
  if (tag === 'wght') return FIXED_WEIGHT;
  return randInt(min, max);
}

function randomizeElement(el) {
  randomizeSilhTitle(el);
}

function silhAxisTargets(el) {
  if (el.classList?.contains('silh-title')) {
    const spans = el.querySelectorAll(':scope > span');
    if (spans.length) return Array.from(spans);
  }
  return [el];
}

function silhStairWeightActive() {
  return document.documentElement.dataset.pretextSilhStairWeight === '1';
}

function silhMonoStairActive() {
  return document.documentElement.dataset.pretextSilhMonoStair === '1';
}

function silhSansStairActive() {
  return document.documentElement.dataset.pretextSilhSansStair === '1';
}

function randomizeSilhTitle(title) {
  const axes = getAxesForEl(title);
  const transition =
    TRANSITION_MS > 0
      ? `font-variation-settings ${TRANSITION_MS}ms ease, font-weight ${TRANSITION_MS}ms ease`
      : '';
  const stair = silhStairWeightActive();
  const monoStair = silhMonoStairActive();
  const sansStair = silhSansStairActive();
  // Shared MONO/SANS roll for the title; stair axes stay per-letter.
  const mono = axes.MONO ? pickAxisValue('MONO', title, axes) : null;
  const sans = axes.SANS ? pickAxisValue('SANS', title, axes) : null;
  const lockedW = axes.wght ? pickAxisValue('wght', title, axes) : null;
  silhAxisTargets(title).forEach((target) => {
    if (transition) target.style.transition = transition;
    const map = parseVFS(getComputedStyle(target).fontVariationSettings);
    if (mono != null) {
      map.MONO = monoStair && 'MONO' in map ? map.MONO : mono;
    }
    if (sans != null) {
      map.SANS = sansStair && 'SANS' in map ? map.SANS : sans;
    }
    if (axes.wght) {
      map.wght = stair && 'wght' in map ? map.wght : lockedW;
    }
    target.style.fontVariationSettings = buildVFS(map);
    if (map.wght != null) target.style.fontWeight = map.wght;
  });
}

function cacheSilhTitle(title) {
  silhAxisTargets(title).forEach(cachePassive);
}

function restoreSilhTitle(title) {
  silhAxisTargets(title).forEach(restorePassive);
}

function setSilhTitleWeight(title, weight) {
  silhAxisTargets(title).forEach((target) => setWeight(target, weight));
}

function setSilhTitleSans(title, sans) {
  silhAxisTargets(title).forEach((target) => setSans(target, sans));
}

function cachePassive(el) {
  const cs = getComputedStyle(el);
  el.dataset.passiveVfs = cs.fontVariationSettings;
  el.dataset.passiveFw  = cs.fontWeight;
}

function restorePassive(el) {
  if (TRANSITION_MS > 0) {
    el.style.transition = `font-variation-settings ${TRANSITION_MS}ms ease, font-weight ${TRANSITION_MS}ms ease`;
  }
  if (el.dataset.passiveVfs) el.style.fontVariationSettings = el.dataset.passiveVfs;
  if (el.dataset.passiveFw)  el.style.fontWeight = el.dataset.passiveFw;
}

function setWeight(el, weight) {
  const cs = getComputedStyle(el);
  const map = parseVFS(cs.fontVariationSettings);
  if (!('wght' in map)) map.wght = weight;
  map.wght = weight;
  el.style.fontVariationSettings = buildVFS(map);
  el.style.fontWeight = weight;
}

function setSans(el, sans) {
  const cs = getComputedStyle(el);
  const map = parseVFS(cs.fontVariationSettings);
  if (!('wght' in map)) map.wght = FIXED_WEIGHT;
  map.SANS = sans;
  el.style.fontVariationSettings = buildVFS(map);
}

function setMono(el, mono) {
  const cs = getComputedStyle(el);
  const map = parseVFS(cs.fontVariationSettings);
  if (!('wght' in map)) map.wght = FIXED_WEIGHT;
  map.MONO = mono;
  el.style.fontVariationSettings = buildVFS(map);
}

/** One page-wide roll on refresh: interpolate SANS/MONO to their opposite poles. */
const SILH_REFRESH_AXIS_FLIP_CHANCE = 0.05;
/** One page-wide roll: silh-title at the lowest wght. */
const SILH_MIN_WEIGHT_CHANCE = 0.05;
/**
 * One page-wide roll: each title-row letter steps +8 wght from the left.
 */
const SILH_STAIR_WEIGHT_CHANCE = 0.05;
const SILH_STAIR_WEIGHT_STEP = 8;
/**
 * One page-wide roll: each title-row letter starts at max wght and steps −10 left→right.
 */
const SILH_STAIR_WEIGHT_REVERSE_CHANCE = 0.05;
const SILH_STAIR_WEIGHT_REVERSE_STEP = 10;
/**
 * One page-wide roll: each `.silh-title` steps +1 MONO (0→100) left→right.
 * Force with `?silhMonoStair=1`.
 */
/**
 * Off for now. Force with `?silhMonoStair=1`.
 * Each `.silh-title` steps +1 MONO (0 proportional → 100 mono).
 */
const SILH_STAIR_MONO_CHANCE = 0;
const SILH_STAIR_MONO_STEP = 1;
/**
 * Each `.silh-title` steps −1 SANS (100 sans → 0 serif).
 * Force with `?silhSansStair=1`.
 */
const SILH_STAIR_SANS_CHANCE = 0;
const SILH_STAIR_SANS_STEP = 1;

function flipAxisPole(value, min, max) {
  const v = typeof value === 'number' && !Number.isNaN(value) ? value : min;
  const mid = (min + max) / 2;
  return v >= mid ? min : max;
}

function flippedAxisMap(map, axes) {
  const next = { ...map };
  if (axes.SANS) next.SANS = flipAxisPole(next.SANS, axes.SANS[0], axes.SANS[1]);
  if (axes.MONO) next.MONO = flipAxisPole(next.MONO, axes.MONO[0], axes.MONO[1]);
  return next;
}

function applySilhAxisFlip(el) {
  const axes = getAxesForEl(el);
  const cs = getComputedStyle(el);
  const map = parseVFS(cs.fontVariationSettings);
  if (!('wght' in map)) map.wght = FIXED_WEIGHT;
  const flipped = flippedAxisMap(map, axes);
  const vfs = buildVFS(flipped);
  if (TRANSITION_MS > 0) {
    el.style.transition = `font-variation-settings ${TRANSITION_MS}ms ease, font-weight ${TRANSITION_MS}ms ease`;
  }
  el.style.fontVariationSettings = vfs;
  if ('wght' in flipped) el.style.fontWeight = flipped.wght;
  el.dataset.passiveVfs = vfs;
  el.dataset.passiveFw = String(flipped.wght ?? cs.fontWeight);
}

function collectSilhAxisFlipTargets() {
  const targets = [];
  const seen = new Set();
  const add = (el) => {
    if (!el || seen.has(el)) return;
    seen.add(el);
    targets.push(el);
  };
  document.querySelectorAll('.silh-title').forEach((title) => {
    const spans = title.querySelectorAll(':scope > span');
    if (spans.length) spans.forEach(add);
    else add(title);
  });
  document.querySelectorAll('.spawned-letter').forEach(add);
  return targets;
}

function maybeFlipSilhAxesOnLoad() {
  if (Math.random() >= SILH_REFRESH_AXIS_FLIP_CHANCE) return false;
  document.documentElement.dataset.pretextSilhAxisFlip = '1';
  window.__pretextNoteLoadEffect?.('silh-axis-flip');
  collectSilhAxisFlipTargets().forEach(applySilhAxisFlip);
  return true;
}

function maybeMinWeightSilhTitlesOnLoad() {
  if (Math.random() >= SILH_MIN_WEIGHT_CHANCE) return false;
  const minW = DEFAULT_AXES.wght[0];
  FIXED_WEIGHT = minW;
  document.documentElement.dataset.pretextSilhMinWeight = '1';
  window.__pretextNoteLoadEffect?.('silh-min-weight');
  document.querySelectorAll('.silh-title').forEach((title) => {
    silhAxisTargets(title).forEach((target) => setWeight(target, minW));
  });
  return true;
}

function ensureSilhTitleSplitForStair(title) {
  if (!title || title.__silhSplitDone) return;
  if (typeof window.pretextSplitSilhTitleEl === 'function') {
    window.pretextSplitSilhTitleEl(title);
    return;
  }
  const text = title.textContent || '';
  title.textContent = '';
  for (const char of text) {
    const span = document.createElement('span');
    span.textContent = char;
    span.style.display = 'inline-block';
    if (char === ' ' || char === '\u00a0') span.classList.add('silh-ch-space');
    title.appendChild(span);
  }
  title.__silhSplitDone = true;
}

function isSilhStairLetterSpan(span) {
  if (!span || span.classList.contains('silh-ch-space')) return false;
  const t = span.textContent || '';
  // Skip whitespace and format chars (ZWSP / LRM / etc.).
  if (!t.replace(/[\s\u200b\u200e\u200f\ufeff]/g, '').length) return false;
  return true;
}

function collectSilhStairLettersInRoot(root) {
  const letters = [];
  const titles = root.querySelectorAll
    ? root.querySelectorAll('.silh-title')
    : [];
  // Prefer direct letter titles under a row; fall back to root itself.
  const list = titles.length ? titles : (root.classList?.contains('silh-title') ? [root] : []);
  list.forEach((title) => {
    ensureSilhTitleSplitForStair(title);
    title.querySelectorAll(':scope > span').forEach((span) => {
      if (!isSilhStairLetterSpan(span)) return;
      letters.push(span);
    });
  });
  // DOM order matches reading order; jitter/transform must not reshuffle weights.
  return letters;
}

/**
 * One stair per `.title-row` (each brand/section line). Sitewide would clamp
 * to max wght after ~9 letters and flatten the look.
 */
function collectSilhStairGroups() {
  const rows = document.querySelectorAll('.title-row');
  if (rows.length) {
    return Array.from(rows)
      .map((row) => collectSilhStairLettersInRoot(row))
      .filter((letters) => letters.length > 0);
  }
  // Fallback: one group for every silh-title on the page.
  const letters = collectSilhStairLettersInRoot(document);
  return letters.length ? [letters] : [];
}

/**
 * Ascending: lightest at the first letter, then +step.
 * Reverse: heaviest at the first letter, then −step.
 */
function applySilhStairWeights(direction = 'up') {
  const [minW, maxW] = DEFAULT_AXES.wght;
  const step =
    direction === 'down' ? SILH_STAIR_WEIGHT_REVERSE_STEP : SILH_STAIR_WEIGHT_STEP;
  collectSilhStairGroups().forEach((letters) => {
    letters.forEach((span, i) => {
      const w =
        direction === 'down'
          ? clamp(maxW - i * step, minW, maxW)
          : clamp(minW + i * step, minW, maxW);
      setWeight(span, w);
    });
  });
}

function scheduleSilhStairApply(direction) {
  document.documentElement.dataset.pretextSilhStairWeight = '1';
  if (direction === 'down') {
    document.documentElement.dataset.pretextSilhStairWeightReverse = '1';
  }
  // After split/jitter DCL handlers; one extra frame so spans exist.
  requestAnimationFrame(() => {
    applySilhStairWeights(direction);
    document.querySelectorAll('.silh-title, .spawned-letter').forEach(cacheSilhTitle);
  });
}

function maybeStairWeightSilhTitlesOnLoad() {
  if (Math.random() >= SILH_STAIR_WEIGHT_CHANCE) return false;
  window.__pretextNoteLoadEffect?.('silh-stair-weight');
  scheduleSilhStairApply('up');
  return true;
}

function maybeReverseStairWeightSilhTitlesOnLoad() {
  if (Math.random() >= SILH_STAIR_WEIGHT_REVERSE_CHANCE) return false;
  window.__pretextNoteLoadEffect?.('silh-stair-weight-reverse');
  scheduleSilhStairApply('down');
  return true;
}

function isSilhTitleLetterNode(title) {
  if (!title || !title.classList?.contains('silh-title')) return false;
  const t = title.textContent || '';
  if (!t.replace(/[\s\u200b\u200e\u200f\ufeff]/g, '').length) return false;
  return true;
}

function silhMonoStairForced() {
  try {
    return new URLSearchParams(window.location.search).get('silhMonoStair') === '1';
  } catch (_) {
    return false;
  }
}

/**
 * Sitewide: first letter title = proportional (MONO 0), then +1 MONO per `.silh-title`.
 */
function applySilhMonoStair() {
  const [minM, maxM] = DEFAULT_AXES.MONO;
  let i = 0;
  document.querySelectorAll('.silh-title').forEach((title) => {
    if (!isSilhTitleLetterNode(title)) return;
    const mono = clamp(minM + i * SILH_STAIR_MONO_STEP, minM, maxM);
    i += 1;
    ensureSilhTitleSplitForStair(title);
    silhAxisTargets(title).forEach((target) => {
      if (target.classList?.contains('silh-ch-space')) return;
      const t = target.textContent || '';
      if (!t.replace(/[\s\u200b\u200e\u200f\ufeff]/g, '').length) return;
      setMono(target, mono);
    });
  });
}

function scheduleSilhMonoStairApply() {
  document.documentElement.dataset.pretextSilhMonoStair = '1';
  requestAnimationFrame(() => {
    applySilhMonoStair();
    document.querySelectorAll('.silh-title, .spawned-letter').forEach(cacheSilhTitle);
  });
}

function maybeMonoStairSilhTitlesOnLoad() {
  const forced = silhMonoStairForced();
  if (!forced && Math.random() >= SILH_STAIR_MONO_CHANCE) return false;
  window.__pretextNoteLoadEffect?.('silh-stair-mono');
  scheduleSilhMonoStairApply();
  return true;
}

function silhSansStairForced() {
  try {
    return new URLSearchParams(window.location.search).get('silhSansStair') === '1';
  } catch (_) {
    return false;
  }
}

/**
 * Sitewide: first letter title = sans (SANS 100), then −1 SANS per `.silh-title` toward serif.
 */
function applySilhSansStair() {
  const [minS, maxS] = DEFAULT_AXES.SANS;
  let i = 0;
  document.querySelectorAll('.silh-title').forEach((title) => {
    if (!isSilhTitleLetterNode(title)) return;
    const sans = clamp(maxS - i * SILH_STAIR_SANS_STEP, minS, maxS);
    i += 1;
    ensureSilhTitleSplitForStair(title);
    silhAxisTargets(title).forEach((target) => {
      if (target.classList?.contains('silh-ch-space')) return;
      const t = target.textContent || '';
      if (!t.replace(/[\s\u200b\u200e\u200f\ufeff]/g, '').length) return;
      setSans(target, sans);
    });
  });
}

function scheduleSilhSansStairApply() {
  document.documentElement.dataset.pretextSilhSansStair = '1';
  requestAnimationFrame(() => {
    applySilhSansStair();
    document.querySelectorAll('.silh-title, .spawned-letter').forEach(cacheSilhTitle);
  });
}

function maybeSansStairSilhTitlesOnLoad() {
  const forced = silhSansStairForced();
  if (!forced && Math.random() >= SILH_STAIR_SANS_CHANCE) return false;
  window.__pretextNoteLoadEffect?.('silh-stair-sans');
  scheduleSilhSansStairApply();
  return true;
}

function finalizeSilhAxisLoadState() {
  maybeFlipSilhAxesOnLoad();
  maybeMinWeightSilhTitlesOnLoad();
  // Independent rolls; if both weight stairs land, reverse applies second and wins.
  const stairUp = maybeStairWeightSilhTitlesOnLoad();
  const stairDown = maybeReverseStairWeightSilhTitlesOnLoad();
  const monoStair = maybeMonoStairSilhTitlesOnLoad();
  const sansStair = maybeSansStairSilhTitlesOnLoad();
  if (!stairUp && !stairDown && !monoStair && !sansStair) {
    document.querySelectorAll('.silh-title, .spawned-letter').forEach(cacheSilhTitle);
  }
}

function scheduleSilhAxisFlipOnLoad() {
  const schedule = () => requestAnimationFrame(() => requestAnimationFrame(finalizeSilhAxisLoadState));
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', schedule, { once: true });
  } else {
    schedule();
  }
}
scheduleSilhAxisFlipOnLoad();

// ====== MAIN ======
// Wait for DOM — Webflow freeform head can run before .silh-title exists.
(function () {
  /** Live pool — refreshed when soft-nav swaps mast HTML. */
  let titles = [];
  let axisBooted = false;
  let intervalHandle;
  let idleHandle;

  const startInterval = () => {
    stopInterval();
    intervalHandle = setInterval(() => {
      if (document.hidden || !titles.length) return;
      randomizeSilhTitle(titles[Math.floor(Math.random() * titles.length)]);
    }, RANDOMIZE_EVERY_MS);
  };
  const stopInterval = () => {
    if (intervalHandle) clearInterval(intervalHandle);
    intervalHandle = null;
  };

  const resetIdleTimer = () => {
    if (idleHandle) clearTimeout(idleHandle);
    idleHandle = setTimeout(() => {
      titles.forEach(restoreSilhTitle);
      stopInterval();
    }, IDLE_MS);
    if (!intervalHandle && !document.hidden) startInterval();
  };

  function bindTitleEl(el) {
    if (!(el instanceof Element) || el.__silhAxisBound) return;
    el.__silhAxisBound = true;
    el.style.cursor = 'pointer';
    el.addEventListener('mouseenter', () => {
      resetIdleTimer();
      randomizeSilhTitle(el);
    });
    el.addEventListener('focus', () => {
      resetIdleTimer();
      randomizeSilhTitle(el);
    });
  }

  /**
   * Split + hover/focus-bind silh titles under `root` (or document).
   * Soft-nav calls this after swapping `#shell-mast` HTML.
   */
  function refreshSilhAxisTitles(root) {
    const scope =
      root && typeof root.querySelectorAll === 'function' ? root : document;
    scope.querySelectorAll('.silh-title, .spawned-letter').forEach((el) => {
      if (typeof window.pretextSplitSilhTitleEl === 'function') {
        window.pretextSplitSilhTitleEl(el);
      }
      bindTitleEl(el);
      cacheSilhTitle(el);
    });
    titles = Array.from(document.querySelectorAll('.silh-title, .spawned-letter'));
    if (typeof window.pretextWireSilhLetterTabFocus === 'function') {
      window.pretextWireSilhLetterTabFocus(scope === document ? undefined : scope);
    }
    if (axisBooted) resetIdleTimer();
    return titles.length;
  }

  window.__pretextRefreshSilhTitles = refreshSilhAxisTitles;

  const bootSilhAxesMain = () => {
    if (axisBooted) {
      refreshSilhAxisTitles(document);
      return;
    }
    axisBooted = true;

    function isSilhIdleExemptTarget(target) {
      if (!target || !target.closest) return false;
      return (
        target.closest(
          '.gui-nav-container, .nav-header, .cs-mast, #shell-mast, #pretext-reading-history, #pretext-sand-panel, #pretext-sand-fab',
        ) !== null
      );
    }

    const activityEvents = ['mousemove', 'keydown', 'scroll', 'touchstart'];
    activityEvents.forEach((ev) => {
      if (ev === 'mousemove') {
        window.addEventListener(
          ev,
          (e) => {
            if (isSilhIdleExemptTarget(e.target)) return;
            resetIdleTimer();
          },
          { passive: true },
        );
        return;
      }
      window.addEventListener(ev, resetIdleTimer, { passive: true });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopInterval();
      else resetIdleTimer();
    });

    // Keyboard: [ / ] → SANS axis; Shift+= / Shift+- → weight; Shift+T / Shift+Y → size
    function isEditableTarget(t) {
      return t.closest?.(
        'input, textarea, select, [contenteditable=""], [contenteditable="true"]',
      );
    }
    function adjustWeight(delta) {
      if (silhStairWeightActive()) return;
      const [minW, maxW] = DEFAULT_AXES.wght;
      FIXED_WEIGHT = clamp(FIXED_WEIGHT + delta, minW, maxW);
      titles.forEach((el) => setSilhTitleWeight(el, FIXED_WEIGHT));
      resetIdleTimer();
    }
    function adjustFallenLetterSans(sans) {
      const layer = document.getElementById('pretext-fallen-letter-layer');
      if (!layer) return;
      for (const el of layer.children) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.classList.contains('pretext-extrude-letter-mix-stamp')) continue;
        if (el.classList.contains('pretext-pixel-sort-mix-stamp')) continue;
        setSans(el, sans);
      }
    }
    function adjustSans(delta) {
      if (silhSansStairActive()) return;
      const [minS, maxS] = DEFAULT_AXES.SANS;
      FIXED_SANS = clamp(FIXED_SANS + delta, minS, maxS);
      titles.forEach((el) => setSilhTitleSans(el, FIXED_SANS));
      // Fallen chips are reparented out of .silh-title — nudge SANS on them too.
      adjustFallenLetterSans(FIXED_SANS);
      resetIdleTimer();
    }
    function adjustTitleSize(delta) {
      document.querySelectorAll('.silh-title').forEach((el) => {
        const px = parseFloat(getComputedStyle(el).fontSize) || 16;
        const next = Math.max(6, px + delta);
        el.style.fontSize = next + 'px';
      });
      // Fallen chips are reparented out of .silh-title — grow them too.
      window.__pretextAdjustFallenLetterSize?.(delta);
      // Keep Recent Activity below the fixed header as titles grow/shrink.
      window.__pretextSyncBottomStackToSilhTitles?.();
      resetIdleTimer();
    }
    window.addEventListener('keydown', (e) => {
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // [ / ] → SANS axis (±10); [ = more sans, ] = more serif
      if (!e.shiftKey && (e.key === '[' || e.code === 'BracketLeft')) {
        e.preventDefault();
        adjustSans(+10);
        return;
      }
      if (!e.shiftKey && (e.key === ']' || e.code === 'BracketRight')) {
        e.preventDefault();
        adjustSans(-10);
        return;
      }
      // Shift+= / Shift+- → fine weight (±1)
      if (!e.shiftKey) return;
      if (e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        adjustWeight(+1);
        return;
      }
      if (e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        adjustWeight(-1);
        return;
      }
      // Shift+T / Shift+Y → silh-title size (±2px, min 6)
      if (e.code === 'KeyT' || e.key === 't' || e.key === 'T') {
        e.preventDefault();
        adjustTitleSize(2);
        return;
      }
      if (e.code === 'KeyY' || e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        adjustTitleSize(-2);
        return;
      }
    });

    refreshSilhAxisTitles(document);
    startInterval();
    resetIdleTimer();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSilhAxesMain, { once: true });
  } else {
    bootSilhAxesMain();
  }
})();

/* ---- silh-knockdown.js ---- */


/* ===============================================================
   Knock-down physics v3 (inter-letter AABB stack)
   - Click/dblclick any .case-peak-link to fall.
   - Press "F" to drop .silh-title letters currently in the viewport.
   - On load, a 5% chance plays the F fall on every on-screen title letter.
   - On load, a 5% chance titles already look like Shift+T ×5–10 (end state, no key spam).
   - `,` / `.` / `/` share the 5 · V and R · V knock group (side knock, floor hole).
   - Active letters collide with peers + settled supports (AABB stack),
     like extruded box fall — not pass-through to one floor pile.
   - Hitting a settled chip wakes it (cascade) so stacks compress.
   - Press "X" to reset all to their pre-fall layout.
================================================================ */
(function () {
  // ---- Tunables (mutable for e-scale fall test panel) ----
  let GRAVITY = 2100;           // px/s^2
  let AIR_DRAG = 0.0025;        // linear damping per ms
  let ANGULAR_DRAG = 0.004;     // angular damping per ms
  let FLOOR_PAD = 2;            // px above bottom
  let MAX_INIT_VX = 160;        // px/s
  let CLICK_IMPULSE_VX = 220;   // px/s
  let CLICK_IMPULSE_AV = 1.2;   // rad/s
  let MAX_TILT_AT_REST = 0.45;  // rad — readable tip, not endless spin
  let RESTITUTION = 0.22;
  let FRICTION = 0.55;
  const COLLISION_ITERS = 3;
  const WAKE_IMPACT_SPEED = 90;   // px/s — hard hit wakes settled support

  // Settle when grounded and slow (no same-frame floor freeze)
  const MAX_ACTIVE_MS = 2800;
  const STABLE_SPEED = 22;
  const STABLE_OMEGA = 0.55;
  const STABLE_MS = 140;
  const SUPPORT_SLACK_PX = 3;

  // ---- State ----
  const active = new Set();
  const settled = new Set();
  const culled = new Set();
  const byEl = new WeakMap();
  let raf = null, lastTs = 0;
  /** `/` shares the V · extrude floor hole — letters fall off-screen until it closes. */
  let letterFloorOpen = false;

  // ---- Helpers ----
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const floorY = () => window.innerHeight - FLOOR_PAD;
  const bodyMass = (b) => Math.max(1, b.w * b.h * (b.massScale || 1));
  /** Cache plate chroma samples by image src (0..1). */
  const plateChromaCache = new Map();
  let plateSampleCanvas = null;

  function readFallPhysics() {
    return {
      gravity: GRAVITY,
      airDrag: AIR_DRAG,
      angularDrag: ANGULAR_DRAG,
      floorPad: FLOOR_PAD,
      maxInitVx: MAX_INIT_VX,
      restitution: RESTITUTION,
      friction: FRICTION,
      clickImpulseVx: CLICK_IMPULSE_VX,
      clickImpulseAv: CLICK_IMPULSE_AV,
      maxTiltAtRest: MAX_TILT_AT_REST,
    };
  }

  function writeFallPhysics(partial) {
    if (!partial || typeof partial !== 'object') return readFallPhysics();
    if (partial.gravity != null) GRAVITY = clamp(Number(partial.gravity) || GRAVITY, 200, 6000);
    if (partial.airDrag != null) AIR_DRAG = clamp(Number(partial.airDrag) || AIR_DRAG, 0, 0.02);
    if (partial.angularDrag != null) {
      ANGULAR_DRAG = clamp(Number(partial.angularDrag) || ANGULAR_DRAG, 0, 0.03);
    }
    if (partial.floorPad != null) FLOOR_PAD = clamp(Number(partial.floorPad) || FLOOR_PAD, 0, 80);
    if (partial.maxInitVx != null) {
      MAX_INIT_VX = clamp(Number(partial.maxInitVx) || MAX_INIT_VX, 0, 800);
    }
    if (partial.restitution != null) {
      RESTITUTION = clamp(Number(partial.restitution) || RESTITUTION, 0, 0.95);
    }
    if (partial.friction != null) FRICTION = clamp(Number(partial.friction) || FRICTION, 0, 1);
    if (partial.clickImpulseVx != null) {
      CLICK_IMPULSE_VX = clamp(Number(partial.clickImpulseVx) || CLICK_IMPULSE_VX, 0, 900);
    }
    if (partial.clickImpulseAv != null) {
      CLICK_IMPULSE_AV = clamp(Number(partial.clickImpulseAv) || CLICK_IMPULSE_AV, 0, 6);
    }
    if (partial.maxTiltAtRest != null) {
      MAX_TILT_AT_REST = clamp(Number(partial.maxTiltAtRest) || MAX_TILT_AT_REST, 0, 1.2);
    }
    return readFallPhysics();
  }

  window.__pretextGetFallPhysics = readFallPhysics;
  window.__pretextSetFallPhysics = writeFallPhysics;

  function rotatedAABB(cx, cy, w, h, a) {
    const c = Math.cos(a), s = Math.sin(a);
    const hx = w/2, hy = h/2;
    const ax = Math.abs(c)*hx + Math.abs(s)*hy;
    const ay = Math.abs(s)*hx + Math.abs(c)*hy;
    return { minX: cx - ax, maxX: cx + ax, minY: cy - ay, maxY: cy + ay };
  }

  // Collision uses glyph ink, not the line box, so fallen letters stack on
  // their shapes. ox/oy is the ink center relative to the visual center.
  let inkMeasureCtx = null;
  const baselineRatioCache = new Map();

  function inkMeasure() {
    if (!inkMeasureCtx) inkMeasureCtx = document.createElement('canvas').getContext('2d');
    return inkMeasureCtx;
  }

  function baselineRatio(cs) {
    const key = `${cs.fontStyle}|${cs.fontWeight}|${cs.fontSize}|${cs.lineHeight}|${cs.fontFamily}|${cs.letterSpacing}`;
    const cached = baselineRatioCache.get(key);
    if (cached != null) return cached;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
    const span = document.createElement('span');
    span.style.cssText = `display:inline-block;font:${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily};letter-spacing:${cs.letterSpacing}`;
    span.textContent = 'H';
    const mark = document.createElement('span');
    mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    host.append(span, mark);
    document.body.appendChild(host);
    const box = span.getBoundingClientRect();
    const ratio = box.height > 0 ? (mark.getBoundingClientRect().top - box.top) / box.height : 0.8;
    host.remove();
    baselineRatioCache.set(key, ratio);
    return ratio;
  }

  function glyphCollider(el, boxW, boxH, scale) {
    const full = { w: boxW, h: boxH, ox: 0, oy: 0 };
    const s = scale > 0 ? scale : 1;
    const text = el.textContent || '';
    if (!text.trim()) return full;
    const cs = getComputedStyle(el);
    const ctx = inkMeasure();
    if (!ctx) return full;
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = ctx.measureText(text);
    const ascent = m.actualBoundingBoxAscent || 0;
    const descent = m.actualBoundingBoxDescent || 0;
    const left = m.actualBoundingBoxLeft || 0;
    const right = m.actualBoundingBoxRight || 0;
    const inkW = left + right;
    const inkH = ascent + descent;
    if (inkW < 0.5 || inkH < 0.5) return { w: Math.max(1, boxW * 0.08), h: Math.max(1, boxH * 0.08), ox: 0, oy: 0 };
    const localW = boxW / s;
    const localH = boxH / s;
    const baseline = baselineRatio(cs) * localH;
    const inkCx = -left + inkW / 2;
    const inkCy = baseline - ascent + inkH / 2;
    return {
      w: inkW * s,
      h: inkH * s,
      ox: (inkCx - localW / 2) * s,
      oy: (inkCy - localH / 2) * s,
    };
  }

  function bodyCenter(b) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    return {
      x: b.cx + c * b.ox - s * b.oy,
      y: b.cy + s * b.ox + c * b.oy,
    };
  }

  function bodyAABB(b) {
    const p = bodyCenter(b);
    return rotatedAABB(p.x, p.y, b.w, b.h, b.a);
  }

  /** Product of every CSS `scale(...)` on the element's inline transform. */
  function readCssScale(el) {
    const tr = el.style.transform || '';
    let scale = 1;
    const re = /scale\(([^)]+)\)/gi;
    let m;
    while ((m = re.exec(tr))) {
      const parts = m[1].split(',').map((p) => parseFloat(p.trim()));
      const sx = parts[0];
      if (!Number.isFinite(sx)) continue;
      const sy = parts.length > 1 && Number.isFinite(parts[1]) ? parts[1] : sx;
      scale *= (Math.abs(sx) + Math.abs(sy)) * 0.5;
    }
    return scale > 0 ? scale : 1;
  }

  function applyToDOM(b) {
    // Center-anchored so shuffle translates stay baked into cx/cy and stamp
    // scale survives as an explicit scale() beside the physics rotation.
    b.el.style.left = Math.round(b.cx) + 'px';
    b.el.style.top  = Math.round(b.cy) + 'px';
    const sc = b.scale && b.scale !== 1 ? ` scale(${b.scale})` : '';
    b.el.style.transform = `translate(-50%, -50%)${sc} rotate(${b.a}rad)`;
    // Depth-sort with extruded brush-5 portals in the same mix layer.
    const aabb = bodyAABB(b);
    b.el.style.zIndex = String(Math.max(1, Math.round(aabb.maxY) + 1000));
  }

  /** Shared with extruded stamp portals — depth-sort by Y so letters mix in. */
  function ensureFallenLetterLayer() {
    let layer = document.getElementById('pretext-fallen-letter-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'pretext-fallen-letter-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
    return layer;
  }

  /** Freeze sibling order before any letter leaves the parent — nextSibling goes stale mid-fall. */
  function stampParentOrder(parent) {
    if (!parent || parent.__silhOrdStamped) return;
    let i = 0;
    for (const n of parent.childNodes) {
      if (n.nodeType === 1) {
        n.__silhOrd = i;
        i += 1;
      }
    }
    parent.__silhOrdStamped = true;
  }

  function childOrd(el) {
    if (el && el.__fall_orig && Number.isFinite(el.__fall_orig.childIndex)) {
      return el.__fall_orig.childIndex;
    }
    if (el && Number.isFinite(el.__silhOrd)) return el.__silhOrd;
    return 0;
  }

  function fixAtCurrent(el, preRect) {
    const r = preRect || el.getBoundingClientRect();
    const scale = readCssScale(el);
    // Bake type BEFORE reparent — leaving .silh-title drops inherited vw/em size.
    const cs = getComputedStyle(el);
    if (!el.__fall_orig) {
      const parent = el.parentNode;
      stampParentOrder(parent);
      const childIndex = Number.isFinite(el.__silhOrd)
        ? el.__silhOrd
        : parent
          ? Array.prototype.indexOf.call(parent.children, el)
          : 0;
      el.__fall_orig = {
        position: el.style.position, left: el.style.left, top: el.style.top,
        right: el.style.right, bottom: el.style.bottom, transform: el.style.transform,
        transition: el.style.transition, pointerEvents: el.style.pointerEvents,
        transformOrigin: el.style.transformOrigin, zIndex: el.style.zIndex,
        display: el.style.display, marginRight: el.style.marginRight,
        width: el.style.width,
        height: el.style.height,
        maxWidth: el.style.maxWidth,
        maxHeight: el.style.maxHeight,
        aspectRatio: el.style.aspectRatio,
        overflow: el.style.overflow,
        fontSize: el.style.fontSize,
        fontFamily: el.style.fontFamily,
        fontWeight: el.style.fontWeight,
        fontStyle: el.style.fontStyle,
        fontVariationSettings: el.style.fontVariationSettings,
        lineHeight: el.style.lineHeight,
        letterSpacing: el.style.letterSpacing,
        color: el.style.color,
        parent,
        childIndex,
      };
    }
    // Image plates / cubes have no font to bake — lock pixel box from the shot.
    // Leaving .id-strip drops the strip img size rules; without this, intrinsic
    // width/height attrs explode the aspect ratio (e.g. 667×203 from a 202 box).
    if (isPlateFallEl(el) && r.width > 0 && r.height > 0) {
      el.style.width = r.width + 'px';
      el.style.height = r.height + 'px';
      el.style.maxWidth = r.width + 'px';
      el.style.maxHeight = r.height + 'px';
      el.style.aspectRatio = 'auto';
      el.style.overflow = 'hidden';
      bakePlateFallMedia(el, r.width, r.height);
    }
    const fontPx = parseFloat(cs.fontSize);
    if (Number.isFinite(fontPx) && fontPx > 0) el.style.fontSize = fontPx + 'px';
    if (cs.fontFamily) el.style.fontFamily = cs.fontFamily;
    if (cs.fontWeight) el.style.fontWeight = cs.fontWeight;
    if (cs.fontStyle) el.style.fontStyle = cs.fontStyle;
    if (cs.fontVariationSettings && cs.fontVariationSettings !== 'normal') {
      el.style.fontVariationSettings = cs.fontVariationSettings;
    }
    if (cs.lineHeight && cs.lineHeight !== 'normal') el.style.lineHeight = cs.lineHeight;
    if (cs.letterSpacing && cs.letterSpacing !== 'normal') el.style.letterSpacing = cs.letterSpacing;
    if (cs.color) el.style.color = cs.color;
    el.style.position = 'fixed';
    el.style.left = (r.left + r.width / 2) + 'px';
    el.style.top  = (r.top + r.height / 2) + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.display = 'inline-block';
    el.style.marginRight = '0';
    el.style.transform = scale !== 1
      ? `translate(-50%, -50%) scale(${scale}) rotate(0rad)`
      : 'translate(-50%, -50%) rotate(0rad)';
    el.style.transition = 'none';
    el.style.pointerEvents = 'none';
    el.style.transformOrigin = '50% 50%';
    // Depth-sort with extruded portals — lower on screen paints in front.
    el.style.zIndex = String(Math.max(1, Math.round(r.bottom) + 1000));
    ensureFallenLetterLayer().appendChild(el);
    return { r, scale };
  }

  /** Saturation score from an rgb triple (0 = grey, 1 = vivid). */
  function rgbChromaScore(r255, g255, b255) {
    const r = r255 / 255;
    const g = g255 / 255;
    const b = b255 / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 1e-6) return 0;
    const sat = (max - min) / max;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Mid-luma chroma counts most; near-black/white mute the score.
    return clamp(sat * (1 - Math.abs(luma - 0.5) * 0.7), 0, 1);
  }

  function parseCssRgb(str) {
    if (!str) return null;
    const m = String(str).trim().match(
      /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i,
    );
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    const h = String(str).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (h) {
      let hex = h[1];
      if (hex.length === 3) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      }
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
    return null;
  }

  /**
   * Plate colorfulness 0..1. Prefers --portfolio-lazy-color (already the
   * dominant plate tint, CORS-safe). Canvas sample is best-effort only —
   * cross-origin strip assets usually taint getImageData.
   */
  function samplePlateChroma(el) {
    if (!el) return 0.35;
    const img =
      (el.tagName === 'IMG' ? el : null) ||
      (el.querySelector && (
        el.querySelector('.img-cube-face--0 img') ||
        el.querySelector('img.preview-img') ||
        el.querySelector('img')
      ));
    const cacheKey = img
      ? (img.currentSrc || img.src || '')
      : (el.id || el.className || 'plate');
    if (cacheKey && plateChromaCache.has(cacheKey)) {
      return plateChromaCache.get(cacheKey);
    }

    // 1) Lazy dominant color on the plate / cube host / img.
    const colorNodes = [];
    if (img) colorNodes.push(img);
    if (el.querySelector) {
      const host = el.querySelector('.img-cube-host, .img-cube-face--0');
      if (host) colorNodes.push(host);
    }
    colorNodes.push(el);
    for (let i = 0; i < colorNodes.length; i++) {
      const node = colorNodes[i];
      if (!node || !node.nodeType) continue;
      const cs = getComputedStyle(node);
      const lazy = (cs.getPropertyValue('--portfolio-lazy-color') || '').trim();
      const rgb = parseCssRgb(lazy) || parseCssRgb(cs.backgroundColor);
      if (!rgb) continue;
      // Near-white lazy placeholders (#eaeaea / #fff) — keep looking, else mid weight.
      const isPlaceholder =
        Math.abs(rgb[0] - rgb[1]) < 4 &&
        Math.abs(rgb[1] - rgb[2]) < 4 &&
        rgb[0] > 220;
      if (isPlaceholder) {
        if (i < colorNodes.length - 1) continue;
        if (cacheKey) plateChromaCache.set(cacheKey, 0.4);
        return 0.4;
      }
      const score = rgbChromaScore(rgb[0], rgb[1], rgb[2]);
      if (cacheKey) plateChromaCache.set(cacheKey, score);
      return score;
    }

    // 2) Same-origin canvas sample when pixels are readable.
    if (img && img.complete && img.naturalWidth > 0) {
      try {
        if (!plateSampleCanvas) {
          plateSampleCanvas = document.createElement('canvas');
        }
        const size = 24;
        plateSampleCanvas.width = size;
        plateSampleCanvas.height = size;
        const ctx = plateSampleCanvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;
          let sum = 0;
          let n = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 20) continue;
            sum += rgbChromaScore(data[i], data[i + 1], data[i + 2]);
            n += 1;
          }
          if (n) {
            const score = clamp(sum / n, 0, 1);
            if (cacheKey) plateChromaCache.set(cacheKey, score);
            return score;
          }
        }
      } catch (_) {
        /* tainted — ignore */
      }
    }

    return 0.35;
  }

  /** Map chroma → gravity/mass multipliers (muted light, vivid heavy). */
  function plateFallWeights(chroma) {
    const c = clamp(Number(chroma) || 0, 0, 1);
    return {
      chroma: c,
      gScale: 0.52 + c * 1.15,     // ~0.52 muted → ~1.67 vivid
      massScale: 0.6 + c * 1.25,   // heavier colorful plates in collisions
      // Keep spin gentle — chroma weight is mostly gravity, not tumble chaos.
      spinBoost: 0.28 + c * 0.35,
    };
  }

  function makeBody(el, withImpulse, clickX, preRect) {
    const { r, scale } = fixAtCurrent(el, preRect);
    const cx = r.left + r.width/2;
    const dir = Math.sign((clickX ?? cx) - cx) || (Math.random()<0.5 ? -1 : 1);
    const isPlate = isPlateFallEl(el);
    let vx = (Math.random()*2 - 1) * MAX_INIT_VX;
    let av = (Math.random()*2 - 1) * 0.55;
    if (withImpulse) { vx += dir * CLICK_IMPULSE_VX; av += dir * CLICK_IMPULSE_AV; }
    let gScale = 1;
    let massScale = 1;
    if (isPlate) {
      const w = plateFallWeights(samplePlateChroma(el));
      gScale = w.gScale;
      massScale = w.massScale;
      // Soft lateral + spin — enough to desync, not enough to chatter on land.
      vx = (Math.random() * 2 - 1) * (28 + w.chroma * 55);
      av = (Math.random() * 2 - 1) * w.spinBoost;
      if (withImpulse) {
        vx += dir * CLICK_IMPULSE_VX * 0.45;
        av += dir * CLICK_IMPULSE_AV * 0.35;
      }
    }
    const now = performance.now();
    const ink = glyphCollider(el, r.width, r.height, scale);
    const b = {
      el, w: ink.w, h: ink.h, ox: ink.ox, oy: ink.oy, scale,
      cx, cy: r.top + r.height/2,
      vx, vy: 0, a: 0, av,
      gScale,
      massScale,
      isPlate,
      settled:false,
      bornAt: now,
      lastContactAt: null,
      stableSince: null,
      grounded: false
    };
    byEl.set(el,b);
    return b;
  }

  function startFall(el, withImpulse=false, clickX=null, preRect=null) {
    // wake from settled if clicked again
    if (el.__settled) {
      const b = byEl.get(el); if (!b) return;
      b.settled = false; el.__settled = false; settled.delete(b); active.add(b);
      b.cy -= 1; // break contact
      b.grounded = false;
      b.stableSince = null;
      const dir = Math.random()<0.5 ? -1 : 1;
      b.vx += dir * CLICK_IMPULSE_VX; b.av += dir * CLICK_IMPULSE_AV;
      kick(); return;
    }
    if (el.__falling) return;
    const b = makeBody(el, withImpulse, clickX, preRect);
    el.__falling = true;
    active.add(b);
    kick();
  }

  function settle(b) {
    b.vx = b.vy = b.av = 0;
    b.a = clamp(b.a, -MAX_TILT_AT_REST, MAX_TILT_AT_REST);
    b.settled = true;
    b.grounded = true;
    applyToDOM(b);
    active.delete(b);
    settled.add(b);
    b.el.__falling = false;
    b.el.__settled = true;
    b.el.style.pointerEvents = '';
    notifyLetterImpactChanged();
  }

  function listExtrudeImpactAabbs() {
    const fn = window.pretextListExtrudeImpactAabbs;
    if (typeof fn !== 'function') return [];
    try {
      const list = fn();
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function listExtrudeImpactSamples() {
    const fn = window.pretextListExtrudeImpactSamples;
    if (typeof fn === 'function') {
      try {
        const list = fn();
        if (Array.isArray(list)) return list;
      } catch (_) { /* fall through */ }
    }
    return listExtrudeImpactAabbs();
  }

  function notifyLetterImpactChanged() {
    if (typeof window.pretextNotifyExtrudeLetterImpactChanged === 'function') {
      window.pretextNotifyExtrudeLetterImpactChanged();
    }
  }

  /**
   * Giant V · extrude AABBs swallow half the viewport. Letters whose centers sit
   * deep inside that filled rect used to resolve every frame (jitter + Matter
   * thrash). Only near-surface contact is real support / shove.
   */
  const EXTRUDE_AABB_EDGE_BAND = 56;

  function letterNearExtrudeSurface(A, box) {
    const lcx = (A.minX + A.maxX) * 0.5;
    const lcy = (A.minY + A.maxY) * 0.5;
    if (box.cx != null && box.cy != null && box.hw != null && box.hh != null) {
      const hw = box.hw;
      const hh = box.hh;
      if (hw * 2 < EXTRUDE_AABB_EDGE_BAND * 2.5 && hh * 2 < EXTRUDE_AABB_EDGE_BAND * 2.5) {
        return true;
      }
      const ang = box.angle || 0;
      const dx = lcx - box.cx;
      const dy = lcy - box.cy;
      const c = Math.cos(-ang);
      const s = Math.sin(-ang);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      const inside = Math.abs(lx) <= hw && Math.abs(ly) <= hh;
      if (!inside) return true;
      return Math.min(hw - Math.abs(lx), hh - Math.abs(ly)) <= EXTRUDE_AABB_EDGE_BAND;
    }
    const bw = box.maxX - box.minX;
    const bh = box.maxY - box.minY;
    if (bw < EXTRUDE_AABB_EDGE_BAND * 2.5 && bh < EXTRUDE_AABB_EDGE_BAND * 2.5) return true;
    const inside =
      lcx >= box.minX && lcx <= box.maxX && lcy >= box.minY && lcy <= box.maxY;
    if (!inside) return true;
    const distToEdge = Math.min(
      lcx - box.minX,
      box.maxX - lcx,
      lcy - box.minY,
      box.maxY - lcy,
    );
    return distToEdge <= EXTRUDE_AABB_EDGE_BAND;
  }

  /**
   * Wake settled chips and transfer extrude velocity into letter bodies so
   * V · extruded meshes and silh titles shove each other (not static walls).
   */
  function shoveFallenLettersFromExtrudes() {
    const samples = listExtrudeImpactSamples();
    if (!samples.length) return 0;
    let n = 0;
    const bodies = [];
    for (const set of [settled, active]) {
      for (const b of set) bodies.push(b);
    }
    for (const b of bodies) {
      const A = bodyAABB(b);
      for (let k = 0; k < samples.length; k++) {
        const box = samples[k];
        const overlapX = Math.min(A.maxX, box.maxX) - Math.max(A.minX, box.minX);
        const overlapY = Math.min(A.maxY, box.maxY) - Math.max(A.minY, box.minY);
        if (overlapX <= 0 || overlapY <= 0) continue;
        // Skip deep-inside hits on huge extrudes — those are AABB lies, not contact.
        if (!letterNearExtrudeSurface(A, box)) continue;
        if (b.settled) {
          b.el.__settled = false;
          b.settled = false;
          b.grounded = false;
          b.stableSince = null;
          settled.delete(b);
          active.add(b);
        }
        resolveBodyVsAabb(b, box);
        // Only transfer live Matter velocity — static / zero-vel samples must
        // not invent an outward kick (that jittered chips resting on the ~5%
        // floor seed and on nearly-asleep extrudes).
        const evx = box.vx || 0;
        const evy = box.vy || 0;
        const eav = box.av || 0;
        if (evx || evy || eav) {
          b.vx += evx * 0.55;
          b.vy += evy * 0.55;
          b.av += eav * 0.25;
        }
        n++;
      }
    }
    if (n) kick();
    return n;
  }

  /**
   * Treat an extruded brush-5 mesh as an immovable support.
   * Prefer oriented footprint (cx/cy/hw/hh/angle) so chips rest on the tilted
   * plank — AABB-only resolution made every support feel like a flat lid.
   */
  function resolveBodyVsAabb(a, box) {
    const A = bodyAABB(a);
    if (box.cx != null && box.cy != null && box.hw != null && box.hh != null) {
      return resolveBodyVsOriented(a, A, box);
    }
    const overlapX = Math.min(A.maxX, box.maxX) - Math.max(A.minX, box.minX);
    const overlapY = Math.min(A.maxY, box.maxY) - Math.max(A.minY, box.minY);
    if (overlapX <= 0 || overlapY <= 0) return false;
    if (!letterNearExtrudeSurface(A, box)) return false;

    let nx, ny, overlap;
    if (overlapX < overlapY) {
      nx = a.cx < (box.minX + box.maxX) * 0.5 ? -1 : 1;
      ny = 0;
      overlap = overlapX;
    } else {
      nx = 0;
      ny = a.cy < (box.minY + box.maxY) * 0.5 ? -1 : 1;
      overlap = overlapY;
    }

    return applyExtrudeContact(a, box, nx, ny, overlap, (box.minX + box.maxX) * 0.5);
  }

  /** Local-space AABB resolve against a rotated extrude, normal mapped to screen. */
  function resolveBodyVsOriented(a, A, box) {
    const ang = box.angle || 0;
    const hw = box.hw;
    const hh = box.hh;
    const lhw = (A.maxX - A.minX) * 0.5;
    const lhh = (A.maxY - A.minY) * 0.5;
    const cos = Math.cos(-ang);
    const sin = Math.sin(-ang);
    const dx = a.cx - box.cx;
    const dy = a.cy - box.cy;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    // Expand OBB by letter half-extents (axis-aligned in local — good enough for chips).
    const ex = hw + lhw;
    const ey = hh + lhh;
    if (Math.abs(lx) > ex || Math.abs(ly) > ey) return false;
    if (!letterNearExtrudeSurface(A, box)) return false;

    const penX = ex - Math.abs(lx);
    const penY = ey - Math.abs(ly);
    let lnx, lny, overlap;
    if (penX < penY) {
      lnx = lx < 0 ? -1 : 1;
      lny = 0;
      overlap = penX;
    } else {
      lnx = 0;
      lny = ly < 0 ? -1 : 1;
      overlap = penY;
    }
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const nx = lnx * c - lny * s;
    const ny = lnx * s + lny * c;
    return applyExtrudeContact(a, box, nx, ny, overlap, box.cx, ang, lny < 0);
  }

  function applyExtrudeContact(a, box, nx, ny, overlap, pivotX, surfaceAngle, onTopFace) {
    a.cx += nx * overlap;
    a.cy += ny * overlap;

    const vn = a.vx * nx + a.vy * ny;
    if (vn < 0) {
      const j = -(1 + RESTITUTION) * vn;
      a.vx += j * nx;
      a.vy += j * ny;
      const tx = -ny, ty = nx;
      const vt = a.vx * tx + a.vy * ty;
      if (Math.abs(vt) > 1e-4) {
        let jt = -vt;
        const maxF = Math.abs(j) * FRICTION;
        jt = clamp(jt, -maxF, maxF);
        a.vx += jt * tx;
        a.vy += jt * ty;
      }
      if (ny < -0.25 || onTopFace) {
        const dx = a.cx - pivotX;
        a.av += clamp(dx * 0.012, -1.2, 1.2);
        // Ease chip tilt toward the plank angle so piles read on the slant.
        if (typeof surfaceAngle === 'number' && Math.abs(surfaceAngle) > 1e-4) {
          const blend = clamp(surfaceAngle * 0.35, -MAX_TILT_AT_REST, MAX_TILT_AT_REST);
          a.a = clamp(a.a * 0.85 + blend * 0.15, -MAX_TILT_AT_REST * 1.4, MAX_TILT_AT_REST * 1.4);
        } else {
          a.a = clamp(a.a + clamp(dx * 0.0004, -0.06, 0.06), -MAX_TILT_AT_REST * 1.4, MAX_TILT_AT_REST * 1.4);
        }
        a.av *= 0.82;
      }
    }
    if (ny < -0.25 || onTopFace) a.grounded = true;
    return true;
  }

  // wake a settled target so piles can compress
  function wake(targetBody, nudgeDown=true) {
    if (!targetBody || !targetBody.el.__settled) return;
    targetBody.el.__settled = false;
    targetBody.settled = false;
    targetBody.grounded = false;
    targetBody.stableSince = null;
    settled.delete(targetBody);
    active.add(targetBody);
    if (nudgeDown) targetBody.vy += 60;
  }

  /**
   * Lightweight AABB contact: min-axis separation + normal impulse + friction.
   * Settled peers are immovable supports; active↔active share the push.
   */
  function resolveBodies(a, b, aStatic, bStatic) {
    const A = bodyAABB(a);
    const B = bodyAABB(b);
    const overlapX = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
    const overlapY = Math.min(A.maxY, B.maxY) - Math.max(A.minY, B.minY);
    if (overlapX <= 0 || overlapY <= 0) return false;

    const ac = bodyCenter(a);
    const bc = bodyCenter(b);
    let nx, ny, overlap;
    if (overlapX < overlapY) {
      nx = ac.x < bc.x ? -1 : 1;
      ny = 0;
      overlap = overlapX;
    } else {
      // Prefer stacking from above when roughly centered vertically-overlap-wise
      nx = 0;
      ny = ac.y < bc.y ? -1 : 1;
      overlap = overlapY;
    }

    const invA = aStatic ? 0 : 1 / bodyMass(a);
    const invB = bStatic ? 0 : 1 / bodyMass(b);
    const invSum = invA + invB;
    if (invSum <= 0) return false;

    const push = overlap / invSum;
    if (!aStatic) { a.cx += nx * push * invA; a.cy += ny * push * invA; }
    if (!bStatic) { b.cx -= nx * push * invB; b.cy -= ny * push * invB; }

    const rvx = a.vx - b.vx;
    const rvy = a.vy - b.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const plateHit = !!(a.isPlate || b.isPlate);
      const rest = plateHit ? Math.min(RESTITUTION, 0.08) : RESTITUTION;
      const fric = plateHit ? Math.max(FRICTION, 0.82) : FRICTION;
      const j = -(1 + rest) * vn / invSum;
      if (!aStatic) { a.vx += j * nx * invA; a.vy += j * ny * invA; }
      if (!bStatic) { b.vx -= j * nx * invB; b.vy -= j * ny * invB; }

      const tx = -ny, ty = nx;
      const vt = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty;
      if (Math.abs(vt) > 1e-4) {
        let jt = -vt / invSum;
        const maxF = Math.abs(j) * fric;
        jt = clamp(jt, -maxF, maxF);
        if (!aStatic) { a.vx += jt * tx * invA; a.vy += jt * ty * invA; }
        if (!bStatic) { b.vx -= jt * tx * invB; b.vy -= jt * ty * invB; }
      }

      // Tip a little when landing from above — keep readable, bleed spin
      if (ny !== 0) {
        const dx = a.cx - b.cx;
        const tipMul = (a.isPlate || b.isPlate) ? 0.35 : 1;
        if (!aStatic) {
          a.av += clamp(dx * 0.012 * tipMul, -1.2, 1.2);
          a.a = clamp(a.a + clamp(dx * 0.0004 * tipMul, -0.06, 0.06), -MAX_TILT_AT_REST * 1.4, MAX_TILT_AT_REST * 1.4);
          a.av *= a.isPlate ? 0.55 : 0.82;
        }
        if (!bStatic) {
          b.av -= clamp(dx * 0.008 * tipMul, -0.9, 0.9);
          b.av *= b.isPlate ? 0.55 : 0.82;
        }
      }

      // Hard impact on a settled support → wake so the pile can re-stack
      const impact = -vn;
      const wakeA = a.isPlate ? WAKE_IMPACT_SPEED * 2.4 : WAKE_IMPACT_SPEED;
      const wakeB = b.isPlate ? WAKE_IMPACT_SPEED * 2.4 : WAKE_IMPACT_SPEED;
      if (aStatic && impact > wakeA) wake(a, false);
      if (bStatic && impact > wakeB) wake(b, false);
    }

    if (!aStatic && ny < 0) a.grounded = true;
    if (!bStatic && ny > 0) b.grounded = true;
    return true;
  }

  function resolveFloorAndWalls(b, floor, W) {
    const aabb = bodyAABB(b);
    if (aabb.minX < 0) {
      b.cx -= aabb.minX;
      if (b.vx < 0) b.vx = -b.vx * RESTITUTION;
    } else if (aabb.maxX > W) {
      b.cx -= aabb.maxX - W;
      if (b.vx > 0) b.vx = -b.vx * RESTITUTION;
    }

    if (letterFloorOpen) {
      const fallen = bodyAABB(b);
      if (fallen.minY > window.innerHeight + 220) cullLetter(b);
      return false;
    }

    const aabb2 = bodyAABB(b);
    if (aabb2.maxY >= floor) {
      b.cy -= (aabb2.maxY - floor);
      if (b.isPlate) {
        // Plates: kill bounce early so they don't chatter on the floor.
        if (b.vy > 0) b.vy = Math.abs(b.vy) < 90 ? 0 : -b.vy * 0.06;
        b.vx *= 0.72;
        b.av *= 0.28;
        b.a *= 0.55;
      } else {
        if (b.vy > 0) b.vy *= -RESTITUTION;
        b.vx *= 0.88;
        b.av *= 0.55;
        b.a *= 0.78;
      }
      b.grounded = true;
      return true;
    }
    // Ceiling clamp (rare, but keeps jitter from launching off-screen)
    if (aabb2.minY < 0) {
      b.cy -= aabb2.minY;
      if (b.vy < 0) b.vy *= -0.2;
    }
    return false;
  }

  function isSupported(b, floor, extrudes) {
    const aabb = bodyAABB(b);
    if (!letterFloorOpen && aabb.maxY >= floor - SUPPORT_SLACK_PX) return true;
    for (const t of settled) {
      const bb = bodyAABB(t);
      const overlapX = Math.min(aabb.maxX, bb.maxX) - Math.max(aabb.minX, bb.minX);
      if (overlapX <= 1) continue;
      if (Math.abs(aabb.maxY - bb.minY) <= SUPPORT_SLACK_PX + 2) return true;
    }
    // Also treat another active body as a temporary support when resting on it
    for (const t of active) {
      if (t === b) continue;
      const bb = bodyAABB(t);
      const overlapX = Math.min(aabb.maxX, bb.maxX) - Math.max(aabb.minX, bb.minX);
      if (overlapX <= 1) continue;
      if (Math.abs(aabb.maxY - bb.minY) <= SUPPORT_SLACK_PX + 2 && b.cy < t.cy) return true;
    }
    // V · extruded footprints (incl. the five load-seed floor shapes)
    if (!letterFloorOpen && extrudes && extrudes.length) {
      for (let k = 0; k < extrudes.length; k++) {
        const box = extrudes[k];
        if (box.cx != null && box.cy != null && box.hw != null && box.hh != null) {
          // Resting on the upward face of the oriented plank (not the AABB lid).
          const ang = box.angle || 0;
          const cos = Math.cos(-ang);
          const sin = Math.sin(-ang);
          const dx = b.cx - box.cx;
          const dy = b.cy - box.cy;
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          const lhh = (aabb.maxY - aabb.minY) * 0.5;
          if (Math.abs(lx) > box.hw + 2) continue;
          // Letter bottom near local top edge (y increases down).
          if (Math.abs((ly + lhh) - (-box.hh)) <= SUPPORT_SLACK_PX + 3) return true;
          continue;
        }
        const overlapX = Math.min(aabb.maxX, box.maxX) - Math.max(aabb.minX, box.minX);
        if (overlapX <= 1) continue;
        if (Math.abs(aabb.maxY - box.minY) <= SUPPORT_SLACK_PX + 2) return true;
      }
    }
    return !!b.grounded;
  }

  function maybeAutoSettle(b, now, floor, extrudes) {
    if (now - b.bornAt > MAX_ACTIVE_MS && isSupported(b, floor, extrudes)) {
      settle(b);
      return true;
    }
    const speed = Math.hypot(b.vx, b.vy);
    // Plates settle sooner / while still a bit livelier — cuts floor chatter.
    const speedLim = b.isPlate ? 48 : STABLE_SPEED;
    const omegaLim = b.isPlate ? 1.1 : STABLE_OMEGA;
    const holdMs = b.isPlate ? 55 : STABLE_MS;
    const spinning = Math.abs(b.av) > omegaLim;
    if (speed < speedLim && !spinning && isSupported(b, floor, extrudes)) {
      if (b.stableSince == null) b.stableSince = now;
      if (now - b.stableSince > holdMs) {
        settle(b);
        return true;
      }
    } else {
      b.stableSince = null;
    }
    return false;
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const ms = ts - lastTs;
    const dt = Math.min(0.05, ms / 1000);
    const dampL = Math.pow(1 - AIR_DRAG, ms);
    const dampA = Math.pow(1 - ANGULAR_DRAG, ms);
    lastTs = ts;

    const floor = floorY();
    const W = window.innerWidth;
    const actives = Array.from(active);
    // Static + Matter V · extrude footprints — F used to only hit these via the
    // knock shove path, so letters fell straight through the ~5% floor seed.
    const extrudes = letterFloorOpen ? [] : listExtrudeImpactSamples();

    // Wake chips that settled under / inside an extrude (seed planted after F,
    // or a prior fall-through before this continuous resolve existed).
    if (extrudes.length) {
      for (const b of Array.from(settled)) {
        const A = bodyAABB(b);
        const h = Math.max(1, A.maxY - A.minY);
        for (let k = 0; k < extrudes.length; k++) {
          const box = extrudes[k];
          const overlapX = Math.min(A.maxX, box.maxX) - Math.max(A.minX, box.minX);
          const overlapY = Math.min(A.maxY, box.maxY) - Math.max(A.minY, box.minY);
          if (overlapX > 2 && overlapY > Math.min(12, h * 0.35)) {
            wake(b, true);
            break;
          }
        }
      }
    }

    for (const b of actives) {
      b.grounded = false;
      const gMul = (b.gScale != null && Number.isFinite(b.gScale) ? b.gScale : 1);
      b.vy += (letterFloorOpen ? GRAVITY * 2 : GRAVITY) * gMul * dt;
      if (b.isPlate) {
        // Extra damping so plates don't keep skittering after contact.
        const dampLP = Math.pow(1 - AIR_DRAG * 1.8, ms);
        const dampAP = Math.pow(1 - ANGULAR_DRAG * 2.4, ms);
        b.vx *= dampLP;
        b.av *= dampAP;
      } else {
        b.vx *= dampL; b.av *= dampA;
      }
      b.cx += b.vx * dt; b.cy += b.vy * dt; b.a += b.av * dt;
      // Soft angular clamp while airborne so letters stay readable
      b.a = clamp(b.a, b.isPlate ? -0.55 : -1.15, b.isPlate ? 0.55 : 1.15);
      b.av = clamp(b.av, b.isPlate ? -3.5 : -8, b.isPlate ? 3.5 : 8);
    }

    // Peer + support collisions before floor snap so simultaneous F-drops stack
    for (let iter = 0; iter < COLLISION_ITERS; iter++) {
      for (let i = 0; i < actives.length; i++) {
        const a = actives[i];
        if (!active.has(a)) continue;
        for (let j = i + 1; j < actives.length; j++) {
          const b = actives[j];
          if (!active.has(b)) continue;
          if (resolveBodies(a, b, false, false)) {
            a.lastContactAt = ts;
            b.lastContactAt = ts;
          }
        }
        for (const t of Array.from(settled)) {
          if (resolveBodies(a, t, false, true)) a.lastContactAt = ts;
        }
        for (let k = 0; k < extrudes.length; k++) {
          if (resolveBodyVsAabb(a, extrudes[k])) a.lastContactAt = ts;
        }
      }
    }

    let moved = false;
    for (const b of actives) {
      if (!active.has(b)) continue;
      resolveFloorAndWalls(b, floor, W);
      if (!active.has(b)) { moved = true; continue; }
      if (maybeAutoSettle(b, ts, floor, extrudes)) { moved = true; continue; }
      applyToDOM(b);
      moved = true;
    }
    if (moved) notifyLetterImpactChanged();

    if (active.size) { raf = requestAnimationFrame(tick); }
    else { raf = null; lastTs = 0; }
  }

  function kick(){ if(!raf) raf = requestAnimationFrame(tick); }

  function isPlateFallEl(el) {
    if (!el || !el.classList) return false;
    return (
      el.classList.contains('preview-image-container') ||
      el.classList.contains('img-cube-host') ||
      el.tagName === 'FIGURE' ||
      (el.tagName === 'IMG' && el.classList.contains('preview-img'))
    );
  }

  /** Keep strip media filling the baked plate box after leaving .id-strip. */
  function bakePlateFallMedia(root, boxW, boxH) {
    if (!root || !root.querySelectorAll) return;
    const nodes = [];
    if (root.matches && root.matches('img, .img-cube-host, .img-cube, .img-cube-face')) {
      nodes.push(root);
    }
    root.querySelectorAll('img, .img-cube-host, .img-cube, .img-cube-face').forEach((n) => {
      nodes.push(n);
    });
    nodes.forEach((node) => {
      if (!node || node.__fall_media_orig) return;
      node.__fall_media_orig = {
        width: node.style.width,
        height: node.style.height,
        maxWidth: node.style.maxWidth,
        maxHeight: node.style.maxHeight,
        objectFit: node.style.objectFit,
        aspectRatio: node.style.aspectRatio,
      };
      node.style.width = '100%';
      node.style.height = '100%';
      node.style.maxWidth = '100%';
      node.style.maxHeight = '100%';
      node.style.aspectRatio = 'auto';
      if (node.tagName === 'IMG') node.style.objectFit = 'cover';
      if (node.classList && node.classList.contains('img-cube-host')) {
        node.style.setProperty('--img-cube-d', Math.min(boxW, boxH) + 'px');
      }
    });
  }

  function restorePlateFallMedia(root) {
    if (!root || !root.querySelectorAll) return;
    const nodes = [];
    if (root.__fall_media_orig) nodes.push(root);
    root.querySelectorAll('img, .img-cube-host, .img-cube, .img-cube-face').forEach((n) => {
      if (n && n.__fall_media_orig) nodes.push(n);
    });
    nodes.forEach((node) => {
      const o = node.__fall_media_orig;
      if (!o) return;
      node.style.width = o.width || '';
      node.style.height = o.height || '';
      node.style.maxWidth = o.maxWidth || '';
      node.style.maxHeight = o.maxHeight || '';
      node.style.objectFit = o.objectFit || '';
      node.style.aspectRatio = o.aspectRatio || '';
      if (node.classList && node.classList.contains('img-cube-host')) {
        node.style.removeProperty('--img-cube-d');
      }
      delete node.__fall_media_orig;
    });
  }

  function restoreFallStyles(el) {
    if (!el) return;
    restorePlateFallMedia(el);
    if (el.__fall_orig) {
      el.style.position = el.__fall_orig.position || '';
      el.style.left     = el.__fall_orig.left || '';
      el.style.top      = el.__fall_orig.top || '';
      el.style.right    = el.__fall_orig.right || '';
      el.style.bottom   = el.__fall_orig.bottom || '';
      el.style.transform = el.__fall_orig.transform || '';
      el.style.transition = el.__fall_orig.transition || '';
      el.style.pointerEvents = el.__fall_orig.pointerEvents || '';
      el.style.transformOrigin = el.__fall_orig.transformOrigin || '';
      el.style.zIndex = el.__fall_orig.zIndex || '';
      el.style.display = el.__fall_orig.display || '';
      el.style.marginRight = el.__fall_orig.marginRight || '';
      el.style.width = el.__fall_orig.width || '';
      el.style.height = el.__fall_orig.height || '';
      el.style.maxWidth = el.__fall_orig.maxWidth || '';
      el.style.maxHeight = el.__fall_orig.maxHeight || '';
      el.style.aspectRatio = el.__fall_orig.aspectRatio || '';
      el.style.overflow = el.__fall_orig.overflow || '';
      el.style.fontSize = el.__fall_orig.fontSize || '';
      el.style.fontFamily = el.__fall_orig.fontFamily || '';
      el.style.fontWeight = el.__fall_orig.fontWeight || '';
      el.style.fontStyle = el.__fall_orig.fontStyle || '';
      el.style.fontVariationSettings = el.__fall_orig.fontVariationSettings || '';
      el.style.lineHeight = el.__fall_orig.lineHeight || '';
      el.style.letterSpacing = el.__fall_orig.letterSpacing || '';
      el.style.color = el.__fall_orig.color || '';
    }
    el.style.visibility = '';
    el.__falling = false;
    el.__settled = false;
    byEl.delete(el);
  }

  /** Put letters back by stamped index — not nextSibling (siblings often fell too). */
  function reparentFallenInOrder(els) {
    const byParent = new Map();
    for (const el of els) {
      const parent = el.__fall_orig && el.__fall_orig.parent;
      if (!parent || !parent.isConnected) continue;
      let list = byParent.get(parent);
      if (!list) {
        list = [];
        byParent.set(parent, list);
      }
      list.push(el);
    }
    for (const [parent, fallen] of byParent) {
      const members = [];
      const seen = new Set();
      for (const n of parent.childNodes) {
        if (n.nodeType === 1) {
          members.push(n);
          seen.add(n);
        }
      }
      for (const el of fallen) {
        if (!seen.has(el)) {
          members.push(el);
          seen.add(el);
        }
      }
      members.sort((a, b) => childOrd(a) - childOrd(b));
      for (const el of members) parent.appendChild(el);
      parent.__silhOrdStamped = false;
    }
  }

  function restoreFallOrig(el) {
    if (!el) return;
    restoreFallStyles(el);
    reparentFallenInOrder([el]);
    delete el.__fall_orig;
  }

  // Reset — instant style snap (no tween). Also used by sand scroll rewind /
  // scroll-up restore when a load fall never fully finished.
  function resetAll() {
    if (raf) cancelAnimationFrame(raf);
    raf = null; lastTs = 0;
    letterFloorOpen = false;
    loadFallAborted = true;
    const els = [];
    const seen = new Set();
    const push = (el) => {
      if (!el || seen.has(el)) return;
      if (!(el.__fall_orig || el.__falling || el.__settled)) return;
      seen.add(el);
      els.push(el);
    };
    for (const set of [active, settled, culled]) {
      for (const b of Array.from(set)) push(b.el);
    }
    active.clear(); settled.clear(); culled.clear();
    // Orphans: mid-fall letters that left the sets, or typewriter-reveal races.
    document
      .querySelectorAll(
        '.silh-title > span, .spawned-letter, .case-peak-link, .id-strip figure, .img-cube-host',
      )
      .forEach(push);
    for (const el of els) restoreFallStyles(el);
    reparentFallenInOrder(els);
    for (const el of els) delete el.__fall_orig;
    notifyLetterImpactChanged();
  }
  window.pretextResetFallenLetters = resetAll;

  function letterBodies() {
    const out = [];
    const seen = new Set();
    for (const b of settled) {
      if (seen.has(b)) continue;
      seen.add(b);
      out.push(b);
    }
    for (const b of active) {
      if (seen.has(b)) continue;
      seen.add(b);
      out.push(b);
    }
    return out;
  }

  function wakeLetter(b) {
    b.el.__settled = false;
    b.el.__falling = true;
    b.el.style.pointerEvents = 'none';
    b.settled = false;
    b.grounded = false;
    b.stableSince = null;
    b.bornAt = performance.now();
    settled.delete(b);
    culled.delete(b);
    active.add(b);
  }

  function cullLetter(b) {
    active.delete(b);
    settled.delete(b);
    culled.add(b);
    b.settled = false;
    b.el.__falling = false;
    b.el.__settled = false;
    b.el.style.visibility = 'hidden';
  }

  /** Drop Set entries whose DOM node is gone (soft-nav mast swap, etc.). */
  function pruneDeadFallenBodies() {
    for (const set of [active, settled, culled]) {
      for (const b of [...set]) {
        if (!b || !b.el || !b.el.isConnected) set.delete(b);
      }
    }
  }
  window.pretextPruneDeadFallenBodies = pruneDeadFallenBodies;

  /**
   * Same Extrude Lab impulse as `,` / `.` on 5 · V and R · V.
   * `impulse` is the base px/s (and rad/s) before the per-letter spin stagger.
   * Plates get a bit more lateral lift so chroma damping doesn't eat the flick.
   */
  function knockFallenLetters(sign, impulse) {
    letterFloorOpen = false;
    const s = sign < 0 ? -1 : 1;
    pruneDeadFallenBodies();
    const bodies = letterBodies().filter((b) => b && b.el && b.el.isConnected);
    bodies.forEach((b, i) => {
      try {
        wakeLetter(b);
        const spinFactor = 1 + (Math.abs(i) % 3) * 0.2;
        const plateBoost = b.isPlate ? 1.4 : 1;
        const plateSpin = b.isPlate ? 0.55 : 1;
        b.vx = s * impulse.vx * plateBoost + (Math.random() * 2 - 1) * (b.isPlate ? 40 : 12);
        b.vy = impulse.vy * plateBoost + (Math.random() * 2 - 1) * (b.isPlate ? 28 : 8);
        b.av = s * impulse.av * spinFactor * plateSpin;
        b.cy -= b.isPlate ? 10 : 4;
      } catch (_) {
        /* skip stale body — never abort the rest */
      }
    });
    if (bodies.length) kick();
    return bodies.length;
  }

  /** Standalone `,` / `.` flick when sand paint isn't mounted (e-scale, etc.). */
  const KEY_FLICK_IMPULSE = { vx: 560, vy: -220, av: 2.8 };

  /** `/` on — same viewport hole as extruded 5 / R shapes. */
  function dropFallenLettersThroughFloor() {
    letterFloorOpen = true;
    const bodies = letterBodies();
    bodies.forEach((b) => {
      wakeLetter(b);
      b.vy = Math.max(b.vy, 160 + Math.random() * 120);
      b.vx *= 0.45;
      b.av += (Math.random() * 2 - 1) * 2.4;
    });
    if (bodies.length) kick();
    return bodies.length;
  }

  /** `/` off — restore the floor; letters already past it stay gone until X. */
  function closeFallenLettersFloor() {
    letterFloorOpen = false;
    const floor = floorY();
    for (const b of letterBodies()) {
      if (bodyAABB(b).minY >= floor) cullLetter(b);
    }
  }

  function collectFallenLetterImpactAabbs() {
    const out = [];
    for (const set of [active, settled]) {
      for (const b of set) out.push(bodyAABB(b));
    }
    return out;
  }

  window.pretextFallenLetterImpactAabbs = collectFallenLetterImpactAabbs;
  window.pretextKnockFallenLetters = knockFallenLetters;
  window.pretextDropFallenLettersThroughFloor = dropFallenLettersThroughFloor;
  window.pretextCloseFallenLettersFloor = closeFallenLettersFloor;
  window.pretextShoveFallenLettersFromExtrudes = shoveFallenLettersFromExtrudes;

  function ensureSilhSplit(title) {
    if (!title || title.__silhSplitDone) return;
    if (typeof window.pretextSplitSilhTitleEl === 'function') {
      window.pretextSplitSilhTitleEl(title);
      return;
    }
    const text = title.textContent || '';
    title.textContent = '';
    text.split('').forEach((char) => {
      const span = document.createElement('span');
      span.textContent = char;
      span.style.display = 'inline-block';
      title.appendChild(span);
    });
    title.__silhSplitDone = true;
  }

  /** True when rect intersects the viewport (small margin OK). */
  function rectInViewport(r, margin = 8) {
    return (
      r.bottom > -margin &&
      r.top < window.innerHeight + margin &&
      r.right > -margin &&
      r.left < window.innerWidth + margin
    );
  }

  /**
   * Drop a list of elements onto the floor (same stack physics as silh F-fall).
   * Snapshots every rect first so earlier removals do not reflow siblings.
   * By default only viewport elements fall; pass `{ forceAll: true }` for strips.
   * `{ max: N }` caps how many fall (leftmost first once sorted).
   */
  function fallElements(els, opts) {
    const list = Array.isArray(els) ? els.filter(Boolean) : [];
    if (!list.length) return 0;
    const forceAll = !!(opts && opts.forceAll);
    const margin = opts && Number.isFinite(opts.margin) ? opts.margin : 8;
    const max = opts && Number.isFinite(opts.max) ? Math.max(0, Math.floor(opts.max)) : 0;
    let shots = list
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((shot) => forceAll || rectInViewport(shot.r, margin));
    // Left → right so the visible lead cluster falls together.
    shots.sort((a, b) => (a.r.left - b.r.left) || (a.r.top - b.r.top));
    if (max > 0) shots = shots.slice(0, max);
    shots.forEach((shot) => startFall(shot.el, false, null, shot.r));
    return shots.length;
  }

  /** Drop silh-title letters currently in the viewport onto the floor. */
  function fallAllSilhLetters() {
    document.querySelectorAll('.silh-title').forEach(ensureSilhSplit);
    const spans = [];
    document.querySelectorAll('.silh-title').forEach((title) => {
      title.querySelectorAll(':scope > span').forEach((span) => {
        if (span.classList.contains('silh-ch-space')) return;
        if (!(span.textContent || '').trim()) return;
        spans.push(span);
      });
    });
    fallElements(spans);
  }

  /**
   * Drop a small lead set of identity strip plates — e-scale expand gag.
   * Only viewport plates, capped so the rest of the strip stays put.
   */
  function fallCasePlates(caseEl, opts) {
    if (!caseEl || !caseEl.querySelector) return 0;
    const figs = Array.from(
      caseEl.querySelectorAll('.id-strip figure.preview-image-container, .id-strip figure'),
    );
    const max =
      opts && Number.isFinite(opts.max)
        ? opts.max
        : (Math.random() < 0.5 ? 2 : 3);
    return fallElements(figs, { max, margin: 24 });
  }

  window.__pretextFallElements = fallElements;
  window.__pretextFallCasePlates = fallCasePlates;
  window.__pretextStartFall = startFall;

  /** Chance the load plays the full F fall on every on-screen title letter. */
  const LOAD_FALL_ALL_CHANCE = 0.05;
  /** Extra load rolls: fall after growing titles as if Shift+T were pressed N times (±2px each). */
  const LOAD_FALL_SIZE_15_CHANCE = 0.05;
  const LOAD_FALL_SIZE_30_CHANCE = 0.01;
  /**
   * Standalone size roll (no fall): titles already look like Shift+T was hit 5–10×.
   * Applied as one end-state bump — no simulated keydown spam.
   */
  const LOAD_SHIFT_T_SIZE_CHANCE = 0.05;
  const LOAD_SHIFT_T_PRESSES_MIN = 5;
  const LOAD_SHIFT_T_PRESSES_MAX = 10;
  const SILH_SHIFT_T_PX = 2;

  /**
   * `.nav-header` is position:fixed; `.bottom-stack` (Recent Activity) clears it
   * with margin-top:15vh. When load/Shift+T grows silh titles, bump that margin
   * to at least the title-block height so the activity row stays below the type.
   */
  function syncBottomStackToSilhTitles() {
    const block = document.querySelector('.silh-title-block');
    const stack = document.querySelector('.bottom-stack');
    if (!block || !stack) return;
    const titleH = block.getBoundingClientRect().height;
    const floor = window.innerHeight * 0.15;
    const next = Math.max(floor, Math.ceil(titleH + 12));
    stack.style.marginTop = next + 'px';
  }
  window.__pretextSyncBottomStackToSilhTitles = syncBottomStackToSilhTitles;

  /** Shift+T / Shift+Y — resize fallen letter chips (physics bodies). */
  function adjustFallenLetterSize(delta) {
    const all = [...active, ...settled];
    if (!all.length) return;
    let changed = false;
    for (const b of all) {
      const el = b.el;
      if (!el || el.classList?.contains('pretext-extrude-letter-mix-stamp')) continue;
      const px = parseFloat(el.style.fontSize) || parseFloat(getComputedStyle(el).fontSize) || 16;
      const next = Math.max(6, px + delta);
      if (!(next > 0) || Math.abs(next - px) < 1e-6) continue;
      const factor = next / px;
      el.style.fontSize = next + 'px';
      b.w *= factor;
      b.h *= factor;
      b.ox *= factor;
      b.oy *= factor;
      if (b.settled) {
        b.settled = false;
        el.__settled = false;
        settled.delete(b);
        active.add(b);
        b.grounded = false;
        b.stableSince = null;
        b.cy -= 0.5;
      }
      applyToDOM(b);
      changed = true;
    }
    if (changed) kick();
  }
  window.__pretextAdjustFallenLetterSize = adjustFallenLetterSize;


  function boostSilhTitleByShiftTPresses(presses, opts) {
    const delta = presses * SILH_SHIFT_T_PX;
    const tighten = opts && opts.tightenTrack === true;
    document.querySelectorAll('.silh-title').forEach((el) => {
      const px = parseFloat(getComputedStyle(el).fontSize) || 16;
      el.style.fontSize = Math.max(6, px + delta) + 'px';
      // Fall-sized load rolls: tighter track (~−4%). Plain Shift+T end-state skips this.
      if (tighten) el.style.letterSpacing = '-0.04em';
    });
    // Measure after the grow (and before letters leave flow when a fall follows).
    syncBottomStackToSilhTitles();
  }

  let loadFallDone = false;
  /** Set by resetAll / scroll-up so a mid-boot load fall stops dropping more letters. */
  let loadFallAborted = false;

  /** Resolves after silh-title typewriter finishes (or safety timeout). Load F-fall waits on this. */
  let silhTitlesReadySettled = false;
  let resolveSilhTitlesReady = () => {};
  const silhTitlesReady = new Promise((resolve) => {
    resolveSilhTitlesReady = () => {
      if (silhTitlesReadySettled) return;
      silhTitlesReadySettled = true;
      resolve();
    };
  });
  window.__pretextSilhTitlesReady = silhTitlesReady;
  window.__pretextMarkSilhTitlesReady = resolveSilhTitlesReady;
  // If the typewriter script never marks ready, do not block the load fall forever.
  setTimeout(resolveSilhTitlesReady, 5000);

  function bootLoadFalls() {
    if (loadFallDone) return;
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    const pageReady = document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
    // Wait for typewriter so hidden letters are back in flow before the F fall rolls.
    Promise.all([fontsReady, pageReady, silhTitlesReady]).then(() => {
      if (loadFallDone || loadFallAborted) return;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (loadFallDone || loadFallAborted) return;
          loadFallDone = true;
          // Rarest sized fall first so 1% (30×) and 5% (15×) do not stack.
          const sizeRoll = Math.random();
          let sizePresses = 0;
          if (sizeRoll < LOAD_FALL_SIZE_30_CHANCE) sizePresses = 30;
          else if (sizeRoll < LOAD_FALL_SIZE_30_CHANCE + LOAD_FALL_SIZE_15_CHANCE) sizePresses = 15;
          const plainFall = Math.random() < LOAD_FALL_ALL_CHANCE;
          // Separate 5% — titles already at Shift+T ×5–10 (end state only, no fall).
          let quietShiftT = 0;
          if (!sizePresses && Math.random() < LOAD_SHIFT_T_SIZE_CHANCE) {
            quietShiftT =
              LOAD_SHIFT_T_PRESSES_MIN +
              Math.floor(
                Math.random() * (LOAD_SHIFT_T_PRESSES_MAX - LOAD_SHIFT_T_PRESSES_MIN + 1),
              );
          }
          if (!sizePresses && !plainFall && !quietShiftT) return;
          if (sizePresses === 30) window.__pretextNoteLoadEffect?.('silh-fall-size-30');
          else if (sizePresses === 15) window.__pretextNoteLoadEffect?.('silh-fall-size-15');
          if (plainFall) window.__pretextNoteLoadEffect?.('silh-fall-plain');
          if (sizePresses || plainFall) window.__pretextNoteLoadEffect?.('silh-fall-any');
          if (quietShiftT) {
            window.__pretextNoteLoadEffect?.('silh-shift-t-quiet');
            window.__pretextNoteLoadEffect?.(`silh-shift-t-${quietShiftT}`);
            boostSilhTitleByShiftTPresses(quietShiftT, { tightenTrack: false });
          }
          if (sizePresses) boostSilhTitleByShiftTPresses(sizePresses, { tightenTrack: true });
          if (!sizePresses && !plainFall) return;
          const drop = () => {
            if (loadFallAborted) return;
            fallAllSilhLetters();
          };
          for (let pass = 0; pass < 8; pass++) drop();
          let frames = 0;
          const again = () => {
            if (loadFallAborted) return;
            drop();
            frames += 1;
            if (frames < 3) requestAnimationFrame(again);
          };
          requestAnimationFrame(again);
        });
      });
    });
  }

  /** Scroll back up → snap every fallen / mid-fall letter home so the phrase is whole again. */
  let fallScrollLastY = window.scrollY || 0;
  function restoreFallenLettersOnScrollUp() {
    const y = window.scrollY || 0;
    const scrollingUp = y < fallScrollLastY - 2;
    fallScrollLastY = y;
    if (!scrollingUp) return;
    // Stop a load fall that never finished dropping every letter.
    if (!loadFallDone) loadFallAborted = true;
    const hasBodies = active.size > 0 || settled.size > 0 || culled.size > 0;
    let orphan = false;
    if (!hasBodies) {
      document.querySelectorAll('.silh-title > span, .spawned-letter').forEach((el) => {
        if (el.__fall_orig || el.__falling || el.__settled) orphan = true;
      });
    }
    if (!hasBodies && !orphan) return;
    resetAll();
  }
  window.addEventListener('scroll', restoreFallenLettersOnScrollUp, { passive: true });

  function isEditableTarget(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  // Bindings
  function bind() {
    document.querySelectorAll('.case-peak-link').forEach(el => {
      if (el.__knockBound) return;
      el.__knockBound = true;
      const knock = (e)=>{ e.preventDefault(); startFall(el, true, e.clientX); };
      el.addEventListener('click', knock);
      el.addEventListener('dblclick', knock);
    });
  }
  bind();
  bootLoadFalls();
  const mo = new MutationObserver(bind);
  mo.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('keydown', (e)=>{
    if (isEditableTarget(e.target)) return;
    const k = (e.key || '').toLowerCase();
    // Paint mode owns X as starburst; leave F for silh letter-fall always.
    const paintHost = document.querySelector('.pretext-sand-screen-brush-host');
    const paintOn =
      !!paintHost && !paintHost.classList.contains('pretext-sand-screen-brush-host--disabled');
    if (k === 'f') {
      e.preventDefault();
      if (!silhTitlesReadySettled) {
        silhTitlesReady.then(() => fallAllSilhLetters());
        return;
      }
      fallAllSilhLetters();
      return;
    }
    // `,` / `.` (and Shift `<>`) — flick fallen letters + plates sideways.
    // Sand paint owns these while active; otherwise knock whatever is on the floor.
    if (k === ',' || k === '<' || k === '.' || k === '>') {
      if (paintOn) return;
      if (e.repeat) return;
      if (!letterBodies().length) return;
      e.preventDefault();
      const sign = k === ',' || k === '<' ? -1 : 1;
      knockFallenLetters(sign, KEY_FLICK_IMPULSE);
      return;
    }
    if (k === 'x') {
      if (paintOn) return;
      resetAll();
    }
  });
})();

/* ---- silh-tab-focus.js ---- */

  (function () {
    function wireSilhLetterTabFocus(root) {
      (root || document).querySelectorAll('.silh-title').forEach(function (el) {
        var spans = el.querySelectorAll(':scope > span');
        if (!spans.length) {
          if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
          return;
        }
        el.setAttribute('tabindex', '-1');
        if (!el.hasAttribute('role')) el.setAttribute('role', 'group');
        spans.forEach(function (span) {
          if (!(span.textContent || '').trim()) return;
          span.setAttribute('tabindex', '0');
          if (span.style.display === 'inline') span.style.display = 'inline-block';
        });
      });
    }
    window.pretextWireSilhLetterTabFocus = wireSilhLetterTabFocus;

    // Enhance click targets & kill selection programmatically as a fallback
    const __pretextReadyBoot_2 = function () {
      wireSilhLetterTabFocus();
      var els = document.querySelectorAll('.silh-title');
      els.forEach(function (el) {
        if (!el.hasAttribute('role')) el.setAttribute('role', el.querySelector(':scope > span') ? 'group' : 'button');

        // Prevent any selection that slips past CSS (Safari/iOS edge cases)
        el.addEventListener('selectstart', function (e) { e.preventDefault(); });

        el.querySelectorAll(':scope > span[tabindex="0"]').forEach(function (span) {
          span.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              el.click();
            }
          });
        });

        // Space/Enter on unsplit titles
        if (!el.querySelector(':scope > span[tabindex="0"]')) {
          el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              el.click();
            }
          });
        }
      });
      requestAnimationFrame(function () { wireSilhLetterTabFocus(); });
    };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextReadyBoot_2, { once: true });
} else {
  __pretextReadyBoot_2();
}
  })();

/* ---- silh-jitter.js ---- */

  const __pretextReadyBoot_3 = function () {
    const titles = document.querySelectorAll(".silh-title");
    const allSpans = [];

    const SKEW_CHANCE_CLICK = 0; // was 0.05 — shear off for now
    const SKEW_LOAD_LETTER_COUNT = 0; // was 2 — shear off for now
    const SKEW_AMP_X = 45;    // ±deg skewX
    const SKEW_AMP_Y = 45;    // ±deg skewY

    function randIntAmp(amp) {
      if (amp <= 0) return 0;
      return Math.floor(Math.random() * (amp * 2 + 1)) - amp; // -amp..+amp
    }

    function randSkewDeg(ampDeg) {
      if (ampDeg <= 0) return 0;
      // continuous degrees in [-amp, +amp]
      return Math.random() * ampDeg * 2 - ampDeg;
    }

    // Compose: load translate (if any) + angular skew + settle rotate
    // Pattern: translate(tx,ty) skew(sxdeg, sydeg) rotate(rdeg)
    function composeSilhTransform(span) {
      const parts = [];
      const tx = Number(span.dataset.silhTx || 0);
      const ty = Number(span.dataset.silhTy || 0);
      if (tx || ty) parts.push(`translate(${tx}px, ${ty}px)`);

      const sx = Number(span.dataset.silhSkewX || 0);
      const sy = Number(span.dataset.silhSkewY || 0);
      if (sx || sy) parts.push(`skew(${sx}deg, ${sy}deg)`);

      const rot = span.dataset.silhRot;
      if (rot != null && rot !== "") parts.push(`rotate(${rot}deg)`);

      span.style.display = "inline-block";
      span.style.transform = parts.join(" ");
    }

    // Load-time position nudge only (not angular skew)
    function jitterSpan(span, ampX, ampY) {
      const ax = ampX == null ? 4 : ampX;
      const ay = ampY == null ? 4 : ampY;
      span.dataset.silhTx = String(randIntAmp(ax));
      span.dataset.silhTy = String(randIntAmp(ay));
      composeSilhTransform(span);
    }

    // Photoshop-style angular shear on one letter span
    function skewSpan(span) {
      span.dataset.silhSkewX = String(randSkewDeg(SKEW_AMP_X));
      span.dataset.silhSkewY = String(randSkewDeg(SKEW_AMP_Y));
      composeSilhTransform(span);
    }

    // Click path: shear every non-space letter in a title
    function skewTitleLetters(el) {
      el.querySelectorAll("span").forEach((span) => {
        if (span.classList.contains("silh-ch-space")) return;
        skewSpan(span);
      });
    }

    function rotateSpan(span) {
      const angle = Math.random() * 6 - 3; // [-3, 3)
      span.dataset.silhRot = String(angle);
      composeSilhTransform(span);
    }

    titles.forEach((el) => {
      if (!el.__silhSplitDone && typeof window.pretextSplitSilhTitleEl === 'function') {
        window.pretextSplitSilhTitleEl(el);
      } else if (!el.__silhSplitDone) {
        const text = el.textContent;
        el.textContent = "";
        text.split("").forEach((char) => {
          const span = document.createElement("span");
          span.textContent = char;
          span.style.display = "inline-block";
          el.appendChild(span);
        });
        el.__silhSplitDone = true;
      }

      el.querySelectorAll("span").forEach((span) => {
        if (!span.classList.contains('silh-ch-space') && span.textContent.trim().length > 0) {
          allSpans.push(span);
        }
      });

      // Click: always re-jitter letter positions; 5% also applies ±45° angular skew
      el.addEventListener("click", () => {
        el.querySelectorAll("span").forEach((span) => {
          if (!span.classList.contains("silh-ch-space")) jitterSpan(span);
        });
        if (Math.random() < SKEW_CHANCE_CLICK) {
          skewTitleLetters(el);
        }
      });
    });

    // Load: shear exactly 2 random non-space letters sitewide (not whole titles)
    if (allSpans.length) {
      const skewCount = Math.min(SKEW_LOAD_LETTER_COUNT, allSpans.length);
      const skewPicked = new Set();
      while (skewPicked.size < skewCount) {
        skewPicked.add(Math.floor(Math.random() * allSpans.length));
      }
      [...skewPicked].forEach((idx) => skewSpan(allSpans[idx]));
    }

    // Pre-jitter letterz (load-time translate nudge; independent of angular skew)
    if (allSpans.length) {
      const count = Math.min(allSpans.length, Math.floor(Math.random() * 4) + 5); // 5–8
      const picked = new Set();
      while (picked.size < count) {
        picked.add(Math.floor(Math.random() * allSpans.length));
      }
      [...picked].forEach((idx) => jitterSpan(allSpans[idx]));
    }

    // Settle look: tilt 3–5 random letter glyphs (persists after scramble/typewriter)
    const letterSpans = allSpans.filter((s) => /^[A-Za-z]$/.test(s.textContent || ""));
    const rotPool = letterSpans.length >= 3 ? letterSpans : allSpans;
    if (rotPool.length) {
      const rotCount = Math.min(rotPool.length, Math.floor(Math.random() * 3) + 3); // 3–5
      const rotPicked = new Set();
      while (rotPicked.size < rotCount) {
        rotPicked.add(Math.floor(Math.random() * rotPool.length));
      }
      [...rotPicked].forEach((idx) => rotateSpan(rotPool[idx]));
    }
  };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextReadyBoot_3, { once: true });
} else {
  __pretextReadyBoot_3();
}

/* ---- silh-stamp-shuffle.js ---- */

(function () {
  /** Multi-letter silh scale stamp — `;` / Semicolon (was Shift+T). */
  const KEY_STAMP = ';';
  /** Alt+T resets stamped silh titles; plain T / Shift+T stay with brush hatch. */
  const KEY_STAMP_RESET = 't';
  const KEY_SHUFFLE = 's';
  /** Shift+Z — plain Z is blank-canvas studio in sand-portfolio. */
  const KEY_UNSHUFFLE = 'z';

  const MAX_MARGIN_PX = 12;
  const MAX_SHIFT_X_PX = 6;
  const MAX_SHIFT_Y_PX = 2;

  const SCALE_MIN = 1.1;
  const SCALE_MAX = 4.0;
  const SCALE_STEP = 0.1;

  const AXES = { wght: [88, 175], MONO: [0, 100], SANS: [0, 100] };
  const LOCK_WEIGHT = true;

  const SHUFFLE_MIN = 4;
  const SHUFFLE_MAX = 20;
  const SHUFFLE_STEP = 2;

  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  function randScale() {
    const steps = Math.round((SCALE_MAX - SCALE_MIN) / SCALE_STEP);
    const k = randInt(0, steps);
    return Math.round((SCALE_MIN + k * SCALE_STEP) * 10) / 10;
  }

  function randStepPx(min, max, step) {
    const steps = Math.round((max - min) / step);
    return min + randInt(0, steps) * step;
  }

  function isEditableTarget(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function ensureSplit(el) {
    if (el.__silhSplitDone) return;
    if (typeof window.pretextSplitSilhTitleEl === 'function') {
      window.pretextSplitSilhTitleEl(el);
    } else {
      const text = el.textContent || '';
      el.textContent = '';
      text.split('').forEach(char => {
        const s = document.createElement('span');
        s.textContent = char;
        s.style.display = 'inline-block';
        el.appendChild(s);
      });
      el.__silhSplitDone = true;
    }
    el.querySelectorAll('span').forEach(cachePassive);
  }

  function cachePassive(span) {
    if (span.__passiveCached) return;
    const cs = getComputedStyle(span);
    span.dataset.passiveVfs = cs.fontVariationSettings;
    span.dataset.passiveFw = cs.fontWeight;
    span.dataset.passiveMr = span.style.marginRight || '';
    span.dataset.passiveTr = span.style.transform || '';
    span.dataset.passiveDs = span.style.display || '';
    span.dataset.passiveTo = span.style.transformOrigin || '';
    span.dataset.passiveLh = span.style.lineHeight || '';
    span.dataset.shuffleBaseTr = span.style.transform || '';
    span.__passiveCached = true;
  }

  function restorePassive(span) {
    if (!span) return;
    span.style.fontVariationSettings = span.dataset.passiveVfs || '';
    span.style.fontWeight = span.dataset.passiveFw || '';
    span.style.marginRight = span.dataset.passiveMr || '';
    span.style.transform = span.dataset.passiveTr || '';
    span.style.display = span.dataset.passiveDs || 'inline';
    span.style.transformOrigin = span.dataset.passiveTo || '';
    span.style.lineHeight = span.dataset.passiveLh || '';
    span.classList.remove('t-stamped');
    span.removeAttribute('data-t-stamped');
    span.removeAttribute('data-s-shuffled');
    span.dataset.shuffleBaseTr = span.style.transform || '';
  }

  function getFixedWeight() {
    return typeof window.FIXED_WEIGHT === 'number' ? window.FIXED_WEIGHT : 122;
  }

  function buildRandomVFS(span) {
    const parts = [];
    for (const tag in AXES) {
      let v;
      if (tag === 'wght') v = LOCK_WEIGHT ? getFixedWeight() : randInt(AXES.wght[0], AXES.wght[1]);
      else v = randInt(AXES[tag][0], AXES[tag][1]);
      parts.push(`'${tag}' ${v}`);
      if (tag === 'wght') span.style.fontWeight = v;
    }
    span.style.fontVariationSettings = parts.join(', ');
  }

  function pickAllSpans() {
    const root =
      (typeof window.__pretextSilhRevealRoot !== 'undefined' &&
        window.__pretextSilhRevealRoot &&
        window.__pretextSilhRevealRoot.querySelectorAll)
        ? window.__pretextSilhRevealRoot
        : document;
    const titles = Array.from(root.querySelectorAll('.silh-title'));
    titles.forEach(ensureSplit);
    const spans = [];
    titles.forEach(t =>
      t.querySelectorAll('span').forEach(s => {
        cachePassive(s);
        if (s.textContent && s.textContent.trim().length) spans.push(s);
      })
    );
    return spans;
  }

  function isSpecialTitleSpan(span) {
    return !!span.closest('.silh-title.dummyproof, .silh-title.d0t');
  }

  function stamp(span, scaleOverride) {
    if (!span || span.dataset.tStamped === '1') return;
    span.dataset.tStamped = '1';
    span.classList.add('t-stamped');

    const dx = randInt(-MAX_SHIFT_X_PX, MAX_SHIFT_X_PX);
    const dy = randInt(-MAX_SHIFT_Y_PX, MAX_SHIFT_Y_PX);
    const sc = scaleOverride != null ? scaleOverride : randScale();

    span.style.display = 'inline-block';
    span.style.transformOrigin = '50% 60%';
    span.style.transform = `translate(${dx}px, ${dy}px) scale(${sc})`;
    span.dataset.shuffleBaseTr = span.style.transform || '';

    if (isSpecialTitleSpan(span)) return;

    span.style.marginRight = randInt(0, MAX_MARGIN_PX) + 'px';
    buildRandomVFS(span);
  }

  function stampN(n) {
    const spans = pickAllSpans().filter(s => s.dataset.tStamped !== '1');
    for (let i = 0; i < Math.min(n, spans.length); i++) {
      const idx = Math.floor(Math.random() * spans.length);
      stamp(spans.splice(idx, 1)[0]);
    }
  }

  /** Disabled: was 5% page load roll for one silh letter at ~3× scale. */
  const SILH_LOAD_GIANT_LETTER_CHANCE = 0;
  const SILH_LOAD_GIANT_LETTER_SCALE = 3;

  function maybeStampGiantLetterOnLoad() {
    if (Math.random() >= SILH_LOAD_GIANT_LETTER_CHANCE) return;
    const spans = pickAllSpans().filter(s => s.dataset.tStamped !== '1');
    if (!spans.length) return;
    stamp(spans[Math.floor(Math.random() * spans.length)], SILH_LOAD_GIANT_LETTER_SCALE);
  }

  function resetAllStamps() {
    document.querySelectorAll('.silh-title span[data-t-stamped="1"]').forEach(restorePassive);
  }

  function shuffleAllLetters() {
    const spans = pickAllSpans();
    spans.forEach(span => {
      span.style.display = 'inline-block';
      const base = span.dataset.shuffleBaseTr || span.style.transform || '';

      const magX = randStepPx(SHUFFLE_MIN, SHUFFLE_MAX, SHUFFLE_STEP);
      const magY = randStepPx(SHUFFLE_MIN, SHUFFLE_MAX, SHUFFLE_STEP);
      const sx = (Math.random() < 0.5 ? -1 : 1) * magX;
      const sy = (Math.random() < 0.5 ? -1 : 1) * magY;

      span.style.transformOrigin = span.style.transformOrigin || '50% 60%';
      span.style.transform = `${base} translate(${sx}px, ${sy}px)`.trim();
      span.dataset.sShuffled = '1';
    });
  }

  /** Undo `s` letter jitter — restores each span to its pre-shuffle transform. */
  function unshuffleAllLetters() {
    document.querySelectorAll('.silh-title span[data-s-shuffled="1"]').forEach((span) => {
      span.style.transform = span.dataset.shuffleBaseTr || span.dataset.passiveTr || '';
      span.removeAttribute('data-s-shuffled');
    });
  }

  /** Cancel in-flight typewriter/scramble timers; restore any display:none letters. */
  let __silhIntroGen = 0;
  const __silhIntroTimers = [];
  function clearSilhIntroTimers() {
    while (__silhIntroTimers.length) {
      const id = __silhIntroTimers.pop();
      try {
        clearTimeout(id);
      } catch (_) {}
    }
  }
  function restoreSilhLetterVisibility(root) {
    const scope =
      root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.silh-title > span, .spawned-letter').forEach((s) => {
      if (s.dataset.scrambleOrig) {
        s.textContent = s.dataset.scrambleOrig;
        delete s.dataset.scrambleOrig;
      }
      const show = s.dataset.revealDisplay || s.dataset.shellRevealDisplay || '';
      if (s.style.display === 'none') {
        s.style.display = show || 'inline-block';
      }
      delete s.dataset.revealDisplay;
      delete s.dataset.shellRevealDisplay;
    });
  }
  window.__pretextRestoreSilhLetters = restoreSilhLetterVisibility;
  window.__pretextCancelSilhIntro = function (root) {
    __silhIntroGen += 1;
    clearSilhIntroTimers();
    restoreSilhLetterVisibility(root);
  };

  function typewriterReveal(totalMs) {
    const markReady = () => window.__pretextMarkSilhTitlesReady?.();
    const gen = ++__silhIntroGen;
    clearSilhIntroTimers();
    // Restore any prior hide before starting a new pass (remount / soft-nav race).
    restoreSilhLetterVisibility(window.__pretextSilhRevealRoot || document);
    const spans = pickAllSpans();
    const hideCount = Math.round(spans.length * 0.35);
    if (hideCount <= 0) {
      markReady();
      return;
    }

    const pool = spans.slice();
    const hidden = [];
    for (let i = 0; i < hideCount && pool.length; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      hidden.push(pool.splice(idx, 1)[0]);
    }

    hidden.forEach(s => {
      s.dataset.revealDisplay = s.style.display || 'inline';
      s.style.display = 'none';
    });
    const step = totalMs / hidden.length;
    hidden.forEach((s, i) => {
      const tid = setTimeout(() => {
        if (gen !== __silhIntroGen) return;
        s.style.display = s.dataset.revealDisplay || 'inline';
        delete s.dataset.revealDisplay;
        if (i === hidden.length - 1) markReady();
      }, Math.round(step * (i + 1)));
      __silhIntroTimers.push(tid);
    });
    // Safety: never leave letters hidden if timers were orphaned mid-route.
    const safety = setTimeout(() => {
      if (gen !== __silhIntroGen) return;
      restoreSilhLetterVisibility(window.__pretextSilhRevealRoot || document);
      markReady();
    }, Math.round(totalMs + 400));
    __silhIntroTimers.push(safety);
  }

  const SCRAMBLE_FRACTION = 0.25;
  const SCRAMBLE_POOL_SIZE = 4;
  const SCRAMBLE_WORDS = [
    'Adam Ho, I.S.P.',
    'Independent',
    'Studio',
    'Practice',
    'AH, I.S.P.',
    'Silhouette',
    'Study',
    'Transient',
    'Graphic',
    'Lineage',
    'Signature',
    'Art',
  ];

  const SCRAMBLE_SYMBOLS = ['*', '^', '%', '#', '!'];

  /** Sample ≤4 distinct glyphs from lexicon letters + symbols for one scrambled letter. */
  function scrambleGlyphPool() {
    const lexicon = SCRAMBLE_WORDS.join('').replace(/\s+/g, '') + SCRAMBLE_SYMBOLS.join('');
    const pool = [];
    const seen = new Set();
    let guard = 0;
    while (pool.length < SCRAMBLE_POOL_SIZE && guard < 48) {
      guard++;
      const ch = lexicon[Math.floor(Math.random() * lexicon.length)];
      if (!ch || seen.has(ch)) continue;
      seen.add(ch);
      pool.push(ch);
    }
    return pool.length ? pool : ['A', 'H', 'I', 'S'];
  }

  /** Cycle a small glyph pool on ~25% of silh-title letters, then settle to the real char. */
  function scrambleReveal(totalMs) {
    const spans = pickAllSpans().filter((s) => {
      const t = s.textContent || '';
      return t.length === 1 && !/\s/.test(t);
    });
    const count = Math.round(spans.length * SCRAMBLE_FRACTION);
    if (count <= 0) return;

    const pool = spans.slice();
    const picked = [];
    for (let i = 0; i < count && pool.length; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }

    const tickMs = 80;
    picked.forEach((span, i) => {
      const original = span.textContent || '';
      const glyphs = scrambleGlyphPool();
      span.dataset.scrambleOrig = original;
      // Stagger settle times across the typewriter window.
      const settleAt = Math.round(
        (totalMs * 0.35) + (totalMs * 0.65) * ((i + 1) / picked.length),
      );
      const started = performance.now();
      let timer = 0;

      function tick(now) {
        if (now - started >= settleAt) {
          span.textContent = original;
          delete span.dataset.scrambleOrig;
          return;
        }
        if (now - timer >= tickMs) {
          timer = now;
          span.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (isEditableTarget(e.target)) return;
    const k = (e.key || '').toLowerCase();

    if (k === KEY_SHUFFLE) {
      e.preventDefault();
      shuffleAllLetters();
      return;
    }

    if (k === KEY_UNSHUFFLE) {
      if (!e.shiftKey) return;
      e.preventDefault();
      unshuffleAllLetters();
      return;
    }

    if (k === KEY_STAMP_RESET && e.altKey) {
      e.preventDefault();
      resetAllStamps();
      return;
    }

    if (k === KEY_STAMP || e.code === 'Semicolon') {
      e.preventDefault();
      stampN(5);
      return;
    }
  });

  /** Soft-nav / remount: typewriter rewind + glyph scramble on current titles.
   * Optional root scopes to mast host so FPL / orphan body titles are not doubled. */
  window.__pretextReplaySilhIntro = function (totalMs, root) {
    const ms = typeof totalMs === 'number' && totalMs > 0 ? totalMs : 1200;
    const prev = window.__pretextSilhRevealRoot;
    window.__pretextSilhRevealRoot =
      root && root.querySelectorAll ? root : document;
    try {
      // Cancel any in-flight hide/reveal from a prior remount before starting.
      window.__pretextCancelSilhIntro?.(window.__pretextSilhRevealRoot);
      pickAllSpans(); // ensureSplit in scope
      typewriterReveal(ms);
      scrambleReveal(ms);
    } finally {
      window.__pretextSilhRevealRoot = prev;
    }
  };

  function __pretextReadyBoot_4() {
    document.querySelectorAll('.silh-title').forEach(ensureSplit);
    typewriterReveal(2000);
    // scrambleReveal(2000); — off for first paint; soft-nav replays both
    maybeStampGiantLetterOnLoad();
  }
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextReadyBoot_4, { once: true });
} else {
  __pretextReadyBoot_4();
}
})();

/* ---- silh-misc-88.js ---- */

(function () {
  /* ===================== CONFIG ===================== */
  const intervalMs = 10000;
  const stepPx = 4;
  const maxStep = 200;
  const skipChance = 0;
  const ltrBias = 0.75;
  const startTopPx = 100; // top band for first row
  const EASE_OUT_QUAD = 'cubic-bezier(0.25,0.46,0.45,0.94)';

  // ----- Hover preview -----
  function randomPosition(el) {
    const vw = window.innerWidth;
    const vh = window.innerHeight / 2; // only use top half
    const w = el.offsetWidth || 200, h = el.offsetHeight || 200;
    const ex = vw * 0.15;
    const quads = ['TL','TR','BL','BR'];
    const quad = quads[Math.floor(Math.random()*quads.length)];

    let minX=0, maxX=vw-w, minY=0, maxY=vh-h;
    if (quad==='TL'){minX=ex;maxX=Math.max(ex,vw/2-w);minY=0;maxY=Math.max(0,vh/2-h);}
    else if(quad==='TR'){minX=Math.max(vw/2,0);maxX=Math.max(minX,vw-w-ex);minY=0;maxY=Math.max(0,vh/2-h);}
    else if(quad==='BL'){minX=0;maxX=Math.max(0,vw/2-w);minY=Math.max(vh/2,0);maxY=vh-h;}
    else {minX=Math.max(vw/2,0);maxX=vw-w;minY=Math.max(vh/2,0);maxY=vh-h;}
    if (maxX<minX){minX=0;maxX=vw-w;}
    if (maxY<minY){minY=0;maxY=vh-h;}

    const x = Math.floor(minX + Math.random()*(maxX-minX));
    const y = Math.floor(minY + Math.random()*(maxY-minY));
    el.style.left = x+'px';
    el.style.top = y+'px';
  }

  function wireHoverPreviews(root) {
    const scopes = root.querySelectorAll?.('.w-dyn-item, .collection-item, [role="listitem"]');
    const list = scopes?.length ? Array.from(scopes) : [root];
    list.forEach(scope => {
      const peak = scope.querySelector('.case-peak');
      const img  = scope.querySelector('.case-img-rev');
      if (!peak || !img) return;
      img.style.position = 'fixed';
      img.style.display = 'none';
      peak.addEventListener('mouseenter', () => { randomPosition(img); img.style.display='block'; });
      peak.addEventListener('mouseleave', () => { img.style.display='none'; });
    });
  }

  /* ===================== TARGETS ===================== */
  const all = Array.from(document.querySelectorAll(".case-peak-link"));
  if (!all.length) { wireHoverPreviews(document); return; }

  // prep items + set ease-out-quad transitions
  all.forEach(el => {
    el.style.position = "absolute";
    el.style.left = "-9999px";
    el.style.top = "-9999px";
    el.style.transition = `left 280ms ${EASE_OUT_QUAD}, top 280ms ${EASE_OUT_QUAD}, opacity 220ms ${EASE_OUT_QUAD}, transform 220ms ${EASE_OUT_QUAD}`;
    el.classList.remove("is-in");
  });

  const rowH = all.reduce((h, el) => Math.max(h, el.getBoundingClientRect().height || 0), 0) || 24;

  /* ===================== CLASSIC CENTER-ORIGIN ===================== */
  const shuffle = (arr)=>{for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;};
  const stepped = (max, step)=>Math.floor(Math.random()*(Math.floor(max/step)+1))*step;

  let pool = [];
  let placed = [];
  let filledRows = new Set();
  let timer = null;

  // ✅ Only allow placement up to 50vh
  function totalRows() {
    return Math.floor((window.innerHeight * 0.5 - startTopPx) / (rowH + 2)); // rows within top 50vh
  }
  const centerX = () => window.innerWidth / 2;

  function placeNextClassic() {
    if (!pool.length) return;

    const rows = Array.from({ length: totalRows() }, (_, i) => i).filter(i => !filledRows.has(i));
    if (!rows.length) return;

    const row = rows[0];
    const top = startTopPx + row * (rowH + 2);
    filledRows.add(row);

    const el = pool.shift();
    const drift = stepped(maxStep, stepPx);
    const goRight = Math.random() < 0.5;
    const left = goRight ? centerX() + drift : centerX() - drift - el.offsetWidth;

    el.style.top = top + "px";
    el.style.left = left + "px";
    el.style.right = "auto";

    requestAnimationFrame(() => el.classList.add("is-in"));
    placed.push(el);
  }

  function startClassicCycle(auto = true) {
    clearInterval(timer);
    timer = null;
    placed.forEach(el => el.classList.remove("is-in"));
    placed = [];
    pool = shuffle([...all]);
    filledRows.clear();

    if (auto) {
      timer = setInterval(() => {
        const drops = Math.random() < 0.35 ? 2 : 1;
        for (let i = 0; i < drops; i++) placeNextClassic();
        if (pool.length === 0) { clearInterval(timer); timer = null; }
      }, intervalMs);
    }
  }

  /* ===================== KEYS ===================== */
  const keyCooldowns = {};
  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (!["r","<",",",">","."].includes(k)) return;
    if (keyCooldowns[k]) return;
    keyCooldowns[k] = true;
    setTimeout(()=>keyCooldowns[k]=false, 40);

    if (k === "r") startClassicCycle(true);
    else if (k === ">" || k === ".") placeNextClassic();
    else if (k === "<" || k === ",") {
      const el = placed.pop();
      if (el) el.classList.remove("is-in");
    }
  });

  /* ===================== INIT ===================== */
  startClassicCycle(true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => wireHoverPreviews(document));
  } else {
    wireHoverPreviews(document);
  }
})();

