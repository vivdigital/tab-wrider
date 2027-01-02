"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const TW = require("../shared.js");
const tick = () => new Promise(resolve => setImmediate(resolve));

function element(tag = "div") {
  const e = {
    tag, children: [], style: {}, dataset: {}, value: "", hidden: false, textContent: "", listeners: {}, files: null,
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener(t, fn) { (e.listeners[t] ||= []).push(fn); },
    append(...items) { for (const i of items) { i.parentNode = e; e.children.push(i); } },
    appendChild(i) { e.append(i); return i; },
    remove() {}, setAttribute(k, v) { (e.attrs ||= {})[k] = v; }, focus() { e.focused = true; }, click() { e.clicked = true; },
    querySelector() { return element(); }, querySelectorAll() { return []; }
  };
  Object.defineProperty(e, "innerHTML", { get() { return ""; }, set() { e.children = []; } });
  return e;
}

async function open(options = {}) {
  const html = read("newtab.html");
  const els = new Map();
  for (const m of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const e = element();
    e.hidden = /\bhidden\b/.test(m[0]);
    els.set(m[1], e);
  }
  const storage = structuredClone(options.storage || {});
  const navigations = [], updates = [], docListeners = {};
  const location = { search: options.search || "", replace(url) { navigations.push(["replace", url]); }, set href(url) { navigations.push(["href", url]); } };
  const chrome = {
    runtime: { getURL: p => "chrome-extension://test" + (p.startsWith("/") ? p : "/" + p) },
    storage: {
      local: {
        async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in storage).map(k => [k, structuredClone(storage[k])])); },
        async set(v) { Object.assign(storage, structuredClone(v)); }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      async getCurrent() { return { id: 7 }; },
      async update(id, props) { updates.push([id, props.url]); },
      async create() {}
    }
  };
  const context = {
    chrome, location, URL, URLSearchParams, structuredClone, AbortController, console, Blob: function () {},
    performance: { getEntriesByType: () => [{ type: options.navType || "navigate" }] },
    document: {
      getElementById(id) { if (!els.has(id)) throw new Error("Missing element " + id); return els.get(id); },
      createElement: element,
      addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
      body: element("body")
    },
    navigator: { clipboard: { async writeText() {} } },
    setTimeout(fn) { return 1; }, clearTimeout() {}, setInterval() {},
    async fetch() { return { type: "opaque" }; }
  };
  vm.createContext(context); context.window = context; context.self = context;
  vm.runInContext(read("shared.js"), context);
  vm.runInContext(read("newtab.js"), context);
  for (let i = 0; i < 5; i++) await tick();
  const el = id => els.get(id);
  return {
    el, storage, navigations, updates, html,
    async key(init) { for (const fn of docListeners.keydown || []) fn({ preventDefault() {}, ...init }); for (let i = 0; i < 3; i++) await tick(); },
    async search(q) { el("searchInput").value = q; el("searchForm").onsubmit({ preventDefault() {} }); await tick(); }
  };
}

const boards = [{ name: "Home", url: "http://home.example/" }];

test("start-page mode opens the start page with a tab update by default, so the cursor stays in the address bar", async () => {
  const p = await open({ storage: { tabWrider: { mode: "redirect", boards } } });
  assert.deepEqual(p.updates, [[7, "http://home.example/"]]);
  assert.deepEqual(p.navigations, []);
});

test("turning the cursor option off (saved in 1.2.0) uses the page redirect", async () => {
  const p = await open({ storage: { tabWrider: { mode: "redirect", boards, focusOmniboxOnRedirect: false, focusOmniboxChoice120: true } } });
  assert.deepEqual(p.updates, []);
  assert.deepEqual(p.navigations, [["replace", "http://home.example/"]]);
});

test("Back from the start page shows the dashboard instead of bouncing back to the start page", async () => {
  const p = await open({ storage: { tabWrider: { mode: "redirect", boards } }, navType: "back_forward" });
  assert.deepEqual(p.updates, []);
  assert.deepEqual(p.navigations, []);
  assert.equal(p.el("dashboard").hidden, false);
});

test("dashboard puts the cursor in the Search or type a URL box", async () => {
  const p = await open({ storage: { tabWrider: { mode: "dashboard" } } });
  assert.equal(p.el("dashboard").hidden, false);
  assert.equal(p.el("searchInput").focused, true);
  assert.match(p.html, /id="searchInput" placeholder="Search or type a URL"/);
});

test("Alt+1 to Alt+9 open the matching dashboard shortcut; Alt+Shift stays the start-page shortcut", async () => {
  const links = Array.from({ length: 9 }, (_, i) => ({ name: "L" + (i + 1), url: "https://l" + (i + 1) + ".example/" }));
  const p = await open({ storage: { tabWrider: { mode: "dashboard", links } } });
  await p.key({ altKey: true, code: "Digit3", key: "3" });
  assert.deepEqual(p.navigations, [["href", "https://l3.example/"]]);
  const q = await open({ storage: { tabWrider: { mode: "dashboard", links } } });
  await q.key({ altKey: true, shiftKey: true, code: "Digit2", key: "@" });
  assert.deepEqual(q.navigations, []);
});

