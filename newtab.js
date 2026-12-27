"use strict";
const TW = window.TabWrider;
const $ = id => document.getElementById(id);
let S = structuredClone(TW.DEFAULTS);
let selectedService = S.defaultService;
let lastGot = {};

const store = {
  async load() {
    const got = await chrome.storage.local.get(["tabWrider", "clipWriderHandoff", "dealWriderAlerts"]);
    if (got.tabWrider) S = TW.normalizeState(got.tabWrider);
    return got;
  },
  save() { return chrome.storage.local.set({ tabWrider: S }); }
};
function growPrompt() {
  const el = $("promptInput");
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 168) + "px";
}
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; setTimeout(() => t.hidden = true, 3200); }

/* Automatic redirect navigation. With "Keep focus in the address bar" on, ask
   Chrome to update this tab (browser-side navigation), which keeps the cursor in
   the address bar; otherwise redirect inside the page as before. Falls back to
   the page redirect if the tabs API is unavailable or fails. */
async function navigateRedirect(url) {
  if (!TW.isWebUrl(url)) return;
  if (TW.redirectNavigation(S) === "tab-update" && chrome.tabs && chrome.tabs.getCurrent && chrome.tabs.update) {
    try {
      const tab = await chrome.tabs.getCurrent();
      if (tab && Number.isInteger(tab.id)) { await chrome.tabs.update(tab.id, { url }); return; }
    } catch (err) { console.warn("Tab Wrider tab update failed, using page redirect", err); }
  }
  location.replace(url);
}

/* Review invitation state: count this new-tab open as one genuine use (stored in
   chrome.storage.local). Resolves before any redirect so the count is saved. */
let reviewUse = null;
function countReviewUse() {
  const rp = window.WriderReviewPrompt;
  if (!rp || reviewUse) return reviewUse;
  reviewUse = rp.recordUse(chrome.storage.local, Date.now()).catch(() => null);
  return reviewUse;
}
async function maybeShowReviewPrompt() {
  const rp = window.WriderReviewPrompt;
  if (!rp || $("dashboard").hidden || document.getElementById("wrider-review-prompt")) return;
  try {
    const state = await (countReviewUse() || Promise.resolve(null));
    if (!state) return;
    /* Tab Wrider is not on the Chrome Web Store yet: only real store installs
       (manifest has update_url) get a reviews link, so nobody hits a dead link. */
    const url = rp.resolveReviewsUrl(chrome.runtime, { requireStoreInstall: true });
    if (!rp.shouldShow(state, Date.now(), url)) return;
    const { box, rate, dismiss } = rp.buildPrompt(document, "Tab Wrider", url);
    const hide = () => { box.remove(); };
    dismiss.addEventListener("click", () => { hide(); rp.markState(chrome.storage.local, "dismissed").catch(() => {}); });
    rate.addEventListener("click", () => { hide(); rp.markState(chrome.storage.local, "rated").catch(() => {}); });
    const strip = $("familyStrip");
    if (strip && strip.parentNode) strip.parentNode.insertBefore(box, strip.nextSibling);
    else $("dashboard").appendChild(box);
  } catch (err) { console.warn("Tab Wrider review prompt skipped", err); }
}

async function probe(url, timeoutMs = 2500) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try { await fetch(url, { mode: "no-cors", signal: ctl.signal, cache: "no-store" }); return true; }
  catch { return false; } finally { clearTimeout(timer); }
}

async function boot() {
  const got = await store.load();
  lastGot = got || {};
  countReviewUse();
  S = TW.normalizeState(S);
  const params = TW.parseLaunchParams(location.search);
  if (params.board !== null && S.boards[params.board]) {
    if (S.activeBoard !== params.board) { S.activeBoard = params.board; await store.save(); }
    const url = TW.activeBoardUrl(S);
    if (url && await probe(url)) { await countReviewUse(); await navigateRedirect(url); return; }
    if (url) { showFallback(url); return; }
  }
  const decision = TW.decideLaunch(S, params.forceDashboard);
  if (decision.action === "probe") {
    const ok = await probe(decision.url);
    if (TW.probeOutcome(ok) === "redirect") { await countReviewUse(); await navigateRedirect(decision.url); return; }
    showFallback(decision.url); return;
  }
  showDashboard(got);
  if (params.openSettings) openSettings();
  maybeShowReviewPrompt();
}

