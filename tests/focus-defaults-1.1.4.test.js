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

test("address-bar cursor option defaults on since 1.2.0 and persists as a boolean", () => {
  assert.equal(TW.DEFAULTS.focusOmniboxOnRedirect, true);
  assert.equal(TW.normalizeState({}).focusOmniboxOnRedirect, true);
  assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: true }).focusOmniboxOnRedirect, true);
  /* Before the user saves in 1.2.0, an old stored false was just the old default. */
  assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: false }).focusOmniboxOnRedirect, true);
  /* After saving in 1.2.0, turning it off sticks; bad values fall back to on. */
  assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: false, focusOmniboxChoice120: true }).focusOmniboxOnRedirect, false);
  for (const bad of ["true", 1, "yes", null, {}, []])
    assert.equal(TW.normalizeState({ focusOmniboxOnRedirect: bad, focusOmniboxChoice120: true }).focusOmniboxOnRedirect, true, String(bad));
  assert.equal(TW.redirectNavigation(TW.normalizeState({})), "tab-update");
  assert.equal(TW.redirectNavigation(TW.normalizeState({ focusOmniboxOnRedirect: true })), "tab-update");
  assert.equal(TW.redirectNavigation(undefined), "location-replace");
  /* Existing users upgrading keep their mode and boards. */
  const up = TW.normalizeState({ mode: "redirect", boards: [{ name: "Home", url: "http://home.example/" }], activeBoard: 0 });
  assert.equal(up.mode, "redirect");
  assert.equal(up.boards[0].url, "http://home.example/");
  assert.equal(up.focusOmniboxOnRedirect, true);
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
  assert.ok(html.includes("Put cursor in the address bar"));
  assert.match(js, /\$\("focusOmniboxToggle"\)\.checked = S\.focusOmniboxOnRedirect === true/);
  assert.match(js, /S\.focusOmniboxOnRedirect = \$\("focusOmniboxToggle"\)\.checked/);
  assert.match(css, /label\.toggleRow input\[type="checkbox"\] \{[^}]*border-radius: 999px;/);
  assert.match(css, /label\.toggleRow input\[type="checkbox"\]:checked \{ background-color: #9e1b22;/);
});

test("manifest permissions and current version", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.deepEqual(m.permissions.slice().sort(), ["clipboardWrite", "favicon", "storage"]);
  assert.ok(!m.host_permissions && !m.optional_permissions);
  assert.equal(m.version, "1.2.0");
  assert.equal(JSON.parse(read("package.json")).version, "1.2.0");
});
