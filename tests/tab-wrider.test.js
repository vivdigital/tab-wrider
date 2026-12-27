"use strict";
const test = require("node:test"); const assert = require("node:assert");
const TW = require("../shared.js");

test("redirect decision: no dashboard flash in redirect mode", () => {
  const s = { mode: "redirect", boards: [{ name: "Home", url: "homarr.local:7575" }], activeBoard: 0 };
  assert.deepEqual(TW.decideLaunch(s, false), { action: "probe", url: "http://homarr.local:7575/" });
  assert.deepEqual(TW.decideLaunch(s, true), { action: "dashboard" });
  assert.deepEqual(TW.decideLaunch({ ...s, mode: "dashboard" }, false), { action: "dashboard" });
  assert.deepEqual(TW.decideLaunch({ mode: "redirect", boards: [{ name: "H", url: "" }], activeBoard: 0 }, false), { action: "dashboard" });
});
test("probe outcome", () => { assert.equal(TW.probeOutcome(true), "redirect"); assert.equal(TW.probeOutcome(false), "fallback"); });
test("prompt launch prefill vs clipboard", () => {
  assert.equal(TW.buildPromptLaunch("chatgpt", "hi there").url, "https://chatgpt.com/?q=hi%20there");
  assert.equal(TW.buildPromptLaunch("claude", "a&b").url, "https://claude.ai/new?q=a%26b");
  const g = TW.buildPromptLaunch("gemini", "hello");
  assert.equal(g.clipboard, true); assert.equal(g.url, "https://gemini.google.com/app");
  assert.equal(TW.buildPromptLaunch("grok", "").clipboard, false);
  assert.equal(TW.buildPromptLaunch("nope", "x"), null);
});
test("recent chats cap 50 eviction", () => {
  let list = [];
  for (let i = 0; i < 60; i++) list = TW.addRecentChat(list, { service: "grok", snippet: "s" + i });
  assert.equal(list.length, 50); assert.equal(list[0].snippet, "s59"); assert.equal(list[49].snippet, "s10");
});
test("saved prompt blanks and slash recall", () => {
  const t = "Summarize {{topic}} for {{audience}}";
  assert.equal(TW.promptBlanks(t).length, 2);
  assert.equal(TW.fillPrompt(t, ["AI", "kids"]), "Summarize AI for kids");
  const prompts = [{ name: "summarize", template: t }, { name: "code", template: "x" }];
  assert.deepEqual(TW.matchSavedPrompts(prompts, "/su").map(p => p.name), ["summarize"]);
});
test("search vs URL", () => {
  assert.equal(TW.searchUrl("example.com/page"), "http://example.com/page");
  assert.match(TW.searchUrl("hello world"), /google\.com\/search\?q=hello%20world/);
});
test("manifest minimal permissions", () => {
  const m = require("../manifest.json");
  assert.deepEqual(m.permissions.sort(), ["clipboardWrite", "storage"]);
  assert.equal(m.chrome_url_overrides.newtab, "newtab.html");
  assert.ok(!/chatgpt|claude|gemini|grok/i.test(m.description));
});
test("popup deep links: dashboard bypass, settings, board", () => {
  assert.deepEqual(TW.parseLaunchParams("?dashboard=1"), { forceDashboard: true, openSettings: false, board: null });
  assert.deepEqual(TW.parseLaunchParams("?dashboard=1&settings=1"), { forceDashboard: true, openSettings: true, board: null });
  assert.deepEqual(TW.parseLaunchParams("?board=2"), { forceDashboard: false, openSettings: false, board: 2 });
  assert.deepEqual(TW.parseLaunchParams(""), { forceDashboard: false, openSettings: false, board: null });
  assert.equal(TW.parseLaunchParams("?board=-1").board, null);
  assert.equal(TW.dashboardPath(false), "newtab.html?dashboard=1");
  assert.equal(TW.dashboardPath(true), "newtab.html?dashboard=1&settings=1");
  /* bypass wins even in redirect mode, that tab only */
  const s = { mode: "redirect", boards: [{ name: "Home", url: "homarr.local" }], activeBoard: 0 };
  assert.equal(TW.decideLaunch(s, TW.parseLaunchParams("?dashboard=1").forceDashboard).action, "dashboard");
});
test("redirect toggle", () => {
  assert.equal(TW.toggleRedirectMode({ mode: "redirect" }), "dashboard");
  assert.equal(TW.toggleRedirectMode({ mode: "dashboard" }), "redirect");
  assert.equal(TW.toggleRedirectMode({}), "redirect");
});
test("manifest action popup + version", () => {
  const m = require("../manifest.json");
  assert.equal(m.action.default_popup, "popup.html");
  assert.equal(m.version, "1.1.4");
});
test("settings is an overlay, not below-fold section", () => {
  const html = require("node:fs").readFileSync(__dirname + "/../newtab.html", "utf8");
  assert.match(html, /id="settingsOverlay"/);
  assert.match(html, /role="dialog" aria-modal="true"/);
  assert.ok(html.indexOf('id="settings"') > html.indexOf("</main>"), "settings outside main flow");
});

