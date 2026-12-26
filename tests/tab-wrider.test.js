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
