/* ALP-24 reserved bullet column — always upsert (soft-nav may skip this file). */
(function ensureNavBulletColumnStyle() {
  var id = 'pretext-nav-bullet-col-style';
  var st = document.getElementById(id);
  if (!st) {
    st = document.createElement('style');
    st.id = id;
    (document.head || document.documentElement).appendChild(st);
  }
  /* Match Webflow pre-JS flash: ~21px gutter + ~15px icons.
     Block-stack panel rows so Origin (w-inline-block) doesn't leave a seam before projects. */
  st.textContent = [
    '.gui-nav-container .nav-ia-container > .nav-input-link,',
    '.gui-nav-container .nav-ia-container > .nav-input-link.w-inline-block,',
    '.gui-nav-container .nav-ia-container > a.w-inline-block.nav-input-link,',
    '.gui-nav-container .nav-ia-container > .w-dropdown,',
    '.gui-nav-container .nav-ia-container > .dropdown{',
    'display:block!important;margin-top:0!important;margin-bottom:0!important;vertical-align:top!important;}',
    '.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down),',
    '.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down),',
    '.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down){',
    'flex:0 0 21px!important;width:21px!important;min-width:21px!important;max-width:21px!important;',
    'box-sizing:border-box!important;position:relative!important;display:flex!important;',
    'align-items:center!important;justify-content:flex-start!important;',
    'padding-left:4px!important;padding-right:2px!important;}',
    '.gui-nav-container .tier-down-links .nav-spacer.tier-down,',
    '.gui-nav-container .nav-cube-face .nav-spacer.tier-down{',
    'flex:0 0 48px!important;width:48px!important;min-width:48px!important;max-width:48px!important;',
    'box-sizing:border-box!important;position:relative!important;display:flex!important;',
    'align-items:center!important;justify-content:flex-start!important;',
    'padding-left:0!important;padding-right:0!important;margin:0!important;}',
    '.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*="bullet-centered"],',
    '.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],',
    '.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*="bullet-centered"],',
    '.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],',
    '.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*="bullet-centered"],',
    '.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],',
    '.gui-nav-container .nav-spacer.tier-down img[src*="bullet-centered"],',
    '.gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet="1"]{',
    'position:absolute!important;left:4px!important;top:50%!important;transform:translateY(-50%)!important;',
    'width:15px!important;height:15px!important;max-width:15px!important;max-height:15px!important;',
    'margin:0!important;display:block!important;pointer-events:none!important;}',
    '.gui-nav-container .nav-spacer.tier-down img[src*="bullet-centered"],',
    '.gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet="1"]{left:12px!important;}',
    '.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*="triangle"],',
    '.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*="triangle"],',
    '.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*="triangle"]{',
    'width:15px!important;height:auto!important;max-width:15px!important;max-height:12px!important;',
    'margin:0!important;display:block!important;flex:0 0 auto!important;}'
  ].join('');
  window.__pretextEnsureNavBulletColumnStyle = ensureNavBulletColumnStyle;
})();

