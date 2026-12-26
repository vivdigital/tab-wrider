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
  assert.equal(m.version, "1.0.2");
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
