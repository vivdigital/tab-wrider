# Changelog
## 1.2.0 — 2027-01-01
- The "Redirect to board" mode is now "Open my start page", and the "Boards" section is now "Start pages". "Dashboard" is unchanged. Saved settings keep working; your start pages, mode and shortcuts carry over.
- The focus highlight on selects and inputs is now a 1px softer-crimson ring drawn inside the control, so it no longer spills over the label above.
- "Put cursor in the address bar" is on by default in start-page mode. A new tab opens your start page with `chrome.tabs.update`, which leaves the cursor in the address bar so you can type a new address right away. Pressing Back from the start page now shows the dashboard instead of bouncing back to the start page. Turn the option off to open the start page with the cursor in the page, as before.
- Dashboard mode puts the cursor in the "Search or type a URL" box as soon as the tab opens.
- Choose the search engine for that box: Google, Bing, DuckDuckGo, Brave, or a custom URL with %s.
- Drag the handle to reorder shortcuts. The up/down buttons still work from the keyboard.
- Export and import settings as a JSON file.
- Alt+1 to Alt+9 open the first nine shortcuts on the dashboard.
- Ctrl/Cmd-click or middle-click opens a shortcut in a background tab.
- No new permissions.
## 1.1.7 — 2026-12-31
- Added a Report a problem link at the bottom that opens a prefilled GitHub issue for you to review and submit.
## 1.1.6 — 2026-12-31
- Board availability checks now send a single header-only request and wait up to 10 seconds.
- Shortcut icons use the browser's built-in favicon cache in Chrome and Edge, with letter tiles in Firefox and when an icon is unavailable. Tab Wrider adds the favicon permission for this.
- Search opens local addresses and addresses with ports, such as localhost:3000 or 192.168.1.5:8080.
- Prompts longer than 2,000 characters are copied to the clipboard for every AI service.
- Board keyboard shortcuts open the selected board in both dashboard and redirect modes.
- Removed the Deal alerts card and Clip handoff, which were not functional.
## 1.1.5 — 2026-12-29
Brighter, larger toolbar icons in Wrider crimson. The 16, 32, 48 and 128px icons are now bright crimson shapes with large white glyphs, replacing the dark-tile badges. No behavior or permission changes.
## 1.1.4 — 2026-12-27
New Settings option “Keep focus in the address bar on redirect” (off by default). When it is on, Redirect mode opens your board with `chrome.tabs.update` instead of a redirect inside the page, the same approach as the classic New Tab Redirect option “Always update tab, not redirect”. In Chrome 157 this kept the cursor in the address bar for http and https boards, so typing replaced the address right away; with the option off, the destination page gets focus as before. Chrome controls address-bar focus, so this can vary by Chrome version. No new permissions.
New starter shortcuts for fresh installs, based on Similarweb’s worldwide most-visited sites for November 2026: YouTube, Gmail, ChatGPT, X, Wikipedia, and wrider.dev last. Shortcuts you already saved are never changed.
Added the gentle Wrider review invitation on the dashboard: “Enjoying Tab Wrider? Help others find it” with Rate and dismiss. It appears only after at least 3 days and 5 new-tab opens, never on first launch, never again after dismiss or Rate, and stays hidden for unpacked installs until Tab Wrider is on the Chrome Web Store.
## 1.1.3 — 2026-12-27
High-contrast v2 16px and 32px toolbar icons: solid white silhouettes with vivid Wrider Red scanner bars and a thin dark outline, so the icon stands out on black, dark, and light Chrome toolbars. The 48px and 128px dark-tile badges are unchanged. No behavior or permission changes.
## 1.1.2 — 2026-12-26
Replaced the interim icons with the official Tab Wrider icon set: the dark-tile badge at 48px and 128px, and the full-bleed toolbar icons at 16px and 32px. No behavior or permission changes.
## 1.1.1 — 2026-12-26
Added the missing icon files the manifest pointed to (initial family-style icons), so Chrome can load the extension. Corrupt or partial saved settings no longer blank the new-tab page. Recent-chat chips and other navigations only open http/https addresses, and board/shortcut URLs reject non-web schemes such as javascript:. Settings edits are a draft: Esc, the backdrop, ✕, or Cancel discards unsaved changes; boards can be removed; invalid board URLs show an inline error. In-page Alt+Shift+1/2/3 works on layouts where Shift changes the digit key. Shortcut favicons try /favicon.svg, /favicon.png, and /apple-touch-icon.png before the letter tile. The toolbar popup re-reads saved settings before toggling redirect. Restyled to the Wrider Family Style Guide: Neutral Obsidian surfaces, 8px Machined Soft-Square controls, 4px crimson checkboxes, muted crimson CTA states, and the #e62932 scanner LED. Added CI, packaging tools, and a pull request template.
## 1.1.0 — 2026-12-26
Shortcuts are now yours: edit name+URL in Settings (add/remove/reorder with up/down), defaults GitHub/wrider.dev/Gmail/YouTube/Keepa for new users, edits persist locally. Each chip shows the site's own favicon (direct origin /favicon.ico, no extra permission) with a letter-tile fallback. Optional “Most used first” order counts clicks made through Tab Wrider only (14-day half-life frecency, stored locally, no history permission). Empty Deal/family widgets collapse: with no alerts the cards hide and the family line shrinks to a one-line strip.
## 1.0.2 — 2026-12-26
Go button beside the search/URL box. AI prompt box starts single-line and auto-grows as you type (Shift+Enter for new lines), pulling the page up. Removed our own page footer: the "Tab Wrider" bar at the very bottom is Chrome's own footer (added by Chrome 138+ under every extension new-tab page) and cannot be removed by the extension — hide it by right-clicking the bar ("Hide footer") or Customize Chrome → Footer → "Show footer on New Tab page" off. Hint added in Settings.
## 1.0.1 — 2026-12-26
Settings is now a modal overlay (Esc/backdrop close, focus trapped) instead of opening below the fold. Toolbar icon gets a popup: current mode/board, Open dashboard (bypasses redirect for that tab), open any board (with unreachable fallback), Settings deep link, redirect on/off toggle.
## 1.0.0 — 2026-12-26
First release: redirect boards + fallback, dashboard, AI launcher (prefill/clipboard), saved prompts, recent-chats strip, family widgets, style guide v1.0.
