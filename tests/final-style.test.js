'use strict';
// Wrider Family Style Guide: wordmark, Wrider Scanner palette, Neutral Obsidian, Machined Soft-Square,
// muted crimson CTAs, zero text-shadow, zero third-party car-brand references.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
test('no third-party car-brand names anywhere in the repository', () => {
  const banned = new RegExp(['k' + 'itt', 'kn' + 'ight' + '.?' + 'rider'].join('|'), 'i');
  const hits = walk(ROOT).filter(f => banned.test(fs.readFileSync(f).toString('latin1'))).map(f => path.relative(ROOT, f));
  assert.deepStrictEqual(hits, []);
});
for (const f of ['newtab.css', 'popup.css']) {
  test(f + ': scanner palette, Obsidian, 8px controls, crimson CTAs, no text-shadow', () => {
    const css = read(f);
    assert.ok(css.includes('.wrider-scanner{display:inline-flex;gap:2px;background:#0a0a0c;border:1px solid #2b1013;'), 'housing');
    assert.ok(css.includes('background:#2e0a0d;animation:wrider-scan'), 'idle LED');
    assert.ok(css.includes('12%{background:#e62932;box-shadow:0 0 8px 2px rgba(230,41,50,.75)}'), 'lit LED #e62932');
    assert.ok(css.includes('30%{background:#87161c}'), 'trail LED');
    assert.ok(css.includes('background: #121212;'), 'Obsidian canvas');
    assert.ok(css.includes('button, input, select, textarea { border-radius: 8px; }'), '8px controls');
    assert.ok(/button\.primary[^{]*\{[^}]*border-color: #87161c; color: #f5f5f5;/.test(css), 'primary border #87161c');
    assert.ok(css.includes('background: #c2353b;'), 'hover #c2353b');
    assert.ok(css.includes('background: #b8252d;'), 'active #b8252d');
    assert.ok((css.match(/text-shadow\s*:\s*([^;}]*)/gi) || []).every(d => /:\s*none\s*$/i.test(d.trim())), 'no text-shadow');
    for (const old of ['#1e1e22', '#18181c', '#1a1a1e', '#3a3a42', '#33333b', '#2e2e36']) {
      const rules = css.slice(css.indexOf('/* Wrider Family Style Guide'));
      assert.ok(rules.includes('border') && !new RegExp('(background|border[^:]*):[^;]*' + old).test(rules), f + ' old tinted surface ' + old + ' overridden');
    }
  });
}
test('wordmark markup and 9 LEDs on new tab and popup', () => {
  for (const f of ['newtab.html', 'popup.html']) {
    const html = read(f);
    assert.match(html, /class="brand">Tab <span>Wrider<\/span>/, f);
    assert.equal((html.match(/<i><\/i>/g) || []).length >= 9, true, f + ' LEDs');
  }
  for (const f of ['newtab.css', 'popup.css']) {
    assert.ok(read(f).includes('.brand span{color:#ff3131;font-style:italic}'), f + ' italic Wrider Red');
  }
});
test('4px crimson checkboxes and 6px board tabs', () => {
  const css = read('newtab.css');
  assert.ok(/input\[type="checkbox"\] \{[^}]*border-radius: 4px;/.test(css));
  assert.ok(css.includes('input[type="checkbox"]:checked {\n  background-color: #9e1b22; border-color: #87161c;'));
  assert.ok(css.includes('#boardSwitcher button { border-radius: 6px; }'));
});