test("Ctrl/Cmd-click and middle-click on a shortcut keep the browser's background-tab behavior", async () => {
  const js = read("newtab.js");
  assert.match(js, /if \(e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.button !== 0\) \{ store\.save\(\); return; \}/);
  assert.match(js, /addEventListener\("auxclick"/);
  assert.match(read("newtab.js"), /a\.href = l\.url;/);
});

test("search engine choice builds the search URL; URLs still open directly", async () => {
  assert.equal(TW.searchUrl("tab wrider", { searchEngine: "bing" }), "https://www.bing.com/search?q=tab%20wrider");
  assert.equal(TW.searchUrl("a&b", { searchEngine: "duckduckgo" }), "https://duckduckgo.com/?q=a%26b");
  assert.equal(TW.searchUrl("x", { searchEngine: "brave" }), "https://search.brave.com/search?q=x");
  assert.equal(TW.searchUrl("x", { searchEngine: "custom", searchEngineCustom: "https://kagi.example/search?q=%s" }), "https://kagi.example/search?q=x");
  assert.equal(TW.searchUrl("x", { searchEngine: "custom", searchEngineCustom: "javascript:%s" }), "https://www.google.com/search?q=x");
  assert.equal(TW.searchUrl("x"), "https://www.google.com/search?q=x");
  assert.equal(TW.searchUrl("example.com", { searchEngine: "bing" }), "http://example.com/");
  const p = await open({ storage: { tabWrider: { mode: "dashboard", searchEngine: "duckduckgo" } } });
  await p.search("hello");
  assert.deepEqual(p.navigations, [["href", "https://duckduckgo.com/?q=hello"]]);
});

test("drag reorder moves a shortcut to the drop position", () => {
  const l = ["a", "b", "c", "d"].map(n => ({ name: n }));
  assert.deepEqual(TW.reorderShortcut(l, 0, 2).map(x => x.name), ["b", "c", "a", "d"]);
  assert.deepEqual(TW.reorderShortcut(l, 3, 0).map(x => x.name), ["d", "a", "b", "c"]);
  assert.deepEqual(TW.reorderShortcut(l, 1, 1).map(x => x.name), ["a", "b", "c", "d"]);
  assert.deepEqual(TW.reorderShortcut(l, 9, 0).map(x => x.name), ["a", "b", "c", "d"]);
  const js = read("newtab.js");
  assert.match(js, /grip\.draggable = true/);
  assert.match(js, /"Move up"/);
  assert.match(js, /"Move down"/);
});

test("settings export and import round-trip and reject junk", () => {
  const s = TW.normalizeState({ mode: "redirect", boards, links: [{ name: "A", url: "https://a.example/" }], searchEngine: "brave", linkStats: { x: 1 } });
  const text = TW.exportSettings(s);
  const parsed = JSON.parse(text);
  assert.equal(parsed.app, "Tab Wrider");
  assert.equal(parsed.settings.linkStats, undefined);
  const back = TW.importSettings(text, {});
  assert.equal(back.ok, true);
  assert.equal(back.state.mode, "redirect");
  assert.equal(back.state.searchEngine, "brave");
  assert.deepEqual(back.state.links, [{ name: "A", url: "https://a.example/" }]);
  assert.equal(back.state.boards[0].url, "http://home.example/");
  assert.equal(TW.importSettings("{nope", {}).ok, false);
  assert.equal(TW.importSettings("[1]", {}).ok, false);
  assert.equal(TW.importSettings("{\"foo\":1}", {}).ok, false);
});

test("Board labels are renamed to start page, storage keys unchanged", () => {
  const html = read("newtab.html") + read("popup.html");
  assert.ok(html.includes(">Open my start page<"));
  assert.ok(html.includes("<h3>Start pages</h3>"));
  assert.ok(!/Redirect to board|>Boards<|>Board unreachable|Add board/.test(html));
  assert.ok(!/Redirect on|go to board|active board/.test(read("popup.js")), "popup strings");
  const up = TW.normalizeState({ mode: "redirect", boards: [{ name: "Homarr", url: "http://home.dawli/" }], activeBoard: 0 });
  assert.equal(up.mode, "redirect");
  assert.equal(up.boards[0].name, "Homarr");
});

test("focus ring is 1px and drawn inside controls", () => {
  const css = read("newtab.css");
  assert.match(css, /outline: 1px solid #c2353b; outline-offset: -1px;/);
  assert.ok(!/outline: 2px solid #ff3131; outline-offset: 2px/.test(css));
  assert.ok(!/text-shadow\s*:/.test(css));
});

test("no new permissions, version 1.2.0, review prompt and report link kept", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.equal(m.version, "1.2.0");
  assert.deepEqual(m.permissions.slice().sort(), ["clipboardWrite", "favicon", "storage"]);
  assert.match(read("newtab.html"), /review-prompt\.js/);
  assert.match(read("newtab.html"), /Report a problem/);
});
