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
    tag, children: [], style: {}, dataset: {}, value: "", hidden: false, textContent: "", listeners: {},
    classList: {
      add(c) { const s = new Set((e.className || "").split(" ").filter(Boolean)); s.add(c); e.className = [...s].join(" "); },
      remove() {}, contains(c) { return (e.className || "").split(" ").includes(c); }
    },
    addEventListener(t, fn) { (e.listeners[t] ||= []).push(fn); },
    append(...items) { for (const i of items) { i.parentNode = e; e.children.push(i); } },
    appendChild(i) { e.append(i); return i; },
    remove() { if (e.parentNode) e.parentNode.children = e.parentNode.children.filter(c => c !== e); },
    setAttribute() {}, focus() {}
  };
  Object.defineProperty(e, "innerHTML", {
    get() { return ""; },
    set() { e.children = []; }
  });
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
  const requests = [], navigations = [], clipboard = [], reads = [], timers = new Map();
  let timerId = 0;
  const scheme = options.browser === "firefox" ? "moz-extension" : "chrome-extension";
  const location = {
    search: options.search || "",
    replace(url) { navigations.push(url); },
    set href(url) { navigations.push(url); }
  };
  const chrome = {
    runtime: { getURL: p => scheme + "://test" + (p.startsWith("/") ? p : "/" + p) },
    storage: {
      local: {
        async get(keys) {
          reads.push(keys);
          return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in storage).map(k => [k, structuredClone(storage[k])]));
        },
        async set(v) { Object.assign(storage, structuredClone(v)); },
        async remove(k) { delete storage[k]; }
      },
      onChanged: { addListener() {} }
    }
  };
  const created = [];
  let command;
  chrome.tabs = { async create(t) { created.push(t); } };
  chrome.commands = { onCommand: { addListener(fn) { command = fn; } } };
  const context = {
    chrome, location, URL, URLSearchParams, structuredClone, AbortController, console,
    document: {
      getElementById(id) {
        if (!els.has(id)) throw new Error("Missing element " + id);
        return els.get(id);
      },
      createElement: element,
      addEventListener() {},
      body: element("body")
    },
    navigator: { clipboard: { async writeText(t) { if (options.copyFails) throw new Error("copy failed"); clipboard.push(t); } } },
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    setInterval() {},
    async fetch(url, init) {
      requests.push({ url, method: init.method || "GET", mode: init.mode });
      if (options.fail) throw new Error("network error");
      if (options.delay !== undefined) {
        return new Promise((resolve, reject) => {
          context.pending = { resolve, reject, signal: init.signal, delay: options.delay };
        });
      }
      return { type: "opaque" };
    }
  };
  vm.createContext(context); context.window = context; context.self = context;
  vm.runInContext(read("shared.js"), context);
  vm.runInContext(read("newtab.js"), context);
  vm.runInContext(read("background.js"), context);
  await tick();
  const el = id => els.get(id);
  return {
    el, storage, requests, navigations, clipboard, reads, timers, created, context, chrome, html,
    command: c => command(c),
    async search(q) { el("searchInput").value = q; el("searchForm").onsubmit({ preventDefault() {} }); await tick(); },
    async advance(ms, respondAfter) {
      const p = context.pending;
      const probeTimers = [...timers].filter(([, t]) => t.ms >= 1000 && t.ms >= 2000 && t.ms !== 3200);
      if (respondAfter !== undefined && respondAfter <= ms) {
        const timeout = probeTimers.find(([, t]) => t.ms < respondAfter);
        if (timeout) p.reject(new Error("aborted"));
        else p.resolve({ type: "opaque" });
      } else {
        for (const [, t] of probeTimers) {
          if (t.ms <= ms) {
            // Trigger the abort through the signal controller by running the timer.
            let aborted = false;
            p.signal.addEventListener("abort", () => { aborted = true; p.reject(new Error("aborted")); });
            t.fn();
            assert.ok(aborted);
          }
        }
      }
      await tick();
    }
  };
}

const boards = [
  { name: "Home", url: "http://192.168.1.5:8080/" },
  { name: "Work", url: "http://localhost:3000/" }
];

test("removed cross-extension features stay absent even with leftover stored data", async () => {
  const p = await open({ storage: {
    tabWrider: { mode: "dashboard", boards },
    dealWriderAlerts: [{ title: "Old alert" }],
    clipWriderHandoff: "Old clip"
  } });
  assert.equal(p.el("dashboard").hidden, false);
  assert.equal(p.el("promptInput").value, "");
  assert.deepEqual(p.reads.flat(), ["tabWrider"]);
  assert.ok(!/dealCard|dealWidget|widgetGrid|Deal Wrider alerts/.test(p.html));
  assert.match(p.html, /id="familyStrip"/);
  assert.ok(!/Deal alerts|family widgets/i.test(read("README.md")));
  assert.equal(p.requests.length, 0);
});

test("slow board is checked with one header-only request and then opened", async () => {
  const p = await open({ storage: { tabWrider: { mode: "redirect", boards } }, delay: 3200 });
  assert.deepEqual(p.requests, [{ url: "http://192.168.1.5:8080/", method: "HEAD", mode: "no-cors" }]);
  await p.advance(3200, 3200);
  assert.deepEqual(p.navigations, ["http://192.168.1.5:8080/"]);
  assert.equal(p.el("fallback").hidden, true);
  assert.equal(p.requests.length, 1);
});

