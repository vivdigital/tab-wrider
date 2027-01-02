"use strict";
/* Start page switching shortcuts: set active board and open that board. */
chrome.commands.onCommand.addListener(async (command) => {
  const m = /^board-([1-9]\d*)$/.exec(String(command || ""));
  if (!m) return;
  const n = Number(m[1]) - 1;
  try {
    const got = await chrome.storage.local.get("tabWrider");
    const s = got.tabWrider && typeof got.tabWrider === "object" ? { ...got.tabWrider } : {};
    if (!Array.isArray(s.boards) || !s.boards[n]) return;
    s.activeBoard = n;
    await chrome.storage.local.set({ tabWrider: s });
    await chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html?board=" + n) });
  } catch (err) {
    console.error("Tab Wrider board shortcut failed", err);
  }
});
