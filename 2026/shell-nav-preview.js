// scripts/shell-nav-preview.ts
(function() {
  const shellReady = () => {
    const vp = document.getElementById("shell-viewport");
    const nav = document.getElementById("shell-nav");
    return !!(vp && vp.childElementCount > 0 && nav?.querySelector(".gui-nav-container"));
  };
  if (window.__shellNavPreview && shellReady())
    return;
  window.__shellNavPreview = 1;
  const host = (location.hostname || "").toLowerCase();
  const IS_WEBFLOW = host.endsWith(".webflow.io") || host === "adamho.com" || host === "www.adamho.com";
  const INDEX_URL = IS_WEBFLOW ? "/2026" : "/";
  const PROJECTS_URL = "/projects";
  const SILH_OUTRO_MS = 420;
  const SILH_INTRO_MS = 1100;
  const PROJECTS_ENTRY_KEY = "isp:projects-entry";
  const PROJECTS_REMOTE_RE = /isp-projects-runtime|home-silh-parity|home-nav-parity|portfolio-image-lazy/i;
  function projectsGateBypassed() {
    return /(?:^\?|&)projectsGate=0(?:&|$)/.test(location.search || "");
  }
  function projectsEntryAllowed() {
    if (projectsGateBypassed())
      return true;
    try {
      return sessionStorage.getItem(PROJECTS_ENTRY_KEY) === "1";
    } catch {
      return false;
    }
  }
  function allowProjectsEntry() {
    try {
      sessionStorage.setItem(PROJECTS_ENTRY_KEY, "1");
    } catch {}
  }
  function pathNorm(pathname) {
    const p = ((pathname ?? location.pathname) || "/").replace(/\/+$/, "") || "/";
    return p;
  }
  function locationWantsProjects() {
    const p = pathNorm();
    if (p === "/projects" || p.endsWith("/projects.html"))
      return true;
    const h = (location.hash || "").replace(/^#/, "") || "";
    return h === "/projects" || h.startsWith("/projects/");
  }
  function redirectDeniedProjects() {
    if (projectsEntryAllowed())
      return false;
    if (!locationWantsProjects())
      return false;
    const p = pathNorm();
    const hardPath = p === "/projects" || p.endsWith("/projects.html");
    if (hardPath || IS_WEBFLOW) {
      location.replace(INDEX_URL);
      return true;
    }
    const kind = pageKind();
    const next = kind === "shell" ? "#/" : "/#/";
    history.replaceState(null, "", next);
    return false;
  }
  function pageKind() {
    if (/shell-nav-preview/i.test(location.pathname))
      return "shell";
    if (document.querySelector(".id-stack, .cs-page, #id-page, .id-page, header.id-index, .id-index"))
      return "projects";
    if (document.querySelector(".peakers, .bottom-stack, .nav-header"))
      return "origin";
    const p = pathNorm();
    if (p === "/projects" || p.endsWith("/projects.html"))
      return "projects";
    if (p === "/" || p.endsWith("/index.html") || p === "/2026")
      return "origin";
    return "shell";
  }
  function isBodyHost(el) {
    if (!el || el.tagName === "SCRIPT")
      return true;
    const id = el.id || "";
    if (id.startsWith("shell-"))
      return true;
    if (id === "pretext-sand-root" || id === "lotgd-device-chassis")
      return true;
    if (id.startsWith("pretext-lotgd"))
      return true;
    if (id.startsWith("plgd-"))
      return true;
    if (el.classList?.contains("plgd-activity-chat") || el.classList?.contains("plgd-crest-window") || el.classList?.contains("plgd-crest-deck-window") || el.classList?.contains("plgd-crest-pack-window") || el.classList?.contains("plgd-market-tip")) {
      return true;
    }
    return false;
  }
  function lotgdShellNodes() {
    const ids = [
      "pretext-sand-root",
      "lotgd-device-chassis",
      "pretext-lotgd-forest",
      "pretext-lotgd-side-dock",
      "pretext-lotgd-hero-side",
      "pretext-lotgd-hero-portrait-frame",
      "pretext-lotgd-power"
    ];
    const nodes = [];
    const seen = new Set;
    const push = (el) => {
      if (!(el instanceof HTMLElement) || seen.has(el))
        return;
      seen.add(el);
      nodes.push(el);
    };
    for (const id of ids)
      push(document.getElementById(id));
    document.querySelectorAll(".plgd-activity-chat, .plgd-crest-window, .plgd-crest-deck-window, .plgd-crest-pack-window, .plgd-market-tip").forEach((el) => push(el));
    return nodes;
  }
  const WEBFLOW_SCRIPTS = [
    "https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js?site=5e24e976cc9ad761634d007c",
    "https://cdn.prod.website-files.com/5e24e976cc9ad761634d007c/js/adam-ho-portfolio-3.schunk.36b8fb49256177c8.js",
    "https://cdn.prod.website-files.com/5e24e976cc9ad761634d007c/js/adam-ho-portfolio-3.schunk.c803941e12f0b6b4.js",
    "https://cdn.prod.website-files.com/5e24e976cc9ad761634d007c/js/adam-ho-portfolio-3.26f8c441.31c4f003f2e9e3f9.js"
  ];
  const PERSIST_EMBED_SEL = [
    ".sound-embed",
    ".pause-embed",
    ".superscript-embed",
    ".ui-bar-theme-embed"
  ];
  const PARITY_SCRIPTS = [
    "/dist-webflow/home-silh-parity.js",
    "/dist-webflow/home-nav-parity.js",
    "/dist-webflow/portfolio-image-lazy.js"
  ];
  const MODULE_SCRIPTS = [
    "/scripts/portfolio-image-lazy.ts",
    "/pages/demos/sand/lotgd-forest-overlay.ts",
    "/pages/demos/sand/sand-portfolio.ts"
  ];
  const cache = {};
  let indexDoc = null;
  let busy = false;
  let current = null;
  let booting = false;
  let effectCleanup = null;
  let sandModulesLoaded = false;
  let webflowLoaded = false;
  let embedsMounted = false;
  let chromeNavReady = false;
  let mastByRoute = {};
  const shellNav = () => document.getElementById("shell-nav");
  const shellMast = () => document.getElementById("shell-mast");
  const viewport = () => document.getElementById("shell-viewport");
  const shellEmbeds = () => document.getElementById("shell-embeds");
  function ensureShellDom() {
    if (!document.body)
      return;
    document.body.classList.add("body-2026");
    document.body.dataset.shellPreview = "1";
    let st = document.getElementById("shell-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "shell-style";
      document.head.appendChild(st);
    }
    st.textContent = [
      "html{margin:0;height:auto!important;min-height:100%;overflow-x:hidden!important;overflow-y:auto!important;scrollbar-width:none;-ms-overflow-style:none;background:#fff}",
      "html::-webkit-scrollbar{display:none;width:0;height:0}",
      "body.body-2026,body{margin:0;height:auto!important;min-height:100%;overflow:visible!important;overscroll-behavior:auto!important;scrollbar-width:auto;-webkit-font-smoothing:antialiased;background:#fff}",
      ".gui-nav-container{z-index:100000010!important;position:fixed!important;inset:4px 4px auto auto!important;width:auto!important;height:auto!important}",
      ".gui-nav-container .nav-menu.w-nav-menu{display:flex!important;float:none;flex-flow:column;justify-content:flex-start;align-items:flex-start;width:25vw;min-width:120px;max-width:250px}",
      ".gui-nav-container .w-nav-button{display:none!important}",
      "#shell-nav,#shell-mast,#shell-embeds{display:contents}",
      "#shell-viewport{position:relative;z-index:1;min-height:40vh;opacity:1}",
      "#shell-viewport[aria-busy='true']{pointer-events:none}",
      'body[data-shell-route="projects"] #pretext-sand-root,' + 'body[data-shell-route="projects"] #lotgd-device-chassis,' + 'body[data-shell-route="projects"] #pretext-lotgd-forest,' + 'body[data-shell-route="projects"] #pretext-lotgd-side-dock,' + 'body[data-shell-route="projects"] #pretext-lotgd-hero-side,' + 'body[data-shell-route="projects"] #pretext-lotgd-hero-portrait-frame,' + 'body[data-shell-route="projects"] #pretext-lotgd-power,' + 'body[data-shell-route="projects"] .plgd-activity-chat,' + 'body[data-shell-route="projects"] .plgd-crest-window,' + 'body[data-shell-route="projects"] .plgd-crest-deck-window,' + 'body[data-shell-route="projects"] .plgd-crest-pack-window,' + 'body[data-shell-route="projects"] .plgd-market-tip,' + "html.shell-route-projects #pretext-sand-root," + "html.shell-route-projects #pretext-sand-root canvas," + 'html.shell-route-projects [data-shell-hidden="1"]' + "{visibility:hidden!important;pointer-events:none!important;display:none!important;opacity:0!important}",
      "#shell-viewport .cs-page,#shell-viewport #id-page,#shell-viewport .id-page{display:block;width:100%}",
      "#shell-viewport .id-index{display:block}"
    ].join("");
    document.querySelectorAll(".shell-banner").forEach((el) => el.remove());
    const ensure = (id, tag, attrs) => {
      let el = document.getElementById(id);
      if (el)
        return el;
      el = document.createElement(tag);
      el.id = id;
      if (attrs)
        Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.body.appendChild(el);
      return el;
    };
    ensure("shell-embeds", "div");
    ensure("shell-nav", "div", { "aria-label": "Persistent panel" });
    ensure("shell-mast", "div", { "aria-label": "Persistent mast" });
    ensure("shell-viewport", "main", { "data-route": "", "aria-live": "polite" });
  }
  function routeFromLocation() {
    const p = pathNorm();
    if (p === "/projects" || p.endsWith("/projects.html"))
      return "projects";
    if (IS_WEBFLOW) {
      if (p === "/2026" || p === "/")
        return "origin";
    }
    const h = (location.hash || "#/").replace(/^#/, "") || "/";
    if (h === "/projects" || h.startsWith("/projects/"))
      return "projects";
    return "origin";
  }
  function routeFromHash() {
    return routeFromLocation();
  }
  function setHash(route, replace) {
    const kind = pageKind();
    let next;
    if (kind === "shell" && !IS_WEBFLOW) {
      next = route === "projects" ? "#/projects" : "#/";
    } else {
      next = route === "projects" ? PROJECTS_URL : INDEX_URL;
    }
    const cur = location.pathname + location.search + location.hash;
    if (replace)
      history.replaceState(null, "", next);
    else if (cur !== next && location.pathname + location.hash !== next) {
      history.pushState(null, "", next);
    }
  }
  function loadScript(src, module = false) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-shell-src="${src}"]`);
      if (existing) {
        if (existing.dataset.shellLoad === "ok") {
          resolve();
          return;
        }
        existing.remove();
      }
      const s = document.createElement("script");
      s.src = src;
      if (module)
        s.type = "module";
      s.onload = () => {
        s.dataset.shellSrc = src;
        s.dataset.shellLoad = "ok";
        resolve();
      };
      s.onerror = () => {
        s.dataset.shellSrc = src;
        s.dataset.shellLoad = "error";
        s.remove();
        reject(new Error(`load ${src}`));
      };
      document.head.appendChild(s);
    });
  }
  async function loadScriptChain(urls) {
    for (const url of urls) {
      try {
        await loadScript(url, false);
      } catch (e) {
        console.warn("[shell-nav] script", url, e);
      }
    }
  }
  async function fetchPage(url) {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok)
      throw new Error(`fetch ${url} ${res.status}`);
    return new DOMParser().parseFromString(await res.text(), "text/html");
  }
  function collectStyles(doc) {
    const parts = [];
    doc.querySelectorAll("style").forEach((st) => {
      const t = st.textContent || "";
      if (t.trim())
        parts.push(t);
    });
    return sanitizeRouteStyles(parts.join(`
`));
  }
  function sanitizeRouteStyles(css) {
    return css.replace(/html\s*,\s*body(?:\.body-2026)?\s*\{[^}]*\}/gi, "/* shell: scrollport */").replace(/html\s*\{[^}]*\}/gi, (block) => /overflow|scrollbar|height\s*:/i.test(block) ? "/* shell: html scroll */" : block).replace(/body(?:\.body-2026)?\s*\{[^}]*\}/gi, (block) => /overflow|scrollbar|overscroll|height\s*:\s*100%/i.test(block) ? block.replace(/height\s*:\s*100%\s*;?/gi, "").replace(/overflow(?:-x|-y)?\s*:[^;]+;?/gi, "").replace(/overscroll-behavior[^;]+;?/gi, "").replace(/scrollbar-width[^;]+;?/gi, "").replace(/-ms-overflow-style[^;]+;?/gi, "") : block);
  }
  function ensureStyleTag(id, css) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("style");
      el.id = id;
      document.head.appendChild(el);
    }
    el.textContent = sanitizeRouteStyles(css);
  }
  function extractChrome(doc) {
    const nav = doc.querySelector(".gui-nav-container");
    const mast = doc.querySelector("header.cs-mast") || doc.querySelector(".cs-mast.nav-header") || doc.querySelector(".nav-header");
    return { nav, mast };
  }
  function extractOriginContent(doc) {
    const mast = doc.querySelector(".nav-header") || doc.querySelector("header.cs-mast");
    const nodes = [];
    if (mast) {
      let el = mast.nextElementSibling;
      while (el) {
        if (el.tagName !== "SCRIPT" && !el.classList?.contains("gui-nav-container")) {
          nodes.push(el);
        }
        el = el.nextElementSibling;
      }
    }
    return nodes.map((n) => n.outerHTML).join(`
`);
  }
  function extractProjectsContent(doc) {
    const page = doc.querySelector(".cs-page");
    if (page)
      return page.outerHTML;
    const idPage = doc.querySelector("#id-page, section.id-page, .id-page");
    if (idPage)
      return idPage.outerHTML;
    const index = doc.querySelector("header.id-index, .id-index");
    const stack = doc.querySelector(".id-stack, #id-stack");
    const parts = [index?.outerHTML, stack?.outerHTML].filter(Boolean);
    if (!parts.length)
      return "";
    return `<div class="cs-page">${parts.join(`
`)}</div>`;
  }
  function extractEffectScripts(doc, route) {
    const out = [];
    doc.querySelectorAll("script").forEach((sc) => {
      if (sc.getAttribute("src"))
        return;
      if ((sc.getAttribute("type") || "").includes("module"))
        return;
      if (sc.getAttribute("type") === "text/x-wf-template")
        return;
      const code = sc.textContent || "";
      if (!code.trim())
        return;
      if (route === "origin") {
        const hit = /case-peak-link|update-indiv|recent-cards|peakers|silh-title|img-cube|portfolio-lazy|knock-?down|spawned-letter|typewriter|Paper\.js|waitForPaper/i.test(code);
        if (!hit)
          return;
        if (code.includes("pretext.activityState") && code.includes("update-indiv")) {
          out.push(code);
          return;
        }
        out.push(code);
      } else {
        if (/home-silh-parity|home-nav-parity|portfolio-image-lazy/i.test(code))
          return;
        out.push(code);
      }
    });
    return out;
  }
  function extractProjectsRemoteScripts(doc) {
    const out = [];
    const seen = new Set;
    doc.querySelectorAll("script[src]").forEach((sc) => {
      const raw = sc.getAttribute("src") || "";
      if (!raw || /shell-nav/i.test(raw) || !PROJECTS_REMOTE_RE.test(raw))
        return;
      let abs = raw;
      try {
        abs = new URL(raw, location.href).href;
      } catch {}
      if (seen.has(abs))
        return;
      seen.add(abs);
      out.push(abs);
    });
    return out;
  }
  function scriptAlreadyPresent(src) {
    const tagged = document.querySelector(`script[data-shell-src="${src}"]`);
    if (tagged)
      return tagged.dataset.shellLoad === "ok";
    const nodes = document.querySelectorAll("script[src]");
    for (let i = 0;i < nodes.length; i++) {
      const el = nodes[i];
      const raw = el.getAttribute("src") || "";
      if (!raw)
        continue;
      if (el.dataset.shellLoad === "error")
        continue;
      try {
        if (new URL(raw, location.href).href === src)
          return true;
      } catch {
        if (raw === src || raw.split("?")[0] === src.split("?")[0])
          return true;
      }
    }
    return false;
  }
  function remoteScriptReady(src) {
    const w = window;
    if (/isp-projects-runtime/i.test(src))
      return typeof w.IspProjectsRuntime?.mount === "function";
    if (/home-silh-parity/i.test(src)) {
      return typeof w.pretextKnockFallenLetters === "function" || typeof w.__pretextRefreshSilhTitles === "function" || typeof w.randomizeSilhTitle === "function";
    }
    if (/home-nav-parity/i.test(src))
      return typeof w.__pretextBootHomeNavParity === "function";
    if (/portfolio-image-lazy/i.test(src))
      return typeof w.PortfolioImageLazy?.refresh === "function";
    return scriptAlreadyPresent(src);
  }
  async function ensureProjectsRemoteScripts(urls) {
    const w = window;
    const silhAlive = typeof w.pretextKnockFallenLetters === "function" || typeof w.randomizeSilhTitle === "function" || typeof w.__pretextRefreshSilhTitles === "function";
    const lazyAlive = typeof w.PortfolioImageLazy?.refresh === "function";
    const navAlive = typeof w.__pretextBootHomeNavParity === "function";
    for (const src of urls) {
      if (/isp-projects-runtime/i.test(src) && w.IspProjectsRuntime?.mount)
        continue;
      if (/home-silh-parity/i.test(src) && silhAlive)
        continue;
      if (/home-nav-parity/i.test(src) && (navAlive || silhAlive)) {
        ensureNavBulletColumnStyle();
        continue;
      }
      if (/portfolio-image-lazy/i.test(src) && lazyAlive)
        continue;
      if (remoteScriptReady(src))
        continue;
      const tryLoad = async (url) => {
        await loadScript(url, false);
      };
      try {
        await tryLoad(src);
      } catch (e) {
        console.warn("[shell-nav] projects remote", src, e);
        const bust = src + (src.includes("?") ? "&" : "?") + "shellRetry=1";
        try {
          await tryLoad(bust);
        } catch (e2) {
          console.warn("[shell-nav] projects remote retry failed", src, e2);
        }
      }
    }
  }
  async function loadRoute(route) {
    if (cache[route])
      return cache[route];
    const url = route === "projects" ? PROJECTS_URL : INDEX_URL;
    const doc = await fetchPage(url);
    if (route === "origin")
      indexDoc = doc;
    const { mast } = extractChrome(doc);
    const mastHtml = mast ? mast.outerHTML : "";
    mastByRoute[route] = mastHtml;
    const payload = {
      html: route === "projects" ? extractProjectsContent(doc) : extractOriginContent(doc),
      styles: collectStyles(doc),
      scripts: extractEffectScripts(doc, route),
      remoteScripts: route === "projects" ? extractProjectsRemoteScripts(doc) : [],
      mastHtml,
      doc
    };
    cache[route] = payload;
    return payload;
  }
  function isIdentitiesHref(href) {
    try {
      const path = new URL(href, location.origin).pathname.replace(/\/+$/, "");
      return path === "/identities" || path.endsWith("/identities") || /\/identities\.html$/i.test(path) || href === "identities.html";
    } catch {
      return /identities\.html$/i.test(href) || href.includes("/identities");
    }
  }
  function isProjectsHref(href) {
    try {
      const path = new URL(href, location.origin).pathname.replace(/\/+$/, "");
      return path === "/projects" || path.endsWith("/projects") || /\/projects\.html$/i.test(path);
    } catch {
      return /projects\.html$/i.test(href) || href === "/projects";
    }
  }
  function revealNavRows(root = document) {
    const sel = ".gui-nav-container .nav-ia-container > .nav-input-container.top-banner, " + ".gui-nav-container .nav-ia-container > .nav-input-link, " + ".gui-nav-container .nav-ia-container > .w-dropdown, " + ".gui-nav-container .div-block-254";
    const rows = Array.from(root.querySelectorAll(sel));
    rows.forEach((row, i) => {
      row.classList.remove("nav-row-in");
      window.setTimeout(() => row.classList.add("nav-row-in"), 40 + i * 90);
    });
    const boot = window.__pretextBootHomeNavParity;
    if (typeof boot === "function") {
      try {
        boot();
      } catch {}
    }
  }
  function navRowLabel(el) {
    const cap = el.querySelector(".nav-cube-face--0 .caption-text-a, .nav-cube-face--0 .caption-text") || el.querySelector(".caption-text-a, .caption-text");
    const raw = (cap?.textContent || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    return raw;
  }
  function rewriteNavLinks(root) {
    ensureNavBulletColumnStyle();
    root.querySelectorAll(".nav-ia-container > a.nav-input-link.w-inline-block").forEach((a) => {
      a.classList.remove("w-inline-block");
      a.style.display = "block";
    });
    const shellOnly = pageKind() === "shell" && !IS_WEBFLOW;
    const projectsHref = shellOnly ? "#/projects" : PROJECTS_URL;
    const originHref = shellOnly ? "#/" : INDEX_URL;
    root.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const text = navRowLabel(a);
      if (/01_identities/i.test(text) || /^brand identities$/i.test(text) || isIdentitiesHref(href) || isProjectsHref(href) || href === "#/projects" || href.endsWith("#/projects")) {
        a.setAttribute("href", projectsHref);
        a.setAttribute("data-shell-route", "projects");
      }
      if (text === "origin" || href === "/" || href === "/2026" || href === "index.html" || href.endsWith("/index.html") || href === "/2026/" || href === "#") {
        if (text === "origin" || href === "/" || href === "/2026" || href.includes("index.html")) {
          a.setAttribute("href", originHref);
          a.setAttribute("data-shell-route", "origin");
        }
      }
    });
    root.querySelectorAll(".dropdown-toggle, .w-dropdown-toggle").forEach((toggle) => {
      const label = navRowLabel(toggle);
      if (label !== "projects" && !/^projects\b/.test(label))
        return;
      toggle.removeAttribute("data-shell-route");
      if (toggle.getAttribute("role") === "link")
        toggle.removeAttribute("role");
      toggle.style.cursor = "";
    });
  }
  const NAV_ACTIVE_BULLET_SRC = "https://cdn.prod.website-files.com/5e24e976cc9ad761634d007c/690604acd00970133fc34afe_bullet-centered.svg";
  function ensureNavBulletColumnStyle() {
    const id = "pretext-nav-bullet-col-style";
    let st = document.getElementById(id);
    if (!st) {
      st = document.createElement("style");
      st.id = id;
      (document.head || document.documentElement).appendChild(st);
    }
    st.textContent = `
.gui-nav-container .nav-ia-container > .nav-input-link,
.gui-nav-container .nav-ia-container > .nav-input-link.w-inline-block,
.gui-nav-container .nav-ia-container > a.w-inline-block.nav-input-link,
.gui-nav-container .nav-ia-container > .w-dropdown,
.gui-nav-container .nav-ia-container > .dropdown {
  display: block !important;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  vertical-align: top !important;
}
.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down),
.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down),
.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) {
  flex: 0 0 21px !important;
  width: 21px !important;
  min-width: 21px !important;
  max-width: 21px !important;
  box-sizing: border-box !important;
  position: relative !important;
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  padding-left: 4px !important;
  padding-right: 2px !important;
}
.gui-nav-container .tier-down-links .nav-spacer.tier-down,
.gui-nav-container .nav-cube-face .nav-spacer.tier-down {
  flex: 0 0 48px !important;
  width: 48px !important;
  min-width: 48px !important;
  max-width: 48px !important;
  box-sizing: border-box !important;
  position: relative !important;
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
  margin: 0 !important;
}
.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*="bullet-centered"],
.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],
.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*="bullet-centered"],
.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],
.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*="bullet-centered"],
.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[data-shell-active-bullet="1"],
.gui-nav-container .nav-spacer.tier-down img[src*="bullet-centered"],
.gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet="1"] {
  position: absolute !important;
  left: 4px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 15px !important;
  height: 15px !important;
  max-width: 15px !important;
  max-height: 15px !important;
  margin: 0 !important;
  display: block !important;
  pointer-events: none !important;
}
.gui-nav-container .nav-spacer.tier-down img[src*="bullet-centered"],
.gui-nav-container .nav-spacer.tier-down img[data-shell-active-bullet="1"] {
  left: 12px !important;
}
/* Chevron parity: projects dropdown uses same triangle size as info/journal/press. */
.gui-nav-container .nav-input-link .nav-spacer:not(.tier-down) img[src*="triangle"],
.gui-nav-container .dropdown-toggle .nav-spacer:not(.tier-down) img[src*="triangle"],
.gui-nav-container .w-dropdown-toggle .nav-spacer:not(.tier-down) img[src*="triangle"] {
  width: 15px !important;
  height: auto !important;
  max-width: 15px !important;
  max-height: 12px !important;
  margin: 0 !important;
  display: block !important;
  flex: 0 0 auto !important;
}
`;
  }
  function bulletImgIn(spacer) {
    if (!spacer)
      return null;
    return spacer.querySelector('img[src*="bullet-centered"], img[data-shell-active-bullet]');
  }
  function showActiveBullet(spacer) {
    if (!spacer)
      return;
    let img = bulletImgIn(spacer);
    if (!img) {
      img = document.createElement("img");
      img.src = NAV_ACTIVE_BULLET_SRC;
      img.alt = "";
      img.loading = "lazy";
      spacer.appendChild(img);
    }
    img.style.visibility = "";
    img.setAttribute("data-shell-active-bullet", "1");
  }
  function clearTierBullets(nav) {
    nav.querySelectorAll(".nav-spacer.tier-down").forEach((spacer) => {
      spacer.querySelectorAll('img[src*="bullet-centered"], img[data-shell-active-bullet]').forEach((img) => img.remove());
    });
  }
  function face0Spacer(a, tier) {
    if (tier) {
      return a.querySelector(".nav-cube-face--0 .nav-spacer.tier-down") || a.querySelector(".nav-spacer.tier-down");
    }
    const face0 = a.querySelector(".nav-cube-face--0");
    if (face0)
      return face0.querySelector(".nav-spacer:not(.tier-down)");
    return a.querySelector(".nav-spacer:not(.tier-down)");
  }
  function syncNavCubeFaces(nav) {
    const sync = window.__pretextSyncNavCubeFaces;
    if (typeof sync === "function") {
      try {
        sync(nav);
        return;
      } catch {}
    }
    nav.querySelectorAll(".nav-input-container[data-nav-cube]").forEach((row) => {
      const faces = row.querySelectorAll(".nav-cube-face");
      if (faces.length < 2)
        return;
      const html = faces[0].innerHTML;
      for (let i = 1;i < faces.length; i++)
        faces[i].innerHTML = html;
    });
  }
  function markCurrentNav(route) {
    const nav = shellNav();
    if (!nav)
      return;
    ensureNavBulletColumnStyle();
    nav.querySelectorAll("a[data-shell-route], a.nav-input-link, a.tier-down-links").forEach((a) => {
      a.classList.remove("w--current");
      a.removeAttribute("aria-current");
    });
    const sel = route === "projects" ? 'a[data-shell-route="projects"]' : 'a[data-shell-route="origin"]';
    nav.querySelectorAll(sel).forEach((a) => {
      a.classList.add("w--current");
      a.setAttribute("aria-current", "page");
    });
    nav.querySelectorAll('a[data-shell-route="origin"]').forEach((a) => {
      showActiveBullet(face0Spacer(a, false));
    });
    clearTierBullets(nav);
    if (route === "projects") {
      nav.querySelectorAll('a[data-shell-route="projects"]').forEach((a) => {
        const tier = face0Spacer(a, true);
        if (tier)
          showActiveBullet(tier);
      });
    }
    syncNavCubeFaces(nav);
  }
  function mastSurface(host) {
    return host.querySelector(".nav-header, .cs-mast, header") || host;
  }
  function silhLetterSpans(host) {
    return Array.from(host.querySelectorAll(".silh-title > span")).filter((s) => {
      const t = (s.textContent || "").replace(/[\s\u200b\u200e\u200f\ufeff]/g, "");
      return t.length === 1;
    });
  }
  function shellSilhOutro(host, totalMs) {
    const w = window;
    const spans = silhLetterSpans(host);
    if (!spans.length)
      return Promise.resolve();
    cancelShellSilhIntro(host);
    const live = silhLetterSpans(host);
    if (!live.length)
      return Promise.resolve();
    const glyphs = "AHISP*.#^!StudioPractice";
    const order = live.slice();
    for (let i = order.length - 1;i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    order.forEach((span) => {
      const title = span.closest(".silh-title");
      if (title) {
        try {
          w.randomizeSilhTitle?.(title);
        } catch {}
      }
    });
    const gen = shellSilhIntroGen;
    const step = totalMs / Math.max(1, order.length);
    return new Promise((resolve) => {
      order.forEach((span, i) => {
        const original = span.textContent || "";
        const t1 = window.setTimeout(() => {
          if (gen !== shellSilhIntroGen)
            return;
          span.textContent = glyphs[Math.floor(Math.random() * glyphs.length)] || original;
        }, Math.round(step * i * 0.55));
        shellSilhIntroTimers.push(t1);
        const t2 = window.setTimeout(() => {
          if (gen !== shellSilhIntroGen) {
            if (i === order.length - 1)
              resolve();
            return;
          }
          span.dataset.shellRevealDisplay = span.style.display || "inline-block";
          span.style.display = "none";
          if (i === order.length - 1)
            resolve();
        }, Math.round(step * (i + 1)));
        shellSilhIntroTimers.push(t2);
      });
    });
  }
  function shellBindSilhTitles(host) {
    const w = window;
    host.querySelectorAll(".silh-title, .spawned-letter").forEach((node) => {
      const el = node;
      try {
        w.pretextSplitSilhTitleEl?.(el);
      } catch {}
      if (el.__silhShellBound)
        return;
      el.__silhShellBound = true;
      el.style.cursor = "pointer";
      const bump = () => {
        try {
          w.randomizeSilhTitle?.(el);
        } catch {}
      };
      el.addEventListener("mouseenter", bump);
      el.addEventListener("focus", bump);
      try {
        w.cacheSilhTitle?.(el);
      } catch {}
    });
    try {
      w.pretextWireSilhLetterTabFocus?.(host === document ? undefined : host);
    } catch {}
  }
  let shellSilhIntroGen = 0;
  const shellSilhIntroTimers = [];
  function clearShellSilhIntroTimers() {
    while (shellSilhIntroTimers.length) {
      const id = shellSilhIntroTimers.pop();
      if (id != null)
        window.clearTimeout(id);
    }
  }
  let silhIntroQuietAfter = 0;
  function markSilhIntroWindow(totalMs) {
    const until = performance.now() + Math.max(0, totalMs) + 600;
    if (until > silhIntroQuietAfter)
      silhIntroQuietAfter = until;
  }
  function silhIntroInFlight() {
    return performance.now() < silhIntroQuietAfter;
  }
  function unstickHiddenSilhLetters(host = document) {
    host.querySelectorAll(".silh-title > span, .spawned-letter").forEach((node) => {
      const s = node;
      if (s.style.display !== "none")
        return;
      s.style.display = s.dataset.shellRevealDisplay || s.dataset.revealDisplay || "inline-block";
      delete s.dataset.shellRevealDisplay;
      delete s.dataset.revealDisplay;
    });
  }
  function restoreShellSilhLetters(host = document) {
    const w = window;
    if (typeof w.__pretextRestoreSilhLetters === "function") {
      try {
        w.__pretextRestoreSilhLetters(host);
      } catch {}
    }
    host.querySelectorAll(".silh-title > span, .spawned-letter").forEach((node) => {
      const s = node;
      if (s.dataset.scrambleOrig) {
        s.textContent = s.dataset.scrambleOrig;
        delete s.dataset.scrambleOrig;
      }
      if (s.style.display === "none") {
        s.style.display = s.dataset.shellRevealDisplay || s.dataset.revealDisplay || "inline-block";
      }
      delete s.dataset.shellRevealDisplay;
      delete s.dataset.revealDisplay;
    });
  }
  function cancelShellSilhIntro(host) {
    shellSilhIntroGen += 1;
    clearShellSilhIntroTimers();
    silhIntroQuietAfter = 0;
    const w = window;
    if (typeof w.__pretextCancelSilhIntro === "function") {
      try {
        w.__pretextCancelSilhIntro(host || document);
      } catch {}
    } else {
      restoreShellSilhLetters(host || document);
    }
  }
  function shellSilhIntro(host, totalMs) {
    const w = window;
    const gen = ++shellSilhIntroGen;
    clearShellSilhIntroTimers();
    markSilhIntroWindow(totalMs);
    restoreShellSilhLetters(host);
    const titles = Array.from(host.querySelectorAll(".silh-title"));
    titles.forEach((el) => {
      try {
        w.randomizeSilhTitle?.(el);
      } catch {}
    });
    const spans = silhLetterSpans(host);
    if (!spans.length)
      return;
    const originals = spans.map((s) => s.textContent || "");
    spans.forEach((s) => {
      s.dataset.shellRevealDisplay = s.style.display || "inline-block";
      s.style.display = "none";
    });
    const glyphs = "AHISP*.#^!StudioPractice";
    const step = totalMs / Math.max(1, spans.length);
    spans.forEach((span, i) => {
      const t1 = window.setTimeout(() => {
        if (gen !== shellSilhIntroGen)
          return;
        span.style.display = span.dataset.shellRevealDisplay || "inline-block";
        span.textContent = glyphs[Math.floor(Math.random() * glyphs.length)] || originals[i];
        const t2 = window.setTimeout(() => {
          if (gen !== shellSilhIntroGen)
            return;
          span.textContent = originals[i];
          delete span.dataset.shellRevealDisplay;
          const title = span.closest(".silh-title");
          if (title && i % 3 === 0) {
            try {
              w.randomizeSilhTitle?.(title);
            } catch {}
          }
        }, Math.min(120, Math.round(step * 0.55)));
        shellSilhIntroTimers.push(t2);
      }, Math.round(step * i));
      shellSilhIntroTimers.push(t1);
    });
    const safety = window.setTimeout(() => {
      if (gen !== shellSilhIntroGen)
        return;
      restoreShellSilhLetters(host);
    }, Math.round(totalMs + 400));
    shellSilhIntroTimers.push(safety);
  }
  function settleNavChrome() {
    const navHost = shellNav() || document;
    const rows = navHost.querySelectorAll(".gui-nav-container .nav-ia-container > .nav-input-container.top-banner, " + ".gui-nav-container .nav-ia-container > .nav-input-link, " + ".gui-nav-container .nav-ia-container > .w-dropdown, " + ".gui-nav-container .div-block-254");
    let missing = 0;
    rows.forEach((row) => {
      if (!row.classList.contains("nav-row-in"))
        missing += 1;
    });
    if (missing > 0)
      revealNavRows(navHost);
    else {
      rows.forEach((row) => {
        const el = row;
        if (getComputedStyle(el).opacity === "0")
          el.classList.add("nav-row-in");
      });
    }
    ensureNavBulletColumnStyle();
    markCurrentNav(current || routeFromHash());
  }
  function settleOriginChrome() {
    settleNavChrome();
    const mastHost = shellMast() || document;
    if (silhLetterSpans(mastHost).length < 20 && mastHost.querySelector(".silh-title")) {
      shellBindSilhTitles(mastHost);
    }
    if (silhIntroInFlight()) {
      return;
    }
    unstickHiddenSilhLetters(mastHost);
    const stillHidden = Array.from(mastHost.querySelectorAll(".silh-title > span, .spawned-letter")).some((n) => n.style.display === "none");
    if (stillHidden)
      restoreShellSilhLetters(mastHost);
  }
  function refreshSilhOnMast(host) {
    const w = window;
    cancelShellSilhIntro(host);
    markSilhIntroWindow(SILH_INTRO_MS);
    if (typeof w.__pretextRefreshSilhTitles === "function") {
      try {
        w.__pretextRefreshSilhTitles(host);
      } catch {
        shellBindSilhTitles(host);
      }
    } else {
      shellBindSilhTitles(host);
    }
    if (typeof w.__pretextReplaySilhIntro === "function") {
      try {
        w.__pretextReplaySilhIntro(SILH_INTRO_MS, host);
      } catch {
        shellSilhIntro(host, SILH_INTRO_MS);
      }
    } else {
      shellSilhIntro(host, SILH_INTRO_MS);
    }
    window.setTimeout(() => settleOriginChrome(), SILH_INTRO_MS + 700);
  }
  function pruneDuplicateChrome() {
    const api = window.IspProjectsRuntime;
    if (typeof api?.pruneDuplicateChrome === "function") {
      try {
        api.pruneDuplicateChrome();
        return;
      } catch {}
    }
    const mastHost = shellMast();
    const navHost = shellNav();
    const navKeep = navHost?.querySelector(".gui-nav-container") || document.querySelector(".gui-nav-container");
    document.querySelectorAll(".gui-nav-container").forEach((n) => {
      if (navKeep && n !== navKeep)
        n.remove();
    });
    if (mastHost && mastHost.childElementCount > 0) {
      document.querySelectorAll("body > .cs-mast, body > .nav-header, body > header.cs-mast").forEach((el) => {
        if (!mastHost.contains(el))
          el.remove();
      });
    }
  }
  function ensureShellChrome() {
    const navHost = shellNav();
    const mastHost = shellMast();
    const hasNav = !!document.querySelector(".gui-nav-container");
    const hasMast = !!(mastHost?.querySelector(".nav-header, .cs-mast, .silh-title") || document.querySelector(".cs-mast, .nav-header .silh-title"));
    if (hasNav && hasMast) {
      pruneDuplicateChrome();
      return;
    }
    const api = window.IspProjectsRuntime;
    if (typeof api?.mount === "function") {
      try {
        api.mount(viewport() || document);
      } catch (e) {
        console.warn("[shell-nav] ensureShellChrome mount", e);
      }
    } else if (typeof api?.injectChrome === "function") {
      try {
        api.injectChrome();
      } catch (e) {
        console.warn("[shell-nav] ensureShellChrome inject", e);
      }
    }
    const nav = document.querySelector(".gui-nav-container");
    if (nav && navHost && !nav.closest("#shell-nav"))
      navHost.appendChild(nav);
    const mast = document.querySelector("header.cs-mast") || document.querySelector(".cs-mast.nav-header") || document.querySelector(".nav-header");
    if (mast && mastHost && !mast.closest("#shell-mast"))
      mastHost.appendChild(mast);
    pruneDuplicateChrome();
    if (navHost) {
      rewriteNavLinks(navHost);
      chromeNavReady = true;
    }
  }
  function patchEffectScript(code) {
    if (!code.includes("/* ===================== INIT ===================== */"))
      return code;
    return code.replace(/\/\* =+ INIT =+ \*\/\s*startClassicCycle\s*\(\s*true\s*\)\s*;/, `/* ===================== INIT ===================== */
  startClassicCycle(true); try { placeNextClassic(); placeNextClassic(); placeNextClassic(); } catch (e) {}`);
  }
  function runCapturedScripts(codes) {
    const cleanups = [];
    const intervals = [];
    const timeouts = [];
    const origAdd = EventTarget.prototype.addEventListener;
    const origSi = window.setInterval.bind(window);
    const origSt = window.setTimeout.bind(window);
    EventTarget.prototype.addEventListener = function(type, listener, options) {
      if (type === "DOMContentLoaded" || type === "readystatechange") {
        try {
          if (typeof listener === "function")
            listener.call(this, new Event(type));
          else
            listener.handleEvent(new Event(type));
        } catch (e) {
          console.warn("[shell-nav] DOMContentLoaded handler", e);
        }
        return;
      }
      origAdd.call(this, type, listener, options);
      cleanups.push(() => {
        try {
          this.removeEventListener(type, listener, options);
        } catch {}
      });
    };
    window.setInterval = (handler, ms, ...args) => {
      const id = origSi(handler, ms, ...args);
      intervals.push(id);
      return id;
    };
    window.setTimeout = (handler, ms, ...args) => {
      const id = origSt(handler, ms, ...args);
      timeouts.push(id);
      return id;
    };
    try {
      for (const code of codes) {
        try {
          (0, eval)(patchEffectScript(code));
        } catch (e) {
          console.warn("[shell-nav] effect script", e);
        }
      }
    } finally {
      EventTarget.prototype.addEventListener = origAdd;
    }
    return () => {
      intervals.forEach((id) => clearInterval(id));
      timeouts.forEach((id) => clearTimeout(id));
      cleanups.forEach((c) => c());
      window.setInterval = origSi;
      window.setTimeout = origSt;
    };
  }
  function refreshLazy() {
    try {
      window.PortfolioImageLazy?.refresh?.();
    } catch {}
  }
  function setSandVisible(on) {
    lotgdShellNodes().forEach((el) => {
      if (on) {
        el.removeAttribute("data-shell-hidden");
        el.style.removeProperty("visibility");
        el.style.removeProperty("pointer-events");
        el.style.removeProperty("display");
        el.style.removeProperty("opacity");
      } else {
        el.setAttribute("data-shell-hidden", "1");
        el.style.visibility = "hidden";
        el.style.pointerEvents = "none";
        el.style.display = "none";
        el.style.opacity = "0";
      }
    });
    const paintHost = document.querySelector(".pretext-sand-screen-brush-host");
    if (paintHost) {
      if (!on) {
        if (!paintHost.classList.contains("pretext-sand-screen-brush-host--disabled")) {
          paintHost.classList.add("pretext-sand-screen-brush-host--disabled");
          paintHost.dataset.shellPaintPaused = "1";
        }
      } else if (paintHost.dataset.shellPaintPaused === "1") {
        paintHost.classList.remove("pretext-sand-screen-brush-host--disabled");
        delete paintHost.dataset.shellPaintPaused;
      }
    }
    document.documentElement.classList.toggle("shell-route-projects", !on);
    if (on) {
      const power = document.getElementById("pretext-lotgd-power");
      const powered = power?.dataset.on === "1" || power?.getAttribute("aria-pressed") === "true";
      if (powered) {
        const chassis = document.getElementById("lotgd-device-chassis");
        if (chassis)
          chassis.hidden = false;
        const forest = document.getElementById("pretext-lotgd-forest");
        if (forest)
          forest.hidden = false;
      }
    } else {
      try {
        window.__pretextStopMainTrack?.();
      } catch {}
    }
  }
  function clearFallenLetterLayer() {
    const layer = document.getElementById("pretext-fallen-letter-layer");
    if (layer)
      layer.replaceChildren();
    try {
      window.pretextPruneDeadFallenBodies?.();
    } catch {}
  }
  function ensureUiBarTheme() {
    const apply = window.applyUiBarTheme;
    if (typeof apply !== "function")
      return;
    try {
      const saved = localStorage.getItem("pretext.uiBarTheme") || document.documentElement.getAttribute("data-ui-bar-theme") || "slate";
      apply(saved);
    } catch {}
  }
  async function applyMast(route, opts) {
    const mastHost = shellMast();
    let html = mastByRoute[route] || cache[route]?.mastHtml;
    if (!html && route === "projects") {
      html = mastByRoute.origin || cache.origin?.mastHtml || "";
    }
    if (!mastHost || !html)
      return;
    const animate = opts?.animate !== false;
    const prev = mastHost.querySelector(".silh-title") ? mastSurface(mastHost) : null;
    if (animate && prev) {
      await shellSilhOutro(mastHost, SILH_OUTRO_MS);
    }
    mastHost.innerHTML = html;
    pruneDuplicateChrome();
    try {
      window.pretextPruneDeadFallenBodies?.();
    } catch {}
    mastHost.querySelectorAll(".silh-title").forEach((el) => {
      el.classList.add("shell-mast-live");
    });
    const next = mastSurface(mastHost);
    next.style.opacity = "1";
    next.style.removeProperty("transition");
    refreshSilhOnMast(mastHost);
  }
  function mountPersistentEmbeds(doc) {
    if (embedsMounted)
      return;
    const host = shellEmbeds();
    if (!host)
      return;
    const runCodes = [];
    PERSIST_EMBED_SEL.forEach((sel) => {
      doc.querySelectorAll(sel).forEach((node) => {
        const clone = document.importNode(node, true);
        host.appendChild(clone);
        clone.querySelectorAll("script").forEach((sc) => {
          if (sc.getAttribute("src"))
            return;
          const code = sc.textContent || "";
          if (code.trim())
            runCodes.push(code);
          sc.remove();
        });
      });
    });
    doc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
      const href = link.getAttribute("href");
      if (!href)
        return;
      if (document.querySelector(`link[data-shell-href="${href}"]`))
        return;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      l.dataset.shellHref = href;
      document.head.appendChild(l);
    });
    if (runCodes.length) {
      const clean = runCapturedScripts(runCodes);
      window.__shellEmbedCleanup = clean;
    }
    embedsMounted = true;
  }
  function routeLeave(prev) {
    window.dispatchEvent(new CustomEvent("isp:route-leave", { detail: { route: prev } }));
    if (effectCleanup) {
      try {
        effectCleanup();
      } catch (e) {
        console.warn("[shell-nav] leave cleanup", e);
      }
      effectCleanup = null;
    }
    if (prev === "origin") {
      setSandVisible(false);
      clearFallenLetterLayer();
    }
    if (prev === "projects") {
      try {
        window.IspProjectsRuntime?.unmount?.();
      } catch {}
      delete window.__ispProjectsRuntime;
      delete window.__shellProjectsMounted;
    }
  }
  function kickPeakers() {
    try {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "r", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: ".", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: ".", bubbles: true }));
    } catch {}
  }
  async function mountOrigin(root, payload, opts) {
    await applyMast("origin", { animate: opts?.mastAnimate !== false });
    setSandVisible(true);
    ensureUiBarTheme();
    const clean = runCapturedScripts(payload.scripts);
    effectCleanup = clean;
    refreshLazy();
    window.setTimeout(refreshLazy, 400);
    window.setTimeout(kickPeakers, 80);
    window.setTimeout(kickPeakers, 400);
    if (!sandModulesLoaded) {
      sandModulesLoaded = true;
      if (!document.getElementById("pretext-sand-root")) {
        MODULE_SCRIPTS.forEach((src) => {
          loadScript(src, true).catch((e) => console.warn("[shell-nav] module", src, e));
        });
      }
    }
    window.dispatchEvent(new CustomEvent("isp:route-enter", { detail: { route: "origin", root } }));
  }
  async function mountProjects(root, payload, opts) {
    await applyMast("projects", { animate: opts?.mastAnimate !== false });
    setSandVisible(false);
    ensureUiBarTheme();
    let remotes = payload.remoteScripts || [];
    if (IS_WEBFLOW && !remotes.length) {
      delete cache.projects;
      try {
        const fresh = await loadRoute("projects");
        remotes = fresh.remoteScripts || [];
        payload = fresh;
      } catch (e) {
        console.warn("[shell-nav] re-fetch projects for remotes", e);
      }
    }
    await ensureProjectsRemoteScripts(remotes);
    const api = window.IspProjectsRuntime;
    if (api && typeof api.mount === "function") {
      try {
        api.mount(root);
        pruneDuplicateChrome();
        ensureShellChrome();
        console.info("[shell-nav] remount ok");
      } catch (e) {
        console.warn("[shell-nav] IspProjectsRuntime.mount", e);
      }
    } else if (IS_WEBFLOW) {
      console.warn("[shell-nav] IspProjectsRuntime missing after remote load — e-scale footer scripts did not remount");
      allowProjectsEntry();
      location.assign("/projects");
      return;
    }
    const clean = runCapturedScripts(payload.scripts);
    effectCleanup = clean;
    window.__shellProjectsMounted = 1;
    refreshLazy();
    window.setTimeout(refreshLazy, 400);
    window.setTimeout(refreshLazy, 1200);
    window.dispatchEvent(new CustomEvent("isp:route-enter", { detail: { route: "projects", root } }));
  }
  async function showRoute(route, opts) {
    if (busy)
      return;
    if (current === route && viewport()?.dataset.route === route) {
      markCurrentNav(route);
      return;
    }
    busy = true;
    const vp = viewport();
    if (vp)
      vp.setAttribute("aria-busy", "true");
    try {
      if (route === "projects")
        allowProjectsEntry();
      if (opts?.replaceHash)
        setHash(route, true);
      else
        setHash(route, false);
      const mastHost = shellMast();
      if (mastHost?.querySelector(".silh-title")) {
        await shellSilhOutro(mastHost, SILH_OUTRO_MS);
      }
      if (vp)
        vp.style.opacity = "1";
      routeLeave(current);
      const payload = await loadRoute(route);
      ensureStyleTag(`shell-route-style-${route}`, payload.styles);
      ensureStyleTag("shell-route-style-active", payload.styles);
      if (vp) {
        vp.innerHTML = payload.html;
        vp.dataset.route = route;
        rewriteNavLinks(vp);
        vp.style.opacity = "1";
      }
      current = route;
      markCurrentNav(route);
      document.body.dataset.shellRoute = route;
      document.body.scrollTop = 0;
      document.documentElement.scrollTop = 0;
      window.scrollTo(0, 0);
      if (vp) {
        const mastOpts = { mastAnimate: false };
        if (route === "origin")
          await mountOrigin(vp, payload, mastOpts);
        else
          await mountProjects(vp, payload, mastOpts);
      }
      window.dispatchEvent(new CustomEvent("shell:view", { detail: { route } }));
    } catch (err) {
      console.warn("[shell-nav]", err);
      if (vp) {
        vp.innerHTML = '<p class="shell-error" style="padding:2rem;font-family:monospace">Failed to load view. Is bun start running?</p>';
        vp.style.opacity = "1";
      }
    } finally {
      if (vp)
        vp.removeAttribute("aria-busy");
      busy = false;
    }
  }
  function interceptClicks() {
    document.addEventListener("click", (ev) => {
      const t = ev.target;
      if (!t || !t.closest)
        return;
      if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey)
        return;
      const onProjectsToggle = t.closest(".gui-nav-container .dropdown-toggle, .gui-nav-container .w-dropdown-toggle");
      const inDropdownList = t.closest(".gui-nav-container .dropdown-list, .gui-nav-container .w-dropdown-list");
      if (onProjectsToggle && !inDropdownList)
        return;
      let routed = t.closest("[data-shell-route]");
      if (routed === document.body || routed === document.documentElement)
        routed = null;
      if (routed?.matches(".dropdown-toggle, .w-dropdown-toggle"))
        routed = null;
      const a = t.closest("a");
      if (a?.target === "_blank")
        return;
      const href = a?.getAttribute("href") || "";
      const text = navRowLabel(a || routed || t);
      const routeAttr = routed?.getAttribute("data-shell-route") || a?.getAttribute("data-shell-route");
      let route = null;
      if (routeAttr === "projects" || routeAttr === "origin") {
        route = routeAttr;
      } else if (href === "#/projects" || href.endsWith("#/projects") || /01_identities/i.test(text) || /^brand identities$/i.test(text) || isProjectsHref(href) || isIdentitiesHref(href)) {
        route = "projects";
      } else if (href === "#/" || href === "#/origin" || text === "origin" || href === "/2026" || href === "/" || href.includes("index.html")) {
        route = "origin";
      }
      if (!route)
        return;
      ev.preventDefault();
      ev.stopPropagation();
      showRoute(route);
    }, true);
  }
  function adoptLivePage(kind) {
    ensureShellDom();
    const navHost = shellNav();
    const mastHost = shellMast();
    const vp = viewport();
    if (!navHost || !mastHost || !vp)
      return kind;
    const nav = document.querySelector(".gui-nav-container");
    const mast = document.querySelector("header.cs-mast") || document.querySelector(".cs-mast.nav-header") || document.querySelector(".nav-header");
    if (nav && !nav.closest("#shell-nav")) {
      navHost.appendChild(nav);
      rewriteNavLinks(navHost);
      chromeNavReady = true;
    }
    const content = [];
    if (kind === "projects") {
      const page = document.querySelector(".cs-page") || document.querySelector("#id-page, section.id-page, .id-page") || document.querySelector(".id-stack");
      const index = document.querySelector("header.id-index, .id-index");
      if (page && !page.closest("#shell-viewport")) {
        content.push(page);
      } else {
        if (index && !index.closest("#shell-viewport") && !page?.contains(index))
          content.push(index);
        if (page && page !== index && !page.closest("#shell-viewport"))
          content.push(page);
      }
      document.querySelectorAll("body > .cs-page, body > #id-page, body > .id-page, body > .id-stack, body > .id-index").forEach((el) => {
        if (!content.includes(el) && !el.closest("#shell-viewport"))
          content.push(el);
      });
    } else if (mast) {
      let el = mast.nextElementSibling;
      while (el) {
        const next = el.nextElementSibling;
        if (!isBodyHost(el) && !el.classList.contains("gui-nav-container") && el !== mast) {
          content.push(el);
        }
        el = next;
      }
    }
    if (mast && !mast.closest("#shell-mast")) {
      mastByRoute[kind] = mast.outerHTML;
      mastHost.appendChild(mast);
    }
    if (vp.childElementCount === 0 && content.length) {
      content.forEach((el) => vp.appendChild(el));
    }
    vp.dataset.route = kind;
    rewriteNavLinks(vp);
    document.body.dataset.shellRoute = kind;
    current = kind;
    ensureShellChrome();
    markCurrentNav(kind);
    sandModulesLoaded = true;
    embedsMounted = true;
    webflowLoaded = !!window.jQuery || !!document.querySelector('script[src*="jquery"]');
    setSandVisible(kind === "origin");
    ensureUiBarTheme();
    if (mastHost.querySelector(".silh-title")) {
      mastHost.querySelectorAll(".silh-title").forEach((el) => {
        el.classList.add("shell-mast-live");
      });
      window.setTimeout(() => shellBindSilhTitles(mastHost), 0);
      window.setTimeout(() => shellBindSilhTitles(mastHost), 400);
    }
    if (kind === "origin")
      markSilhIntroWindow(2000);
    window.setTimeout(() => settleNavChrome(), 400);
    window.setTimeout(() => settleNavChrome(), 900);
    window.setTimeout(() => settleOriginChrome(), 2700);
    return kind;
  }
  async function bootChrome() {
    const projectsDoc = await fetchPage(PROJECTS_URL);
    let origin;
    try {
      origin = await fetchPage(INDEX_URL);
      indexDoc = origin;
    } catch {
      origin = projectsDoc;
    }
    const live = pageKind();
    if (live === "shell") {
      mountPersistentEmbeds(origin);
    }
    const pMast = extractChrome(projectsDoc).mast;
    const oMast = extractChrome(origin).mast;
    if (pMast)
      mastByRoute.projects = pMast.outerHTML;
    if (oMast)
      mastByRoute.origin = oMast.outerHTML;
    if (live === "shell") {
      const { nav } = extractChrome(projectsDoc);
      const navHost = shellNav();
      if (nav && navHost) {
        navHost.replaceChildren(document.importNode(nav, true));
        rewriteNavLinks(navHost);
        chromeNavReady = true;
      }
      const mastHost = shellMast();
      const startMast = oMast || pMast;
      if (startMast && mastHost) {
        mastHost.replaceChildren(document.importNode(startMast, true));
      }
    } else {
      const navHost = shellNav();
      if (navHost?.querySelector(".gui-nav-container")) {
        rewriteNavLinks(navHost);
        chromeNavReady = true;
      } else {
        const { nav } = extractChrome(projectsDoc);
        if (nav && navHost) {
          navHost.replaceChildren(document.importNode(nav, true));
          rewriteNavLinks(navHost);
          chromeNavReady = true;
          revealNavRows(navHost);
        }
      }
    }
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200));
    idle(() => {
      loadRoute("origin").catch(() => {});
      loadRoute("projects").catch(() => {});
    });
  }
  function loadParityScripts() {
    if (IS_WEBFLOW)
      return;
    PARITY_SCRIPTS.forEach((src) => {
      if (document.querySelector(`script[src*="${src.replace(/^\//, "")}"]`))
        return;
      loadScript(src, false).catch(() => {});
    });
  }
  async function bootWebflow() {
    if (webflowLoaded)
      return;
    await loadScriptChain(WEBFLOW_SCRIPTS);
    webflowLoaded = true;
  }
  async function boot() {
    if (booting)
      return;
    booting = true;
    try {
      if (redirectDeniedProjects())
        return;
      ensureShellDom();
      ensureNavBulletColumnStyle();
      if (!window.__shellNavListeners) {
        window.__shellNavListeners = 1;
        interceptClicks();
        window.addEventListener("hashchange", () => {
          const next = routeFromHash();
          if (next === "projects" && !projectsEntryAllowed()) {
            showRoute("origin", { replaceHash: true });
            return;
          }
          showRoute(next, { replaceHash: true });
        });
        window.addEventListener("popstate", () => {
          const next = routeFromHash();
          if (next === "projects" && !projectsEntryAllowed()) {
            showRoute("origin", { replaceHash: true });
            return;
          }
          showRoute(next, { replaceHash: true });
        });
      }
      const live = pageKind();
      if (live === "origin" || live === "projects") {
        adoptLivePage(live);
        await bootChrome();
        const wanted = routeFromLocation();
        const path = pathNorm();
        const pathProjects = path === "/projects" || path.endsWith("/projects.html");
        const pathOrigin = path === "/2026" || path === "/" || path.endsWith("/index.html");
        const initial = pathProjects ? "projects" : pathOrigin ? "origin" : location.hash === "#/projects" || location.hash.startsWith("#/projects/") ? "projects" : wanted;
        setHash(initial, true);
        if (initial !== current) {
          current = null;
          await showRoute(initial, { replaceHash: true });
        } else {
          markCurrentNav(initial);
        }
        return;
      }
      await bootChrome();
      loadParityScripts();
      await bootWebflow();
      const initial = routeFromLocation();
      if (!IS_WEBFLOW && (!location.hash || location.hash === "#"))
        setHash(initial, true);
      else if (IS_WEBFLOW)
        setHash(initial, true);
      current = null;
      await showRoute(initial, { replaceHash: true });
    } finally {
      booting = false;
    }
  }
  function start() {
    ensureNavBulletColumnStyle();
    boot().catch((e) => console.warn("[shell-nav] boot", e));
  }
  function recoverIfWiped() {
    ensureNavBulletColumnStyle();
    if (document.querySelector(".gui-nav-container") || shellMast()?.querySelector(".silh-title")) {
      chromeNavReady = !!document.querySelector(".gui-nav-container");
      settleNavChrome();
      if (!silhIntroInFlight())
        settleOriginChrome();
      if (shellReady() && chromeNavReady)
        return;
    }
    if (shellReady() && chromeNavReady) {
      settleNavChrome();
      if (!silhIntroInFlight())
        settleOriginChrome();
      return;
    }
    window.__shellNavPreview = 1;
    start();
  }
  ensureNavBulletColumnStyle();
  markSilhIntroWindow(2000);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
  [50, 200, 600, 1200, 2800].forEach((ms) => window.setTimeout(recoverIfWiped, ms));
})();
