"use strict";
const TW = window.TabWrider;
const $ = id => document.getElementById(id);
let S = structuredClone(TW.DEFAULTS);
let selectedService = S.defaultService;
let lastGot = {};

const store = {
  async load() {
    const got = await chrome.storage.local.get(["tabWrider", "clipWriderHandoff", "dealWriderAlerts"]);
    if (got.tabWrider) S = { ...structuredClone(TW.DEFAULTS), ...got.tabWrider };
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

async function probe(url, timeoutMs = 2500) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try { await fetch(url, { mode: "no-cors", signal: ctl.signal, cache: "no-store" }); return true; }
  catch { return false; } finally { clearTimeout(timer); }
}

async function boot() {
  const got = await store.load();
  lastGot = got || {};
  S.links = Array.isArray(S.links) ? S.links : structuredClone(TW.DEFAULTS.links);
  S.linkStats = S.linkStats && typeof S.linkStats === "object" ? S.linkStats : {};
  if (!["manual", "most-used"].includes(S.shortcutSort)) S.shortcutSort = "manual";
  const params = TW.parseLaunchParams(location.search);
  if (params.board !== null && S.boards[params.board]) {
    S.activeBoard = params.board; await store.save();
    const url = TW.activeBoardUrl(S);
    if (url && await probe(url)) { location.replace(url); return; }
    if (url) { showFallback(url); return; }
  }
  const decision = TW.decideLaunch(S, params.forceDashboard);
  if (decision.action === "probe") {
    const ok = await probe(decision.url);
    if (TW.probeOutcome(ok) === "redirect") { location.replace(decision.url); return; }
    showFallback(decision.url); return;
  }
  showDashboard(got);
  if (params.openSettings) openSettings();
}

function showFallback(url) {
  $("fallback").hidden = false;
  const board = S.boards[S.activeBoard] || {};
  $("fallbackTitle").textContent = (board.name || "Board") + " unreachable";
  $("fallbackText").textContent = url + " did not respond. Your server may be down, or the address changed.";
  $("retryBtn").onclick = async () => { if (await probe(url)) location.replace(url); else toast("Still unreachable"); };
  $("openDashBtn").onclick = () => { $("fallback").hidden = true; showDashboard(lastGot); };
  const alt = $("altBoards"); alt.innerHTML = "";
  S.boards.forEach((b, i) => {
    if (i === S.activeBoard || !TW.normalizeUrl(b.url)) return;
    const btn = document.createElement("button"); btn.textContent = "Open " + b.name;
    btn.onclick = async () => { S.activeBoard = i; await store.save(); location.replace(TW.normalizeUrl(b.url)); };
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
    const img = document.createElement("img");
    img.src = TW.faviconUrl(l.url); img.alt = ""; img.width = 20; img.height = 20;
    img.onerror = () => { img.remove(); tile.textContent = TW.shortcutLetter(l.name, l.url); tile.classList.add("favFallback"); };
    tile.appendChild(img);
    const label = document.createElement("span"); label.textContent = l.name;
    a.append(tile, label);
    a.onclick = async e => {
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
    chip.onclick = () => location.href = r.url;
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
  location.href = plan.url;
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
$("searchForm").onsubmit = e => { e.preventDefault(); location.href = TW.searchUrl($("searchInput").value); };
document.addEventListener("keydown", e => {
  if (e.altKey && e.shiftKey && ["1", "2", "3"].includes(e.key)) {
    const btn = $("boardSwitcher").children[Number(e.key) - 1]; if (btn) btn.click();
  }
});

/* Settings overlay: modal, in view immediately, Esc/backdrop close, focus trapped */
let lastFocus = null;
function openSettings() {
  renderSettings();
  lastFocus = document.activeElement;
  $("settingsOverlay").hidden = false;
  document.body.classList.add("settings-open");
  const first = $("settings").querySelector("select,input,button");
  if (first) first.focus();
}
function closeSettings() {
  $("settingsOverlay").hidden = true;
  document.body.classList.remove("settings-open");
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$("settingsBtn").onclick = openSettings;
$("closeSettings").onclick = closeSettings;
$("settingsBackdrop").onclick = closeSettings;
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
    row.innerHTML = `<input data-k="name" value="${b.name.replace(/"/g, "&quot;")}" aria-label="Board name">
                     <input data-k="url" value="${(b.url || "").replace(/"/g, "&quot;")}" placeholder="http://homarr.local:7575" aria-label="Board URL">`;
    row.querySelectorAll("input").forEach(inp => inp.oninput = () => S.boards[i][inp.dataset.k] = inp.value);
    rows.appendChild(row);
  });
  $("shortcutSortSel").value = S.shortcutSort;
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
    cb.style.width = "auto";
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
  S.mode = $("modeSel").value; S.defaultService = $("defaultServiceSel").value;
  S.shortcutSort = $("shortcutSortSel").value;
  S.links = TW.sanitizeShortcuts(S.links);
  if (!S.services.includes(S.defaultService)) S.services.push(S.defaultService);
  await store.save(); renderBoards(); renderLinks(); renderServices(); closeSettings(); toast("Settings saved");
};

boot();
