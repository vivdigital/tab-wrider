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
    links: [
      { name: "GitHub", url: "https://github.com/vivdigital" },
      { name: "wrider.dev", url: "https://wrider.dev" }, { name: "Gmail", url: "https://mail.google.com" },
      { name: "YouTube", url: "https://youtube.com" }, { name: "Keepa", url: "https://keepa.com" }
    ],
    shortcutSort: "manual", /* "manual" | "most-used" (frecency) */
    linkStats: {},          /* normalized URL -> { count, last } local clicks only */
    savedPrompts: [],
    recentChats: []
  };
  function normalizeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "";
    if (!/^https?:\/\//i.test(u)) u = "http://" + u;
    try { return new URL(u).href; } catch { return ""; }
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
    const u = normalizeUrl(url);
    if (!u) return "";
    try { return new URL(u).origin + "/favicon.ico"; } catch { return ""; }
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
  const api = { SERVICES, DEFAULTS, normalizeUrl, activeBoardUrl, decideLaunch, probeOutcome, buildPromptLaunch, addRecentChat, promptBlanks, fillPrompt, matchSavedPrompts, searchUrl, parseLaunchParams, dashboardPath, toggleRedirectMode, sanitizeShortcuts, moveShortcut, faviconUrl, shortcutLetter, recordShortcutClick, frecencyScore, sortShortcuts, widgetState };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TabWrider = api;
})(typeof self !== "undefined" ? self : this);