function showFallback(url) {
  $("fallback").hidden = false;
  const board = S.boards[S.activeBoard] || {};
  $("fallbackTitle").textContent = (board.name || "Board") + " unreachable";
  $("fallbackText").textContent = url + " did not respond. Your server may be down, or the address changed.";
  $("retryBtn").onclick = async () => { if (await probe(url)) location.replace(url); else toast("Still unreachable"); };
  $("openDashBtn").onclick = () => { $("fallback").hidden = true; if ($("dashboard").hidden) showDashboard(lastGot); maybeShowReviewPrompt(); };
  const alt = $("altBoards"); alt.innerHTML = "";
  S.boards.forEach((b, i) => {
    if (i === S.activeBoard || !TW.normalizeUrl(b.url)) return;
    const btn = document.createElement("button"); btn.textContent = "Open " + b.name;
    btn.onclick = async () => { S.activeBoard = i; await store.save(); const u = TW.normalizeUrl(b.url); if (u) location.replace(u); };
    alt.appendChild(btn);
  });
}

function tickClock() {
  const now = new Date();
  $("clock").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

function showDashboard(got) {
  $("dashboard").hidden = false;
  selectedService = S.defaultService;
  tickClock(); setInterval(tickClock, 20000);
  renderBoards(); renderLinks(); renderServices(); renderRecent(); renderWidgets(got || {});
  if (got && got.clipWriderHandoff) {
    $("promptInput").value = got.clipWriderHandoff;
    chrome.storage.local.remove("clipWriderHandoff");
    toast("Clip loaded — pick an AI and launch");
  }
  growPrompt();
  $("promptInput").focus();
}

function renderBoards() {
  const nav = $("boardSwitcher"); nav.innerHTML = "";
  S.boards.forEach((b, i) => {
    const btn = document.createElement("button");
    btn.textContent = b.name; btn.className = i === S.activeBoard ? "active" : "";
    btn.title = "Alt+Shift+" + (i + 1);
    btn.onclick = async () => {
      S.activeBoard = i; await store.save(); renderBoards();
      const url = TW.normalizeUrl(b.url);
      if (url && await probe(url)) location.replace(url);
      else if (url) { $("dashboard").hidden = true; showFallback(url); }
      else toast("Set this board's URL in Settings");
    };
    nav.appendChild(btn);
  });
}
function renderLinks() {
  const el = $("links"); el.innerHTML = "";
  const links = TW.sortShortcuts(TW.sanitizeShortcuts(S.links), S.linkStats, S.shortcutSort);
  links.forEach(l => {
    const a = document.createElement("a"); a.href = l.url; a.title = l.url;
    const tile = document.createElement("span"); tile.className = "fav";
    const candidates = TW.faviconCandidates(l.url);
    if (candidates.length) {
      const img = document.createElement("img");
      let next = 0;
      img.alt = ""; img.width = 20; img.height = 20;
      img.onerror = () => {
        if (next < candidates.length) { img.src = candidates[next++]; return; }
        img.remove(); tile.textContent = TW.shortcutLetter(l.name, l.url); tile.classList.add("favFallback");
      };
      img.src = candidates[next++];
      tile.appendChild(img);
    } else {
      tile.textContent = TW.shortcutLetter(l.name, l.url); tile.classList.add("favFallback");
    }
    const label = document.createElement("span"); label.textContent = l.name;
    a.append(tile, label);
    a.onclick = async e => {
      if (!TW.isWebUrl(l.url)) { e.preventDefault(); return; }
      S.linkStats = TW.recordShortcutClick(S.linkStats, l.url);
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) { store.save(); return; }
      e.preventDefault(); await store.save(); location.href = l.url;
    };
    el.appendChild(a);
  });
  el.hidden = !links.length;
}
function renderServices() {
  const el = $("serviceButtons"); el.innerHTML = "";
  S.services.forEach(id => {
    const svc = TW.SERVICES[id]; if (!svc) return;
    const btn = document.createElement("button");
    btn.textContent = svc.name; btn.className = id === selectedService ? "active" : "";
    btn.onclick = () => { selectedService = id; renderServices(); $("promptInput").focus(); };
    el.appendChild(btn);
  });
}
function renderRecent() {
  const el = $("recentChats"); el.innerHTML = "";
  if (!S.recentChats.length) { el.innerHTML = '<span class="muted">Launches through Tab Wrider will appear here.</span>'; return; }
  S.recentChats.forEach((r, i) => {
    const chip = document.createElement("div"); chip.className = "chip";
    const x = document.createElement("button"); x.textContent = "×"; x.title = "Remove";
    x.onclick = async e => { e.stopPropagation(); S.recentChats.splice(i, 1); await store.save(); renderRecent(); };
    const b = document.createElement("b"); b.textContent = TW.SERVICES[r.service]?.name || r.service;
    const span = document.createElement("span"); span.textContent = r.snippet || "(no prompt)";
    chip.append(x, b, span);
    chip.onclick = () => { if (TW.isWebUrl(r.url)) location.href = r.url; else toast("That recent chat link is not a web address"); };
    el.appendChild(chip);
  });
}
function renderWidgets(got) {
  const alerts = got && got.dealWriderAlerts;
  const ws = TW.widgetState(alerts);
  $("widgetGrid").hidden = !(ws.showDeal || ws.showFamilyCard);
  $("dealCard").hidden = !ws.showDeal;
  $("familyCard").hidden = !ws.showFamilyCard;
  $("familyStrip").hidden = !ws.showFamilyStrip;
  if (ws.showDeal) {
    $("dealWidget").textContent = alerts.slice(0, 5).map(a => "• " + (a.title || a.text || "Alert")).join("\n");
    $("dealWidget").style.whiteSpace = "pre-line";
  }
}

