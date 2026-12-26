"use strict";
/* Board switching shortcuts: set active board, open a new tab (which redirects). */
chrome.commands.onCommand.addListener(async (command) => {
  const n = Number(command.replace("board-", "")) - 1;
  const got = await chrome.storage.local.get("tabWrider");
  const s = got.tabWrider || {};
  if (!Array.isArray(s.boards) || !s.boards[n]) return;
  s.activeBoard = n;
  await chrome.storage.local.set({ tabWrider: s });
  chrome.tabs.create({});
});
