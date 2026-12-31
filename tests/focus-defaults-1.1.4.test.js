"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const TW = require("../shared.js");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

test("1.1.4 default shortcuts: popular sites first, wrider.dev last", () => {
  const names = TW.DEFAULTS.links.map(l => l.name);
  assert.deepEqual(names, ["YouTube", "Gmail", "ChatGPT", "X", "Wikipedia", "wrider.dev"]);
  assert.equal(names[names.length - 1], "wrider.dev");
  assert.equal(names.filter(n => n === "wrider.dev").length, 1);
  assert.equal(names.length, 6);
  for (const l of TW.DEFAULTS.links) assert.ok(TW.isWebUrl(l.url), l.name + " is a web URL");
  assert.ok(!names.includes("Keepa") && !names.includes("GitHub"), "old starter links replaced for new users");
});

test("1.1.4 saved shortcuts are never replaced by the new defaults", () => {
  const saved = [
    { name: "Gmail", url: "https://mail.google.com" },
    { name: "YouTube", url: "https://youtube.com" },
    { name: "Keepa", url: "https://keepa.com" }
  ];
  const s = TW.normalizeState({ links: saved });
  assert.deepEqual(s.links.map(l => l.name), ["Gmail", "YouTube", "Keepa"]);
  assert.deepEqual(TW.normalizeState({ links: [] }).links, [], "an emptied list stays empty");
  assert.deepEqual(TW.normalizeState({}).links, TW.DEFAULTS.links, "fresh install gets the new defaults");
  assert.deepEqual(TW.normalizeState({ mode: "redirect" }).links.map(l => l.name).at(-1), "wrider.dev");
});

test("1.1.4 address-bar focus option defaults off and persists as a boolean", () => {
  assert.equal(TW.DEFAULTS.focusOmniboxOnRedirect, false);
  assert.equal(TW.normalizeState({}).focusOmniboxOnRedirect, false);
  assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: true }).focusOmniboxOnRedirect, true);
  for (const bad of ["true", 1, "yes", null, {}, []])
    assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: bad }).focusOmniboxOnRedirect, false, String(bad));
  assert.equal(TW.redirectNavigation(TW.normalizeState({})), "location-replace");
  assert.equal(TW.redirectNavigation(TW.normalizeState({ focusOmniboxOnRedirect: true })), "tab-update");
  assert.equal(TW.redirectNavigation(undefined), "location-replace");
  /* Existing users upgrading keep their mode and boards. */
  const up = TW.normalizeState({ mode: "redirect", boards: [{ name: "Home", url: "http://home.example/" }], activeBoard: 0 });
  assert.equal(up.mode, "redirect");
  assert.equal(up.focusOmniboxOnRedirect, false);
});

test("1.1.4 automatic redirects use the tab-update path only when the option is on", () => {
  const js = read("newtab.js");
  assert.match(js, /async function navigateRedirect\(url\)/);
  assert.match(js, /TW\.redirectNavigation\(S\) === "tab-update"/);
  assert.match(js, /chrome\.tabs\.update\(tab\.id, \{ url \}\)/);
  assert.match(js, /chrome\.tabs\.getCurrent\(\)/);
  /* Both automatic redirect points (board deep link and redirect mode) go through navigateRedirect. */
  assert.equal((js.match(/await navigateRedirect\(/g) || []).length, 2);
  assert.ok(!/probe\(url\)\) \{ location\.replace\(url\); return; \}/.test(js));
  assert.ok(!/probeOutcome\(ok\) === "redirect"\) \{ location\.replace/.test(js));
  /* Falls back to the page redirect if the tabs API fails. */
  assert.match(js, /catch \(err\) \{ console\.warn\("Tab Wrider tab update failed[\s\S]*?\}\n  location\.replace\(url\);/);
});

test("1.1.4 settings toggle is a pill switch wired to save/load", () => {
  const html = read("newtab.html");
  const js = read("newtab.js");
  const css = read("newtab.css");
  assert.match(html, /id="focusOmniboxToggle" role="switch"/);
  assert.ok(html.includes("Keep focus in the address bar on redirect"));
  assert.match(js, /\$\("focusOmniboxToggle"\)\.checked = S\.focusOmniboxOnRedirect === true/);
  assert.match(js, /S\.focusOmniboxOnRedirect = \$\("focusOmniboxToggle"\)\.checked/);
  assert.match(css, /label\.toggleRow input\[type="checkbox"\] \{[^}]*border-radius: 999px;/);
  assert.match(css, /label\.toggleRow input\[type="checkbox"\]:checked \{ background-color: #9e1b22;/);
});

test("manifest permissions and current version", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.deepEqual(m.permissions.slice().sort(), ["clipboardWrite", "favicon", "storage"]);
  assert.ok(!m.host_permissions && !m.optional_permissions);
  assert.equal(m.version, "1.1.6");
  assert.equal(JSON.parse(read("package.json")).version, "1.1.6");
});