async function launch() {
  const prompt = $("promptInput").value.trim();
  const plan = TW.buildPromptLaunch(selectedService, prompt);
  if (!plan) return;
  if (plan.clipboard) {
    try { await navigator.clipboard.writeText(prompt); toast("Prompt copied — paste to send"); }
    catch { toast("Copy failed — prompt kept in box"); return; }
  }
  S.recentChats = TW.addRecentChat(S.recentChats, {
    service: selectedService, snippet: prompt.slice(0, 120), ts: Date.now(), url: plan.url
  });
  await store.save();
  if (TW.isWebUrl(plan.url)) location.href = plan.url;
}

/* Saved prompts: / recall, Tab through {{blanks}} */
$("promptInput").addEventListener("input", e => {
  growPrompt();
  const v = e.target.value; const box = $("promptMatches"); box.innerHTML = "";
  if (!v.startsWith("/")) return;
  TW.matchSavedPrompts(S.savedPrompts, v).forEach(p => {
    const btn = document.createElement("button"); btn.textContent = "/" + p.name;
    btn.onclick = () => { e.target.value = p.template; growPrompt(); box.innerHTML = ""; e.target.focus(); selectNextBlank(e.target); };
    box.appendChild(btn);
  });
});
function selectNextBlank(el) {
  const blanks = TW.promptBlanks(el.value);
  const after = blanks.find(b => b.index >= el.selectionEnd) || blanks[0];
  if (after) el.setSelectionRange(after.index, after.index + after.length);
}
$("promptInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); launch(); }
  if (e.key === "Tab" && TW.promptBlanks(e.target.value).length) { e.preventDefault(); selectNextBlank(e.target); }
});
$("launchBtn").onclick = launch;
$("savePromptBtn").onclick = async () => {
  const template = $("promptInput").value.trim(); if (!template) return toast("Type a prompt first");
  const name = prompt("Name for this saved prompt (use {{blank}} for fill-ins):");
  if (!name) return;
  S.savedPrompts = [...S.savedPrompts.filter(p => p.name !== name), { name: name.trim(), template }];
  await store.save(); toast("Saved /" + name.trim());
};
$("clearRecent").onclick = async () => { S.recentChats = []; await store.save(); renderRecent(); };
$("searchForm").onsubmit = e => {
  e.preventDefault();
  const q = $("searchInput").value.trim();
  if (!q) { $("searchInput").focus(); return; }
  const target = TW.searchUrl(q);
  if (TW.isWebUrl(target)) location.href = target;
};
/* Keep settings in sync if the toolbar popup changes mode/board while this tab is open. */
if (chrome.storage.onChanged) chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.tabWrider || !$("settingsOverlay").hidden) return;
  S = TW.normalizeState(changes.tabWrider.newValue);
  if (!$("dashboard").hidden) { renderBoards(); renderLinks(); renderServices(); renderRecent(); }
});
document.addEventListener("keydown", e => {
  /* Use e.code: with Shift held, e.key is "!", "@", "#" on US layouts. Skip while typing in a field. */
  const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code || "");
  if (e.altKey && e.shiftKey && m && !e.ctrlKey && !e.metaKey) {
    if (!$("settingsOverlay").hidden || $("dashboard").hidden) return;
    const btn = $("boardSwitcher").children[Number(m[1]) - 1];
    if (btn) { e.preventDefault(); btn.click(); }
  }
});

