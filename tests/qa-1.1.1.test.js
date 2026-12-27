"use strict";
const test = require("node:test"); const assert = require("node:assert");
const fs = require("node:fs"); const path = require("node:path");
const TW = require("../shared.js");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

test("normalizeUrl rejects non-web schemes but keeps host:port boards", () => {
  for (const bad of ["javascript:alert(1)", "javascript:1", "data:text/html,x", "file:///etc/passwd", "chrome://settings", "about:blank", "ftp://x.com"])
    assert.equal(TW.normalizeUrl(bad), "", bad);
  assert.equal(TW.normalizeUrl("homarr.local:7575"), "http://homarr.local:7575/");
  assert.equal(TW.normalizeUrl("localhost:3000/x"), "http://localhost:3000/x");
  assert.equal(TW.normalizeUrl("nas:5000"), "http://nas:5000/");
  assert.equal(TW.isWebUrl("https://grok.com/?q=a"), true);
  assert.equal(TW.isWebUrl("javascript:window.__x=1"), false);
  assert.equal(TW.isWebUrl(""), false);
});

test("normalizeState repairs corrupt storage", () => {
  const s = TW.normalizeState({ boards: "oops", recentChats: "bad", services: "grok", activeBoard: 7, links: null, savedPrompts: {} });
  assert.deepEqual(s.boards, [{ name: "Home", url: "" }]);
  assert.deepEqual(s.recentChats, []);
  assert.deepEqual(s.services, TW.DEFAULTS.services);
  assert.equal(s.activeBoard, 0);
  assert.deepEqual(s.links, TW.DEFAULTS.links);
  assert.deepEqual(s.savedPrompts, []);
  assert.deepEqual(TW.normalizeState(null), TW.normalizeState(undefined));
  const ok = TW.normalizeState({ boards: [{ name: "A", url: "a.local" }, { name: "B", url: "" }], activeBoard: 1, mode: "redirect" });
  assert.equal(ok.activeBoard, 1); assert.equal(ok.mode, "redirect");
});

test("removeBoard keeps one board and tracks the active board", () => {
  const b = [{ name: "A" }, { name: "B" }, { name: "C" }];
  assert.deepEqual(TW.removeBoard(b, 2, 0), { boards: [{ name: "B" }, { name: "C" }], activeBoard: 1 });
  assert.deepEqual(TW.removeBoard(b, 1, 1), { boards: [{ name: "A" }, { name: "C" }], activeBoard: 1 });
  assert.deepEqual(TW.removeBoard(b, 0, 2), { boards: [{ name: "A" }, { name: "B" }], activeBoard: 0 });
  assert.deepEqual(TW.removeBoard([{ name: "A" }], 0, 0), { boards: [{ name: "A" }], activeBoard: 0 });
});

test("sanitizeBoards flags invalid URLs and normalizes host:port", () => {
  const r = TW.sanitizeBoards([{ name: " Home ", url: "homarr.local:7575" }, { name: "Bad", url: "javascript:1" }]);
  assert.deepEqual(r.invalid, ["javascript:1"]);
  assert.deepEqual(r.boards[0], { name: "Home", url: "http://homarr.local:7575/" });
  assert.deepEqual(TW.sanitizeBoards([]).boards, [{ name: "Home", url: "" }]);
});

test("favicon candidates include svg/png fallbacks", () => {
  assert.deepEqual(TW.faviconCandidates("https://wrider.dev"), [
    "https://wrider.dev/favicon.ico", "https://wrider.dev/favicon.svg",
    "https://wrider.dev/favicon.png", "https://wrider.dev/apple-touch-icon.png"]);
  assert.equal(TW.faviconUrl("https://github.com/vivdigital"), "https://github.com/favicon.ico");
  assert.deepEqual(TW.faviconCandidates("javascript:1"), []);
});

test("settings draft: cancel/close discard, board rows built with DOM (no innerHTML)", () => {
  const js = read("newtab.js"); const html = read("newtab.html");
  assert.match(js, /settingsSnapshot = structuredClone\(S\)/);
  assert.match(js, /closeSettings\(false\)/);
  assert.match(html, /id="cancelSettings"/);
  assert.match(html, /id="settingsError"/);
  assert.ok(!/innerHTML = `<input data-k="name"/.test(js), "board rows no longer interpolate stored names into innerHTML");
  assert.match(js, /Digit|Numpad/);
  assert.match(js, /TW\.isWebUrl\(r\.url\)/, "recent chat navigation guarded");
});

test("manifest references icon files that exist, versions agree", () => {
  const m = JSON.parse(read("manifest.json"));
  for (const size of [16, 32, 48, 128]) {
    const rel = m.icons[String(size)];
    assert.equal(rel, `icons/icon${size}.png`);
    const buf = fs.readFileSync(path.join(ROOT, rel));
    assert.equal(buf.readUInt32BE(16), size); assert.equal(buf.readUInt32BE(20), size);
  }
  assert.equal(JSON.parse(read("package.json")).version, m.version);
  assert.deepEqual(m.permissions.slice().sort(), ["clipboardWrite", "storage"]);
});
