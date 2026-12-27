"use strict";
/* Tab Wrider shared pure logic — unit-testable in Node, loaded in page. */
(function (root) {
  const SERVICES = {
    grok:    { id: "grok",    name: "Grok",    home: "https://grok.com/",                 prefill: "https://grok.com/?q=" },
    chatgpt: { id: "chatgpt", name: "ChatGPT", home: "https://chatgpt.com/",              prefill: "https://chatgpt.com/?q=" },
    claude:  { id: "claude",  name: "Claude",  home: "https://claude.ai/new",             prefill: "https://claude.ai/new?q=" },
    gemini:  { id: "gemini",  name: "Gemini",  home: "https://gemini.google.com/app",     prefill: null }
  };
  const DEFAULTS = {
    mode: "dashboard",
    boards: [{ name: "Home", url: "" }],
    activeBoard: 0,
    services: ["grok", "chatgpt", "claude", "gemini"],
    defaultService: "grok",
    /* Starter shortcuts for fresh installs only (saved shortcuts are never replaced).
       Ordered from Similarweb's worldwide top-visited sites, November 2026:
       YouTube #2, ChatGPT #5, X #6, Wikipedia #11.
       Six starter chips fit on one desktop row, and an even count pairs up in two
       columns on phones (seven left wrider.dev alone on its own row).
       Gmail is Fred's requested everyday shortcut (Similarweb counts it under google.com).
       wrider.dev is always last. */
    links: [
      { name: "YouTube", url: "https://www.youtube.com/" },
      { name: "Gmail", url: "https://mail.google.com/" },
      { name: "ChatGPT", url: "https://chatgpt.com/" },
      { name: "X", url: "https://x.com/" },
      { name: "Wikipedia", url: "https://www.wikipedia.org/" },
      { name: "wrider.dev", url: "https://wrider.dev/" }
    ],
    /* Redirect mode: navigate with chrome.tabs.update so Chrome keeps the cursor
       in the address bar (same approach as the classic New Tab Redirect option
       "Always update tab, not redirect"). Off = page redirect (location.replace). */
    focusOmniboxOnRedirect: false,
    shortcutSort: "manual", /* "manual" | "most-used" (frecency) */
    linkStats: {},          /* normalized URL -> { count, last } local clicks only */
    savedPrompts: [],
    recentChats: []
  };
  const NON_WEB_SCHEMES = new Set(["javascript", "data", "file", "about", "chrome", "chrome-extension", "edge",
    "brave", "blob", "filesystem", "view-source", "mailto", "tel", "ftp", "ws", "wss", "intent", "moz-extension"]);
  function normalizeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    /* Only web addresses: an explicit non-http(s) scheme (javascript:, data:, file:,
       chrome:) is rejected instead of being prefixed into a bogus http:// URL. */
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u);
    if (scheme && !/^https?$/i.test(scheme[1])) {
      /* "host:port" (homarr.local:7575, javascript-free single-label hosts like nas:5000) is fine;
         a known non-web scheme is not, even when followed by digits (javascript:1). */
      const hostPort = /^[^/:]+:\d+(\/|$)/.test(u) && !NON_WEB_SCHEMES.has(scheme[1].toLowerCase());
      if (!hostPort) return "";
    }
    if (!/^https?:\/\//i.test(u)) u = "http://" + u;
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
      if (!parsed.hostname) return "";
      return parsed.href;
    } catch { return ""; }
  }
  /* True only for absolute http(s) URLs — used before any location navigation. */
  function isWebUrl(u) {
    try { const p = new URL(String(u || "")); return (p.protocol === "http:" || p.protocol === "https:") && !!p.hostname; }
    catch { return false; }
  }
  function activeBoardUrl(s) {
    const b = (s.boards || [])[s.activeBoard || 0];
    return b ? normalizeUrl(b.url) : "";
  }
  /* Decide what a fresh new tab does. Never flashes dashboard in redirect mode. */
  function decideLaunch(s, forceDashboard) {
    if (forceDashboard) return { action: "dashboard" };
    const url = activeBoardUrl(s);
    if (s.mode === "redirect" && url) return { action: "probe", url };
    return { action: "dashboard" };
  }
  /* How an automatic new-tab redirect navigates.
     "tab-update": chrome.tabs.update(tabId, { url }) — a browser-side navigation.
       Verified in Chrome 157: the address bar keeps focus and typed text replaces
       the URL, for http and https boards, even after the reachability probe delay.
     "location-replace": location.replace(url) — a page navigation; the destination
       page receives focus (verified: typed text went into the page).
     chrome.tabs.update / getCurrent need no permission beyond what is declared. */
  function redirectNavigation(s) {
    return s && s.focusOmniboxOnRedirect === true ? "tab-update" : "location-replace";
  }
  /* Probe result -> next step. Opaque (no-cors) response counts as reachable. */
  function probeOutcome(ok) { return ok ? "redirect" : "fallback"; }
  function buildPromptLaunch(serviceId, prompt) {
    const svc = SERVICES[serviceId];
    if (!svc) return null;
    const p = String(prompt || "").trim();
    if (svc.prefill && p) return { url: svc.prefill + encodeURIComponent(p), clipboard: false, service: svc };
    return { url: svc.home, clipboard: !!p, service: svc };
  }
  function addRecentChat(list, entry, cap = 50) {
    const next = [entry, ...(list || [])];
    return next.slice(0, cap);
  }
  /* Saved prompts: {{blank}} placeholders; slash recall matches by name prefix. */
  function promptBlanks(template) {
    const out = []; const re = /\{\{([^}]*)\}\}/g; let m;
    while ((m = re.exec(template || ""))) out.push({ label: m[1] || "blank", index: m.index, length: m[0].length });
    return out;
  }
  function fillPrompt(template, values) {
    let i = 0;
    return String(template || "").replace(/\{\{[^}]*\}\}/g, () => values[i++] ?? "");
  }
  function matchSavedPrompts(prompts, query) {
    const q = String(query || "").replace(/^\//, "").toLowerCase();
    return (prompts || []).filter(p => p.name.toLowerCase().startsWith(q));
  }
  function searchUrl(q) {
    q = String(q || "").trim();
    if (/^https?:\/\//i.test(q) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q)) return normalizeUrl(q);
    return "https://www.google.com/search?q=" + encodeURIComponent(q);
  }
  /* Popup -> dashboard deep links. ?dashboard bypasses redirect once (that tab
     only); ?settings also opens the settings overlay; ?board=N probes board N. */
  function parseLaunchParams(search) {
    const q = new URLSearchParams(String(search || "").replace(/^\?/, ""));
    const board = q.has("board") ? Number(q.get("board")) : null;
    return {
      forceDashboard: q.has("dashboard") || q.has("settings"),
      openSettings: q.has("settings"),
      board: Number.isInteger(board) && board >= 0 ? board : null
    };
  }
  function dashboardPath(openSettings) {
    return "newtab.html?dashboard=1" + (openSettings ? "&settings=1" : "");
  }
  function toggleRedirectMode(s) {
    return (s && s.mode) === "redirect" ? "dashboard" : "redirect";
  }
  /* Shortcuts: editable name+URL list. Sanitizing drops blank/invalid rows,
     trims names (hostname fallback), caps the list. */
  function sanitizeShortcuts(links, cap = 24) {
    const out = [];
    for (const l of links || []) {
      const url = normalizeUrl(l && l.url);
      if (!url) continue;
      let name = String((l && l.name) || "").trim();
      if (!name) { try { name = new URL(url).hostname.replace(/^www\./, ""); } catch { name = url; } }
      out.push({ name, url });
      if (out.length >= cap) break;
    }
    return out;
  }
  function moveShortcut(links, index, dir) {
    const next = [...(links || [])];
    const j = index + dir;
    if (index < 0 || index >= next.length || j < 0 || j >= next.length) return next;
    [next[index], next[j]] = [next[j], next[index]];
    return next;
  }
  /* Favicon straight from the site origin — an <img> load needs no extra
     permission (unlike chrome://favicon, which needs "favicon"). */
  function faviconUrl(url) {
    const list = faviconCandidates(url);
    return list.length ? list[0] : "";
  }
  /* Some sites have no /favicon.ico (wrider.dev ships /favicon.svg) or serve an
     .ico Chrome cannot decode / blocks cross-site (Keepa, Gmail). Try the common
     fallbacks in order before showing the letter tile. */
  function faviconCandidates(url) {
    const u = normalizeUrl(url);
    if (!u) return [];
    try {
      const origin = new URL(u).origin;
      return ["/favicon.ico", "/favicon.svg", "/favicon.png", "/apple-touch-icon.png"].map(p => origin + p);
    } catch { return []; }
  }
  function shortcutLetter(name, url) {
    const src = String(name || "").trim() || (() => { try { return new URL(normalizeUrl(url)).hostname; } catch { return "?"; } })();
    return (src.replace(/^www\./i, "")[0] || "?").toUpperCase();
  }
  /* Frecency from Tab Wrider clicks only (no history permission):
     count decayed with a 14-day half-life since last click. */
  function recordShortcutClick(stats, url, now = Date.now()) {
    const key = normalizeUrl(url);
    const next = { ...(stats || {}) };
    if (!key) return next;
    const prev = next[key] || { count: 0, last: 0 };
    next[key] = { count: prev.count + 1, last: now };
    return next;
  }
  function frecencyScore(stat, now = Date.now()) {
    if (!stat || !stat.count) return 0;
    const ageDays = Math.max(0, (now - (stat.last || 0)) / 86400000);
    return stat.count * Math.pow(0.5, ageDays / 14);
  }
  function sortShortcuts(links, stats, mode, now = Date.now()) {
    const list = [...(links || [])];
    if (mode !== "most-used") return list;
    return list
      .map((l, i) => ({ l, i, score: frecencyScore((stats || {})[normalizeUrl(l.url)], now) }))
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .map(x => x.l);
  }
  /* Widgets: no alerts -> no dead-space cards; family shrinks to a strip. */
  function widgetState(alerts) {
    const hasDeal = Array.isArray(alerts) && alerts.length > 0;
    return { showDeal: hasDeal, showFamilyCard: hasDeal, showFamilyStrip: !hasDeal };
  }
  /* Coerce stored settings into a safe shape so corrupt/partial storage can never
     blank the new-tab page (e.g. boards stored as a string). */
  function normalizeState(raw) {
    const s = { ...structuredClone(DEFAULTS), ...(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) };
    s.mode = s.mode === "redirect" ? "redirect" : "dashboard";
    const boards = Array.isArray(s.boards) ? s.boards.filter(b => b && typeof b === "object")
      .map((b, i) => ({ name: String(b.name ?? "").trim() || "Board " + (i + 1), url: String(b.url ?? "") })) : [];
    s.boards = boards.length ? boards : structuredClone(DEFAULTS.boards);
    s.activeBoard = Number.isInteger(s.activeBoard) && s.activeBoard >= 0 && s.activeBoard < s.boards.length ? s.activeBoard : 0;
    const ids = Object.keys(SERVICES);
    s.services = Array.isArray(s.services) ? [...new Set(s.services.filter(id => ids.includes(id)))] : [...DEFAULTS.services];
    if (!s.services.length) s.services = [...DEFAULTS.services];
    if (!ids.includes(s.defaultService)) s.defaultService = s.services[0];
    if (!Array.isArray(s.links)) s.links = structuredClone(DEFAULTS.links);
    else s.links = s.links.filter(l => l && typeof l === "object").map(l => ({ name: String(l.name ?? ""), url: String(l.url ?? "") }));
    s.linkStats = s.linkStats && typeof s.linkStats === "object" && !Array.isArray(s.linkStats) ? s.linkStats : {};
    if (!["manual", "most-used"].includes(s.shortcutSort)) s.shortcutSort = "manual";
    s.focusOmniboxOnRedirect = s.focusOmniboxOnRedirect === true;
    s.savedPrompts = Array.isArray(s.savedPrompts)
      ? s.savedPrompts.filter(p => p && typeof p === "object" && typeof p.name === "string").map(p => ({ name: p.name, template: String(p.template ?? "") })) : [];
    s.recentChats = Array.isArray(s.recentChats)
      ? s.recentChats.filter(r => r && typeof r === "object").map(r => ({ ...r, snippet: String(r.snippet ?? ""), url: String(r.url ?? "") })).slice(0, 50) : [];
    return s;
  }
  /* Remove a board; keeps at least one board and keeps activeBoard pointing at the same board. */
  function removeBoard(boards, activeBoard, index) {
    const list = [...(boards || [])];
    if (list.length <= 1 || index < 0 || index >= list.length) return { boards: list, activeBoard };
    list.splice(index, 1);
    let active = Number.isInteger(activeBoard) ? activeBoard : 0;
    if (index < active) active -= 1;
    if (active >= list.length) active = list.length - 1;
    if (active < 0) active = 0;
    return { boards: list, activeBoard: active };
  }
  /* Board rows from Settings: trim names, normalize URLs, drop extra blank rows, keep one. */
  function sanitizeBoards(boards) {
    const out = [];
    for (const b of boards || []) {
      const raw = String((b && b.url) || "").trim();
      const url = raw ? normalizeUrl(raw) : "";
      const name = String((b && b.name) || "").trim();
      if (raw && !url) { out.push({ name: name || "Board " + (out.length + 1), url: raw, invalid: true }); continue; }
      out.push({ name: name || "Board " + (out.length + 1), url: url || "" });
    }
    const kept = out.filter((b, i) => b.url || b.name !== "Board " + (i + 1) || out.length === 1 || i === 0);
    const clean = (kept.length ? kept : [{ name: "Home", url: "" }]).map(({ invalid, ...b }) => b);
    return { boards: clean, invalid: out.filter(b => b.invalid).map(b => b.url) };
  }

  const api = { SERVICES, DEFAULTS, normalizeUrl, isWebUrl, normalizeState, removeBoard, sanitizeBoards, faviconCandidates, activeBoardUrl, decideLaunch, probeOutcome, redirectNavigation, buildPromptLaunch, addRecentChat, promptBlanks, fillPrompt, matchSavedPrompts, searchUrl, parseLaunchParams, dashboardPath, toggleRedirectMode, sanitizeShortcuts, moveShortcut, faviconUrl, shortcutLetter, recordShortcutClick, frecencyScore, sortShortcuts, widgetState };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TabWrider = api;
})(typeof self !== "undefined" ? self : this);
