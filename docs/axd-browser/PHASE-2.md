# AXD Browser — Phase 2: GUI redesign (first milestone)

Date: 2026-12-26
Branch: `axd-browser-v2`

## Done

- **Design system (`web/styles.css`):** premium white/sapphire tokens for the
  light theme (the default) and a matching sapphire dark theme, driven by the
  existing theme mechanism (`web/theme.ts`, `data-theme` on `<html>`, system
  preference resolved by the app). Electric-blue primary buttons, modern
  cards with subtle blue-tinted shadows, larger radii, polished
  hover/transition states on buttons, inputs, nav, tabs and table rows.
- **Sidebar:** deep sapphire-blue gradient sidebar in both themes with the
  AXD wordmark, "by Asad X Digital" tagline, gradient active nav item and
  count pills. Navigation only lists real existing screens: Dashboard,
  All profiles, Agent, Shared with me (Cloud), Proxies, Scripts, Extensions,
  Services, Groups/Folders, Support, Trash, Help, Settings. No menu items
  were added for later-phase features (Mobile Profiles, Bulk Create, Device
  Presets, Account & Subscription).
- **Dashboard home:** hero inspired by the approved references — AXD Browser,
  "Your Digital World. Your Control.", Create New Profile / Import actions
  wired to the real create/import flows — above the same profile roster.
  "All profiles" in the sidebar shows the plain roster without the hero.
- **Stat cards from real data only** (`web/dashboard-stats.ts`, unit-tested):
  Total Profiles (with desktop/mobile split), Running Now, Groups/Folders
  (with Chromium/Firefox split), With Proxy (and without), and a truthful
  Workspace card (Local — profiles stay on this computer / Cloud).
- **Profile table:** new Browser, Device and Status columns beside the
  existing No./Name/Group/Platform/Tags/Proxy/Action columns, all sortable
  and toggleable in the column chooser. Device is Windows/macOS/Linux/
  Android/iOS, derived server-side in `ui.ts` (`deviceOs`) from the stored
  platform or user-agent — the raw UA is never exposed, and an unknown
  device shows "—" instead of a guess. Status is Running / Ready / In use
  from real profile state. Launch/edit/delete and all row actions are
  unchanged.
- **All / Desktop / Mobile filter tabs** above the roster with real counts;
  they compose with the existing group, shared-only and search filters, and
  "Clear filters" resets them.

## Intentionally omitted from the reference design

- Revenue, Active Users, Active Plans / Pro Plan subscription card, Upgrade
  to Pro, analytics chart and recent-activity feed: no data source exists
  until the AXD cloud backend (Phases 6–8). They were replaced with real
  local status, never hardcoded sample numbers (a test asserts the sample
  figures cannot reappear in the dashboard source).
- Watch Tutorial button: no tutorial exists yet, so no dead button.
- Mobile Profiles / Bulk Create / Device Presets / Account & Subscription
  nav items: those features arrive in Phases 3–4 and 6–8.

## Verification

- Targeted tests: `dashboard-ui`, `web/dashboard-stats`, `web/theme`,
  `web/i18n` — 88 pass, 0 fail.
- Full suite: 2,287 pass, 8 skip, 19 fail. The failures are the known
  pre-existing environment failures (missing `playwright-core` patch
  install, proxy-network tests, source-runtime tests) — Phase 1 recorded
  2,279 pass / 21 fail on the same environment; no UI regressions.
- Typecheck (`bun x tsc --noEmit`): only the pre-existing
  `playwright-core` module errors.
- The UI bundles cleanly (`bun build web/index.html`). A live screenshot
  could not be captured in the build sandbox (headless Chromium is
  restricted there and the source runtime needs the Playwright install),
  so visual QA on a real desktop build is still pending.

## Remaining GUI work

- Screen-by-screen redesign of Proxies, Scripts, Extensions, Services,
  Settings, Trash and Agent pages to the same card language (Phase 5).
- Create/edit profile wizard styling (Phase 3) and mobile device presets
  (Phase 4).
- Final AXD logo/icon assets once the owner provides the source file.
- Analytics/recent-activity cards once real event data exists.