test("unreachable board times out to the fallback page, where Retry checks again", async () => {
  const p = await open({ storage: { tabWrider: { mode: "redirect", boards } }, delay: Infinity });
  await p.advance(5000);
  assert.equal(p.el("fallback").hidden, true);
  await p.advance(10000);
  assert.equal(p.el("fallback").hidden, false);
  assert.deepEqual(p.navigations, []);
  const retry = p.el("retryBtn").onclick();
  await tick();
  await p.advance(100, 100);
  await retry;
  assert.deepEqual(p.requests.map(r => r.method), ["HEAD", "HEAD"]);
  assert.deepEqual(p.navigations, ["http://192.168.1.5:8080/"]);
});

test("dashboard loads shortcut icons only from the browser favicon service", async () => {
  const m = JSON.parse(read("manifest.json"));
  assert.ok(m.permissions.includes("favicon"));
  const p = await open();
  const links = p.el("links").children;
  assert.equal(links.length, TW.DEFAULTS.links.length);
  links.forEach((a, i) => {
    const img = a.children[0].children[0];
    const u = new URL(img.src);
    assert.equal(u.protocol, "chrome-extension:");
    assert.equal(u.pathname, "/_favicon/");
    assert.equal(u.searchParams.get("pageUrl"), TW.DEFAULTS.links[i].url);
  });
  const tile = links[0].children[0];
  tile.children[0].onerror();
  assert.equal(tile.children.length, 0);
  assert.equal(tile.textContent, "Y");
  assert.ok(tile.classList.contains("favFallback"));
  assert.equal(p.requests.length, 0);
});

test("Firefox dashboard shows letter tiles without contacting shortcut sites", async () => {
  const p = await open({ browser: "firefox" });
  const tiles = p.el("links").children.map(a => a.children[0]);
  assert.deepEqual(tiles.map(t => t.textContent), ["Y", "G", "C", "X", "W", "W"]);
  for (const t of tiles) assert.equal(t.children.length, 0);
  assert.equal(p.requests.length, 0);
});

test("search opens local and port-qualified addresses and still searches plain text", async () => {
  const p = await open();
  const urls = {
    "localhost": "http://localhost/",
    "localhost:3000": "http://localhost:3000/",
    "LOCALHOST:5173/app?x=1": "http://localhost:5173/app?x=1",
    "192.168.1.5:8080": "http://192.168.1.5:8080/",
    "192.168.1.5:8080/x?y=2#z": "http://192.168.1.5:8080/x?y=2#z",
    "example.com:8443/path": "http://example.com:8443/path",
    "[::1]:3000/": "http://[::1]:3000/",
    "example.com/page": "http://example.com/page",
    "https://example.com/": "https://example.com/"
  };
  for (const q of Object.keys(urls)) await p.search(q);
  const searches = ["localhost setup", "10:30", "weather", "javascript:1", "localhost:99999", "localhost:abc", "file:123"];
  for (const q of searches) await p.search(q);
  assert.deepEqual(p.navigations, [
    ...Object.values(urls),
    ...searches.map(q => "https://www.google.com/search?q=" + encodeURIComponent(q))
  ]);
});

test("prompts over 2,000 characters are copied for every service; shorter ones prefill", async () => {
  for (const service of Object.keys(TW.SERVICES)) {
    const svc = TW.SERVICES[service];
    const short = "a".repeat(2000);
    const p1 = await open({ storage: { tabWrider: { defaultService: service } } });
    p1.el("promptInput").value = short;
    await p1.el("launchBtn").onclick();
    if (svc.prefill) {
      assert.equal(p1.navigations[0], svc.prefill + short);
      assert.deepEqual(p1.clipboard, []);
    } else {
      assert.deepEqual(p1.clipboard, [short]);
    }

    for (const long of ["b".repeat(2001), "c".repeat(40000)]) {
      const p = await open({ storage: { tabWrider: { defaultService: service } } });
      p.el("promptInput").value = long;
      await p.el("launchBtn").onclick();
      assert.deepEqual(p.clipboard, [long]);
      assert.deepEqual(p.navigations, [svc.home]);
      assert.equal(p.storage.tabWrider.recentChats[0].url, svc.home);
    }
  }
  const failed = await open({ copyFails: true });
  failed.el("promptInput").value = "d".repeat(2001);
  await failed.el("launchBtn").onclick();
  assert.deepEqual(failed.navigations, []);
  assert.equal(failed.el("promptInput").value.length, 2001);
});

test("board keyboard shortcuts open the selected board in dashboard and redirect modes", async () => {
  for (const mode of ["dashboard", "redirect"]) {
    const p = await open({ storage: { tabWrider: { mode, boards } }, search: "?dashboard=1" });
    await p.command("board-2");
    assert.equal(p.created.length, 1);
    const url = new URL(p.created[0].url);
    assert.equal(url.pathname, "/newtab.html");
    assert.equal(url.search, "?board=1");
    assert.equal(p.storage.tabWrider.activeBoard, 1);
    const opened = await open({ storage: p.storage, search: url.search });
    assert.deepEqual(opened.navigations, ["http://localhost:3000/"]);
    await p.command("board-3");
    assert.equal(p.created.length, 1);
  }
});