/* Homepage gui-nav parity: row cubes + sequential reveal. */
(function () {
  if (!document.getElementById('pretext-home-nav-parity-style')) {
    var st = document.createElement('style');
    st.id = 'pretext-home-nav-parity-style';
    st.textContent = "/* Top-right panel rows: hidden until sequential load reveal (opacity only). */\n  .gui-nav-container .nav-ia-container > .nav-input-container.top-banner,\n  .gui-nav-container .nav-ia-container > .nav-input-link,\n  .gui-nav-container .nav-ia-container > .w-dropdown,\n  .gui-nav-container .div-block-254 {\n    opacity: 0;\n    transition: opacity 280ms cubic-bezier(0.25, 0.46, 0.45, 0.94); /* Out Quad */\n    pointer-events: none;\n  }\n  .gui-nav-container .nav-ia-container > .nav-input-container.top-banner.nav-row-in,\n  .gui-nav-container .nav-ia-container > .nav-input-link.nav-row-in,\n  .gui-nav-container .nav-ia-container > .w-dropdown.nav-row-in,\n  .gui-nav-container .div-block-254.nav-row-in {\n    opacity: 1;\n    pointer-events: auto;\n  }\n\n  /* Projects nested list: in-flow when open (same as a click). */\n  .gui-nav-container .dropdown-list.w--open {\n    display: flex;\n    flex-direction: column;\n    position: static;\n  }\n\n  /* Side panel rows: 4-face prism; each hover advances one face. */\n  .gui-nav-container .nav-ia-container,\n  .gui-nav-container .nav-input-link,\n  .gui-nav-container .w-dropdown,\n  .gui-nav-container .dropdown-toggle,\n  .gui-nav-container .tier-down-links {\n    width: 100%;\n    max-width: 100%;\n    box-sizing: border-box;\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube] {\n    --nav-cube-d: 20px;\n    position: relative;\n    width: 100%;\n    overflow: hidden;\n    perspective: 1100px;\n    perspective-origin: 50% 50%;\n    z-index: 0;\n  }\n  /* Play/pause stay content-sized — full-width cube rows are for labeled nav. */\n  .gui-nav-container .startaudio .nav-input-container[data-nav-cube],\n  .gui-nav-container .stopaudio .nav-input-container[data-nav-cube] {\n    width: auto;\n    max-width: max-content;\n    flex-grow: 0;\n  }\n  /* Keep hover hit-testing on the 2D row box so 3D face spins don't\n     fire mouseleave (that was cutting the nav hover sound). */\n  .gui-nav-container .nav-input-container[data-nav-cube]::after {\n    content: '';\n    position: absolute;\n    inset: 0;\n    z-index: 5;\n    pointer-events: auto;\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube]:hover,\n  .gui-nav-container .nav-input-container[data-nav-cube].nav-cube-spinning {\n    background-color: var(--ui-bar) !important;\n    border-top-color: var(--ui-bar-border) !important;\n    z-index: 3;\n  }\n  .gui-nav-container .nav-cube {\n    position: relative;\n    flex: 1 1 auto;\n    width: 100%;\n    min-width: 0;\n    transform-style: preserve-3d;\n    transform-origin: 50% 50%;\n    transform: translateZ(calc(var(--nav-cube-d) / -2));\n    transition: transform 461ms cubic-bezier(0.45, 0.05, 0.2, 1);\n  }\n  .gui-nav-container .nav-cube-face {\n    display: flex;\n    align-items: stretch;\n    box-sizing: border-box;\n    width: 100%;\n    min-width: 0;\n    background-color: var(--ui-bar);\n    backface-visibility: hidden;\n    -webkit-backface-visibility: hidden;\n  }\n  .gui-nav-container .nav-cube-face--0 {\n    position: relative;\n    transform: rotateX(0deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-cube-face--1,\n  .gui-nav-container .nav-cube-face--2,\n  .gui-nav-container .nav-cube-face--3 {\n    position: absolute;\n    inset: 0;\n    pointer-events: none;\n  }\n  .gui-nav-container .nav-cube-face--1 {\n    transform: rotateX(-90deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-cube-face--2 {\n    transform: rotateX(-180deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-cube-face--3 {\n    transform: rotateX(90deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube].nav-cube-axis-y .nav-cube-face--0 {\n    transform: rotateY(0deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube].nav-cube-axis-y .nav-cube-face--1 {\n    transform: rotateY(-90deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube].nav-cube-axis-y .nav-cube-face--2 {\n    transform: rotateY(-180deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-input-container[data-nav-cube].nav-cube-axis-y .nav-cube-face--3 {\n    transform: rotateY(90deg) translateZ(calc(var(--nav-cube-d) / 2));\n  }\n  .gui-nav-container .nav-cube-face .input-container {\n    flex: 1 1 auto;\n    width: auto !important;\n    min-width: 0;\n  }\n\n  /* ALP-24: reserved left column for bullets — captions share one vertical edge.\n     Reserved column holds width; Origin-always pref held pending Adam (tier/active rows still get the dot when current). */\n  .gui-nav-container .nav-input-link .nav-spacer:not(.tier-down),\n  .gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down),\n  .gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) {\n    flex: 0 0 16px;\n    width: 16px;\n    min-width: 16px;\n    max-width: 16px;\n    box-sizing: border-box;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: flex-start;\n    padding-left: 4px;\n    padding-right: 2px;\n  }\n  .gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*=\"triangle\"],\n  .gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*=\"triangle\"],\n  .gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*=\"triangle\"] {\n    width: 10px;\n    height: auto;\n    max-width: 10px;\n    max-height: 12px;\n    margin: 0;\n    display: block;\n    flex: 0 0 auto;\n  }\n  .gui-nav-container .tier-down-links .nav-spacer.tier-down {\n    flex: 0 0 48px;\n    width: 48px;\n    min-width: 48px;\n    max-width: 48px;\n    box-sizing: border-box;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: flex-start;\n    padding-left: 0;\n    padding-right: 0;\n    margin: 0;\n  }\n  .gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*=\"bullet-centered\"],\n  .gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[data-shell-active-bullet=\"1\"],\n  .gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*=\"bullet-centered\"],\n  .gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet=\"1\"],\n  .gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*=\"bullet-centered\"],\n  .gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet=\"1\"],\n  .gui-nav-container .nav-spacer.tier-down img[src*=\"bullet-centered\"],\n  .gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet=\"1\"] {\n    position: absolute;\n    left: 4px;\n    top: 50%;\n    transform: translateY(-50%);\n    width: 9px;\n    height: 9px;\n    max-width: 9px;\n    max-height: 9px;\n    margin: 0;\n    display: block;\n    pointer-events: none;\n  }\n  .gui-nav-container .nav-spacer.tier-down img[src*=\"bullet-centered\"],\n  .gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet=\"1\"] {\n    left: 12px;\n  }\n\n  @media (prefers-reduced-motion: reduce) {\n    .gui-nav-container .nav-cube {\n      transition: none;\n    }\n  }\n\n  ";
    (document.head || document.documentElement).appendChild(st);
  }
})();

