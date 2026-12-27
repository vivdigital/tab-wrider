# Changelog
## 1.1.0 — 2026-12-26
Shortcuts are now yours: edit name+URL in Settings (add/remove/reorder with up/down), defaults GitHub/wrider.dev/Gmail/YouTube/Keepa for new users, edits persist locally. Each chip shows the site's own favicon (direct origin /favicon.ico, no extra permission) with a letter-tile fallback. Optional “Most used first” order counts clicks made through Tab Wrider only (14-day half-life frecency, stored locally, no history permission). Empty Deal/family widgets collapse: with no alerts the cards hide and the family line shrinks to a one-line strip.
## 1.0.2 — 2026-12-26
Go button beside the search/URL box. AI prompt box starts single-line and auto-grows as you type (Shift+Enter for new lines), pulling the page up. Removed our own page footer: the "Tab Wrider" bar at the very bottom is Chrome's own footer (added by Chrome 138+ under every extension new-tab page) and cannot be removed by the extension — hide it by right-clicking the bar ("Hide footer") or Customize Chrome → Footer → "Show footer on New Tab page" off. Hint added in Settings.
## 1.0.1 — 2026-12-26
Settings is now a modal overlay (Esc/backdrop close, focus trapped) instead of opening below the fold. Toolbar icon gets a popup: current mode/board, Open dashboard (bypasses redirect for that tab), open any board (with unreachable fallback), Settings deep link, redirect on/off toggle.
## 1.0.0 — 2026-12-26
First release: redirect boards + fallback, dashboard, AI launcher (prefill/clipboard), saved prompts, recent-chats strip, family widgets, style guide v1.0.