/* Settings overlay: modal, in view immediately, Esc/backdrop close, focus trapped */
let lastFocus = null;
let settingsSnapshot = null;
function openSettings() {
  /* Edit a draft: closing without Save (Esc, backdrop, X) discards changes, so a later
     shortcut click or board switch cannot silently persist half-edited settings. */
  settingsSnapshot = structuredClone(S);
  renderSettings();
  $("settingsError").hidden = true;
  lastFocus = document.activeElement;
  $("settingsOverlay").hidden = false;
  document.body.classList.add("settings-open");
  const first = $("settings").querySelector("select,input,button");
  if (first) first.focus();
}
function closeSettings(discard = true) {
  if (discard && settingsSnapshot) {
    S = settingsSnapshot;
    renderBoards(); renderLinks(); renderServices();
  }
  settingsSnapshot = null;
  $("settingsOverlay").hidden = true;
  document.body.classList.remove("settings-open");
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$("settingsBtn").onclick = openSettings;
$("closeSettings").onclick = () => closeSettings();
$("cancelSettings").onclick = () => closeSettings();
$("settingsBackdrop").onclick = () => closeSettings();
document.addEventListener("keydown", e => {
  if ($("settingsOverlay").hidden) return;
  if (e.key === "Escape") { e.preventDefault(); closeSettings(); return; }
  if (e.key !== "Tab") return;
  const focusables = [...$("settings").querySelectorAll("button,input,select,textarea,a[href]")]
    .filter(el => !el.disabled && el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0], last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
function renderSettings() {
  $("modeSel").value = S.mode;
  const rows = $("boardRows"); rows.innerHTML = "";
  S.boards.forEach((b, i) => {
    const row = document.createElement("div"); row.className = "boardRow";
    const name = document.createElement("input"); name.value = b.name || ""; name.dataset.k = "name";
    name.setAttribute("aria-label", "Board name"); name.placeholder = "Board name";
    const url = document.createElement("input"); url.value = b.url || ""; url.dataset.k = "url";
    url.setAttribute("aria-label", "Board URL"); url.placeholder = "http://homarr.local:7575";
    name.oninput = () => { S.boards[i].name = name.value; };
    url.oninput = () => { S.boards[i].url = url.value; };
    const rm = document.createElement("button"); rm.type = "button"; rm.textContent = "✕";
    rm.title = "Remove board"; rm.setAttribute("aria-label", "Remove board " + (b.name || i + 1));
    rm.disabled = S.boards.length <= 1;
    rm.onclick = () => {
      const next = TW.removeBoard(S.boards, S.activeBoard, i);
      S.boards = next.boards; S.activeBoard = next.activeBoard;
      renderSettings();
      const rowsNow = $("boardRows").children;
      const target = rowsNow[Math.min(i, rowsNow.length - 1)];
      if (target) target.querySelector("input").focus();
    };
    row.append(name, url, rm);
    rows.appendChild(row);
  });
  $("shortcutSortSel").value = S.shortcutSort;
  $("focusOmniboxToggle").checked = S.focusOmniboxOnRedirect === true;
  const scr = $("shortcutRows"); scr.innerHTML = "";
  S.links.forEach((l, i) => {
    const row = document.createElement("div"); row.className = "shortcutRow";
    const name = document.createElement("input"); name.value = l.name || ""; name.placeholder = "Name";
    name.setAttribute("aria-label", "Shortcut name"); name.className = "shortcutName";
    const url = document.createElement("input"); url.value = l.url || ""; url.placeholder = "https://example.com";
    url.setAttribute("aria-label", "Shortcut URL"); url.className = "shortcutUrl";
    name.oninput = () => S.links[i].name = name.value;
    url.oninput = () => S.links[i].url = url.value;
    const mk = (txt, title, fn, disabled) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = txt; b.title = title;
      b.setAttribute("aria-label", title); b.disabled = !!disabled; b.onclick = fn; return b;
    };
    const refocus = (rowIdx, btnIdx) => {
      const r = $("shortcutRows").children[rowIdx];
      const b = r && r.querySelectorAll("button")[btnIdx];
      if (b && !b.disabled) b.focus(); else if (r) r.querySelector(".shortcutName").focus();
      else $("addShortcut").focus();
    };
    row.append(name, url,
      mk("↑", "Move up", () => { S.links = TW.moveShortcut(S.links, i, -1); renderSettings(); refocus(i - 1, 0); }, i === 0),
      mk("↓", "Move down", () => { S.links = TW.moveShortcut(S.links, i, 1); renderSettings(); refocus(i + 1, 1); }, i === S.links.length - 1),
      mk("✕", "Remove shortcut", () => { S.links.splice(i, 1); renderSettings(); refocus(Math.min(i, S.links.length - 1), 2); }));
    scr.appendChild(row);
  });
  const sr = $("serviceRows"); sr.innerHTML = "";
  Object.values(TW.SERVICES).forEach(svc => {
    const label = document.createElement("label");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = S.services.includes(svc.id);
    cb.style.width = "16px";
    cb.onchange = () => {
      S.services = cb.checked ? [...S.services, svc.id] : S.services.filter(x => x !== svc.id);
      if (!S.services.length) S.services = [svc.id], cb.checked = true;
    };
    label.append(cb, " " + svc.name); sr.appendChild(label);
  });
  const sel = $("defaultServiceSel"); sel.innerHTML = "";
  Object.values(TW.SERVICES).forEach(svc => {
    const o = document.createElement("option"); o.value = svc.id; o.textContent = svc.name;
    o.selected = svc.id === S.defaultService; sel.appendChild(o);
  });
}
$("addShortcut").onclick = () => {
  S.links.push({ name: "", url: "" }); renderSettings();
  const rows = $("shortcutRows").children;
  const last = rows[rows.length - 1];
  if (last) last.querySelector(".shortcutName").focus();
};
$("addBoard").onclick = () => { S.boards.push({ name: "Board " + (S.boards.length + 1), url: "" }); renderSettings(); };
$("saveSettings").onclick = async () => {
  const boardCheck = TW.sanitizeBoards(S.boards);
  if (boardCheck.invalid.length) {
    const err = $("settingsError");
    err.textContent = "Board URL must be a web address (http:// or https://): " + boardCheck.invalid.join(", ");
    err.hidden = false;
    return;
  }
  S.mode = $("modeSel").value === "redirect" ? "redirect" : "dashboard";
  S.defaultService = $("defaultServiceSel").value;
  S.shortcutSort = $("shortcutSortSel").value;
  S.focusOmniboxOnRedirect = $("focusOmniboxToggle").checked;
  S.links = TW.sanitizeShortcuts(S.links);
  const active = S.boards[S.activeBoard];
  S.boards = boardCheck.boards;
  const sameIdx = active ? S.boards.findIndex(b => b.name === (String(active.name || "").trim() || b.name) && b.url === (TW.normalizeUrl(active.url) || "")) : -1;
  S.activeBoard = sameIdx >= 0 ? sameIdx : Math.min(S.activeBoard, S.boards.length - 1);
  if (!S.services.includes(S.defaultService)) S.services.push(S.defaultService);
  S = TW.normalizeState(S);
  await store.save(); renderBoards(); renderLinks(); renderServices(); closeSettings(false); toast("Settings saved");
};

boot().catch(err => {
  /* Never leave a blank new tab: fall back to the dashboard shell. */
  console.error("Tab Wrider failed to start", err);
  try { $("fallback").hidden = true; if ($("dashboard").hidden) showDashboard(lastGot); } catch { $("dashboard").hidden = false; }
});