/** Four-face prism: labeled rows roll vertically; play/pause roll sideways. */
function mountNavCubeHovers() {
    const rows = document.querySelectorAll('.gui-nav-container .nav-input-container');
    for (const row of rows) {
        if (row.dataset.navCube) continue;
        const isAudioBtn = !!row.closest('.startaudio, .stopaudio');
        if (!isAudioBtn && !row.querySelector('.caption-text-a')) continue;
        row.dataset.navCube = '1';
        row.dataset.navFace = '0';
        const cube = document.createElement('div');
        cube.className = 'nav-cube';
        const faces = [];
        for (let i = 0; i < 4; i++) {
            const face = document.createElement('div');
            face.className = `nav-cube-face nav-cube-face--${i}`;
            if (i === 0) {
                while (row.firstChild) face.appendChild(row.firstChild);
            } else {
                face.innerHTML = faces[0].innerHTML;
                face.setAttribute('aria-hidden', 'true');
            }
            cube.appendChild(face);
            faces.push(face);
        }
        row.appendChild(cube);
        let axis = 'x';
        const syncDepth = () => {
            const el = faces[0];
            const d = axis === 'y'
                ? (el.offsetWidth || row.offsetWidth || 20)
                : (el.offsetHeight || 20);
            row.style.setProperty('--nav-cube-d', `${d}px`);
        };
        const applyAxis = (next) => {
            axis = next;
            row.classList.toggle('nav-cube-axis-y', next === 'y');
            syncDepth();
        };
        applyAxis(isAudioBtn ? 'y' : 'x');
        let spinIndex = 0;
        const spinTo = (n) => {
            const rot = axis === 'y' ? 'rotateY' : 'rotateX';
            cube.style.transform = `translateZ(calc(var(--nav-cube-d) / -2)) ${rot}(${n * 90}deg)`;
        };
        spinTo(0);
        new ResizeObserver(syncDepth).observe(faces[0]);
        let busy = false;
        let loadLocked = false;
        row._navCubePrepare = () => {
            loadLocked = true;
            busy = false;
            spinIndex = 0;
            row.dataset.navFace = '0';
            cube.style.transition = 'none';
            applyAxis(isAudioBtn ? 'y' : 'x');
            const rot = axis === 'y' ? 'rotateY' : 'rotateX';
            cube.style.transform = `translateZ(calc(var(--nav-cube-d) / -2)) ${rot}(-90deg)`;
            void cube.offsetWidth;
            cube.style.transition = '';
        };
        row._navCubeEnter = () => {
            spinIndex = 0;
            spinTo(0);
            window.setTimeout(() => { loadLocked = false; }, 461);
        };
        /** Soft-nav / route chrome may mutate face 0 — re-clone onto 1–3. */
        row._navCubeSyncFaces = () => {
            const html = faces[0].innerHTML;
            for (let i = 1; i < faces.length; i++) {
                faces[i].innerHTML = html;
            }
            syncDepth();
        };
        row.addEventListener('mouseenter', () => {
            if (typeof window.__pretextPlayNavHoverSound === 'function') {
                window.__pretextPlayNavHoverSound();
            }
            if (loadLocked || busy) return;
            busy = true;
            const nextAxis = isAudioBtn ? 'y' : 'x';
            const dir = isAudioBtn ? (Math.random() < 0.5 ? -1 : 1) : 1;
            if (nextAxis !== axis) {
                cube.style.transition = 'none';
                applyAxis(nextAxis);
                spinTo(spinIndex);
                void cube.offsetWidth;
                cube.style.transition = '';
            }
            spinIndex += dir;
            row.dataset.navFace = String(((spinIndex % 4) + 4) % 4);
            row.classList.add('nav-cube-spinning');
            spinTo(spinIndex);
            window.setTimeout(() => { busy = false; }, 461);
        });
        row.addEventListener('mouseleave', () => {
            row.classList.remove('nav-cube-spinning');
        });
    }
}