test("1.0.2: Go button, single-line prompt, no page footer", () => {
  const fs = require("node:fs");
  const html = fs.readFileSync(__dirname + "/../newtab.html", "utf8");
  const js = fs.readFileSync(__dirname + "/../newtab.js", "utf8");
  assert.match(html, /<button id="searchGo" type="submit" class="primary">Go<\/button>/);
  assert.match(html, /<textarea id="promptInput" rows="1"/);
  assert.ok(!html.includes("<footer"), "own footer removed; bottom bar is Chrome's");
  assert.match(html, /Show footer on New Tab page/, "Chrome-footer hide hint in Settings");
  assert.match(js, /function growPrompt\(\)/, "prompt auto-grows from one line");
});

test("1.1.0 shortcut defaults for new users", () => {
  assert.deepEqual(TW.DEFAULTS.links.map(l => l.name), ["YouTube", "Gmail", "ChatGPT", "X", "Wikipedia", "wrider.dev"]);
  assert.equal(TW.DEFAULTS.shortcutSort, "manual");
  assert.deepEqual(TW.DEFAULTS.linkStats, {});
});
test("sanitize shortcuts: drop blank/invalid, name fallback, cap", () => {
  const out = TW.sanitizeShortcuts([
    { name: "  Docs ", url: "example.com/docs" }, { name: "Blank", url: "" },
    { name: "", url: "https://www.news.site/x" }, null, { name: "Bad", url: "http://" }
  ]);
  assert.deepEqual(out, [
    { name: "Docs", url: "http://example.com/docs" },
    { name: "news.site", url: "https://www.news.site/x" }
  ]);
  const many = Array.from({ length: 30 }, (_, i) => ({ name: "s" + i, url: "https://s" + i + ".example" }));
  assert.equal(TW.sanitizeShortcuts(many).length, 24);
});
test("move shortcut reorder bounds", () => {
  const l = [{ name: "a" }, { name: "b" }, { name: "c" }];
  assert.deepEqual(TW.moveShortcut(l, 1, -1).map(x => x.name), ["b", "a", "c"]);
  assert.deepEqual(TW.moveShortcut(l, 1, 1).map(x => x.name), ["a", "c", "b"]);
  assert.deepEqual(TW.moveShortcut(l, 0, -1).map(x => x.name), ["a", "b", "c"]);
  assert.deepEqual(TW.moveShortcut(l, 2, 1).map(x => x.name), ["a", "b", "c"]);
  assert.deepEqual(l.map(x => x.name), ["a", "b", "c"], "original untouched");
});
test("favicon URL + letter fallback", () => {
  assert.equal(TW.faviconUrl("https://github.com/vivdigital"), "https://github.com/favicon.ico");
  assert.equal(TW.faviconUrl("homarr.local:7575/board"), "http://homarr.local:7575/favicon.ico");
  assert.equal(TW.faviconUrl(""), "");
  assert.equal(TW.shortcutLetter("keepa", "https://keepa.com"), "K");
  assert.equal(TW.shortcutLetter("", "https://www.youtube.com"), "Y");
});
test("frecency: record, decay, most-used sort, manual untouched", () => {
  const now = 1766700000000, day = 86400000;
  let stats = {};
  stats = TW.recordShortcutClick(stats, "http://a.example/", now);
  stats = TW.recordShortcutClick(stats, "a.example", now);
  assert.deepEqual(stats["http://a.example/"], { count: 2, last: now });
  assert.ok(TW.frecencyScore({ count: 4, last: now - 28 * day }, now) < TW.frecencyScore({ count: 2, last: now }, now),
    "recent beats stale volume");
  const links = [
    { name: "Stale", url: "https://stale.example" },
    { name: "Fresh", url: "https://fresh.example" },
    { name: "Never", url: "https://never.example" }
  ];
  const st = { "https://stale.example/": { count: 4, last: now - 28 * day },
               "https://fresh.example/": { count: 2, last: now } };
  assert.deepEqual(TW.sortShortcuts(links, st, "most-used", now).map(l => l.name), ["Fresh", "Stale", "Never"]);
  assert.deepEqual(TW.sortShortcuts(links, st, "manual", now).map(l => l.name), ["Stale", "Fresh", "Never"]);
  assert.deepEqual(TW.sortShortcuts(links, {}, "most-used", now).map(l => l.name), ["Stale", "Fresh", "Never"], "ties keep manual order");
});
test("empty widgets collapse to family strip", () => {
  assert.deepEqual(TW.widgetState([]), { showDeal: false, showFamilyCard: false, showFamilyStrip: true });
  assert.deepEqual(TW.widgetState(undefined), { showDeal: false, showFamilyCard: false, showFamilyStrip: true });
  assert.deepEqual(TW.widgetState([{ title: "x" }]), { showDeal: true, showFamilyCard: true, showFamilyStrip: false });
});
test("1.1.0 settings shortcut editor + widget ids in HTML/JS", () => {
  const fs = require("node:fs");
  const html = fs.readFileSync(__dirname + "/../newtab.html", "utf8");
  const js = fs.readFileSync(__dirname + "/../newtab.js", "utf8");
  for (const id of ["shortcutRows", "addShortcut", "shortcutSortSel", "widgetGrid", "dealCard", "familyCard", "familyStrip"])
    assert.ok(html.includes(`id="${id}"`), id + " in html");
  assert.match(html, /Most used first/);
  assert.match(js, /TW\.favicon(Url|Candidates)/, "favicon per chip");
  assert.match(js, /favFallback/, "letter tile fallback");
  assert.match(js, /recordShortcutClick/, "local click tracking");
  assert.ok(!/history/.test(JSON.stringify(require("../manifest.json").permissions)), "no history permission");
});
