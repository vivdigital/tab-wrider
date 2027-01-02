"use strict";
const TW = window.TabWrider;
const $ = id => document.getElementById(id);
let S = structuredClone(TW.DEFAULTS);

async function load() {
  const got = await chrome.storage.local.get("tabWrider");
  if (got.tabWrider) S = TW.normalizeState(got.tabWrider);
}
function save() { return chrome.storage.local.set({ tabWrider: S }); }
function openTab(path) {
  chrome.tabs.create({ url: chrome.runtime.getURL(path) });
  window.close();
}

function render() {
  const board = S.boards[S.activeBoard] || {};
  const boardUrl = TW.activeBoardUrl(S);
  $("status").textContent = S.mode === "redirect"
    ? "Start page on → " + (board.name || "start page") + (boardUrl ? "" : " (no URL set yet)")
    : "Dashboard mode · active start page: " + (board.name || "—");
  $("toggleRedirect").textContent = S.mode === "redirect"
    ? "Stop opening my start page (use dashboard)"
    : "Open my start page on new tabs";

  const list = $("boardList"); list.innerHTML = "";
  S.boards.forEach((b, i) => {
    const url = TW.normalizeUrl(b.url);
    const btn = document.createElement("button");
    btn.className = i === S.activeBoard ? "active" : "";
    btn.disabled = !url;
    const name = document.createElement("span");
    name.textContent = (i === S.activeBoard ? "● " : "") + "Open " + (b.name || "Start page " + (i + 1));
    const sub = document.createElement("span");
    sub.className = "sub";
    sub.textContent = url || "No URL set — add one in Settings";
    btn.append(name, sub);
    /* ?board=N lets the new-tab page probe + show the styled fallback if down. */
    btn.onclick = () => openTab("newtab.html?board=" + i);
    list.appendChild(btn);
  });
}

$("openDash").onclick = () => openTab(TW.dashboardPath(false));
$("openSettings").onclick = () => openTab(TW.dashboardPath(true));
$("toggleRedirect").onclick = async () => {
  /* Re-read before writing so a change saved by a new-tab page meanwhile is not overwritten. */
  await load();
  S.mode = TW.toggleRedirectMode(S);
  await save();
  render();
};
if (chrome.storage.onChanged) chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.tabWrider) { S = TW.normalizeState(changes.tabWrider.newValue); render(); }
});

load().then(render).catch(() => { $("status").textContent = "Could not load settings"; });