/** Re-clone face 0 → 1–3 after soft-nav / route mutates chrome (e.g. active bullet). */
function syncNavCubeFaces(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.gui-nav-container .nav-input-container[data-nav-cube]').forEach((row) => {
        if (typeof row._navCubeSyncFaces === 'function') {
            row._navCubeSyncFaces();
            return;
        }
        const faces = row.querySelectorAll('.nav-cube-face');
        if (faces.length < 2) return;
        const html = faces[0].innerHTML;
        for (let i = 1; i < faces.length; i++) {
            faces[i].innerHTML = html;
        }
    });
}
window.__pretextSyncNavCubeFaces = syncNavCubeFaces;


function animateNavRowsSequentially() {
    const rows = Array.from(document.querySelectorAll(
        '.gui-nav-container .nav-ia-container > .nav-input-container.top-banner, ' +
        '.gui-nav-container .nav-ia-container > .nav-input-link, ' +
        '.gui-nav-container .nav-ia-container > .w-dropdown, ' +
        '.gui-nav-container .div-block-254'
    ));
    if (!rows.length) return;
    const cubeOf = (el) => el.matches('.nav-input-container[data-nav-cube]')
        ? el
        : el.querySelector('.nav-input-container[data-nav-cube]');
    const stepMs = 90;
    rows.forEach((row, i) => {
        row.classList.remove('nav-row-in');
        const box = cubeOf(row);
        if (box && typeof box._navCubePrepare === 'function') box._navCubePrepare();
        setTimeout(() => {
            row.classList.add('nav-row-in');
            if (box && typeof box._navCubeEnter === 'function') box._navCubeEnter();
        }, 40 + i * stepMs);
    });
}

function __pretextBootHomeNavParity() {
  mountNavCubeHovers();
  animateNavRowsSequentially();
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', __pretextBootHomeNavParity);
} else {
  __pretextBootHomeNavParity();
}
