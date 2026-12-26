# AXD Browser — Phase 5: Remaining desktop screens

Date: 2026-12-26
Branch: `axd-browser-v2`

## Done

- **Consistency layer (`web/styles.css`, "AXD Phase 5"):** Proxies, Scripts,
  Extensions, Agent/Automation, Services, Trash, Support/Community prompts,
  Settings and Help now share the Phase 2 sapphire card language — white/
  sapphire surfaces in light mode (default), matching dark surfaces,
  electric-blue primaries, soft shadows, consistent page intros, table
  headers/row hover, chips, modals, toasts/notices and empty states, plus a
  responsive pass at ≤860px (stacked intros, 2-column proxy stats, wrapping
  settings rows). All existing flows are preserved: proxy search/filter/
  bulk tools, script library/run/schedules, extension install/assign/group
  defaults, agent chats, services links, trash restore, support panel.
- **Extensions:** installed list gains real search and All/Chrome/Firefox
  engine filtering over the existing registry data, with a "No extensions
  match" empty state. Install-from-store, ZIP/CRX/XPI upload, assignment and
  group defaults are unchanged.
- **Settings (General):** new **Browser engines** card with real data only —
  default engine for new profiles, host OS, Chromium/Firefox profile counts
  from the roster, Chromium runtime availability from app-mode, and live
  engine-download count. There is no engine store/install API in the
  architecture (engines download and verify on first use), so no fake
  install buttons or fabricated versions are shown; that gap is stated in
  the card. New **Storage** card: real data folder (health `root`), log
  folder, profile count, and free space on the profile drive when reported.
  **About** expanded: installed version, Digital Asad / Asad X Digital,
  Apache-2.0 upstream attribution, and the truthful note that this build
  does not check for updates. Appearance/theme, language, Services
  visibility and close-to-tray controls are unchanged and all work.
- **Help & Support:** the sidebar Help item now opens a real page instead of
  only a popover — getting started, mobile-emulation explanation and limits
  (including the Firefox DPR limit), the real keyboard shortcuts (`/` focus
  search, `Esc` close/clear), troubleshooting pointing at Proxies/Trash and
  Settings > Developer logs, installed version and workspace mode, and an
  honest upstream section: AliasMode Cloud/support/community belong to the
  upstream team until AXD cloud launches, and there is no AXD ticket system
  yet. Buttons navigate to real screens; no fake tickets or tutorials.
- **Truthful renames:** Agent empty state now says "while you use AXD
  Browser". AliasMode Cloud, AliasMode AI, Support AliasMode, Services
  member deals and the Telegram group keep their upstream names because
  those services are still AliasMode's until Phases 6–8.
- **i18n:** new strings go through `t()` and fall back to English in
  zh-CN/zh-TW/ru-RU until translated (the existing pattern). Four dead keys
  from the removed Help popover / renamed Agent string were removed from
  all three locale files so the stale-key test stays green.

## Verification

- New `axd-phase5.test.ts` (4 tests): Help page content/no fake tickets,
  Settings real engine/storage data and no update UI, Extensions
  search/filter with preserved flows, Phase 5 CSS layer and truthful
  renames. Targeted run (phase5 + dashboard-ui + i18n + proxies + scripts +
  trash + support + community): all pass after updating three stale
  dashboard-ui assertions that pinned the old Help popover/view union.
- Full suite: **2,326 pass, 8 skip, 20 fail** in one loaded run vs Phase 4
  baseline 2,323/8/19. That is Phase 4's 2,323 + 4 new Phase 5 tests − 1 flaky failure;
  the one extra failure
  was `hot rollback journals…` (migration), which passes in isolation
  (21/21) and is unrelated to these UI changes — a load flake. The other 19
  are the known pre-existing environment failures (playwright-core install,
  proxy-network, source-runtime, MCP catalog determinism).
- Typecheck (`bun x tsc --noEmit`): only the pre-existing
  `playwright-core` module errors. UI bundle (`bun build web/index.html`)
  builds cleanly (52 modules).
- **Visual QA pending:** no screenshot could be captured in this
  environment; screens need a check in a real desktop build (light + dark,
  narrow window) before release.

## Pending / known limits

- No Browser Engines install/version API exists; Settings shows the real
  status data available and documents the gap instead of fabricating it.
- AXD icons still pending the logo source file.
- Phase 1 orphaned updater files still await deletion on GitHub (snapshot
  push cannot delete): `src-tauri/src/releases.rs`,
  `src-tauri/src/update_attempt.rs`, `src-tauri/src/update_download.rs`,
  `web/desktop-update-result.ts`, `web/desktop-update-result.test.ts`,
  `vendor/tauri-plugin-updater/**` (18 files).
- Cloud website/admin/subscriptions/payments/licensing remain Phases 6–8.
