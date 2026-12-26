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
      { name: "Homarr", url: "" }, { name: "GitHub", url: "https://github.com/vivdigital" },
      { name: "wrider.dev", url: "https://wrider.dev" }, { name: "Gmail", url: "https://mail.google.com" },
      { name: "YouTube", url: "https://youtube.com" }, { name: "Keepa", url: "https://keepa.com" }
    ],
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
  const api = { SERVICES, DEFAULTS, normalizeUrl, activeBoardUrl, decideLaunch, probeOutcome, buildPromptLaunch, addRecentChat, promptBlanks, fillPrompt, matchSavedPrompts, searchUrl, parseLaunchParams, dashboardPath, toggleRedirectMode };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TabWrider = api;
})(typeof self !== "undefined" ? self : this);
