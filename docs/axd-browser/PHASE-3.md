# AXD Browser — Phase 3: Profile management

Date: 2026-12-26
Branch: `axd-browser-v2`

## Done

- **Create/edit profile wizard:** the New profile and Edit profile dialogs are
  now a four-step wizard — **Basics → Browser/Device → Proxy → Review** — in
  the Phase 2 sapphire design system, with a step indicator (completed steps
  are clickable), Back/Continue navigation, per-step validation, and a
  review summary before anything is submitted. All existing fields and
  server validation are preserved and wired to the same create/edit APIs:
  name, custom NO., group/folder, account platform, tags, run-on-open,
  browser engine and Chrome version, fingerprint presets, screen, device
  platform, timezone, locale, cores, fingerprint seed (edit), block-images,
  extensions (edit), proxy (including paste-to-autofill, saved-proxy picker
  and proxy check), account credentials (edit) and the mobile-persona
  conversion warning (edit). Validation logic lives in pure helpers
  (`web/profile-wizard.ts`): device must be Windows/macOS/Linux, screen
  format/range, IANA timezone, BCP-47 locale, cores 1–64, proxy host/port
  together with a real port. Submitting re-validates every step and jumps
  back to the first invalid one. The review summary never shows proxy
  credentials or account secrets. Phase 4 mobile device presets slot into
  the Browser/Device step without restructuring.
- **Profile duplication (new):** "Duplicate profile" in each row's actions
  menu, backed by `POST /ui/api/profiles/:id/duplicate` (Local, legacy
  remote and Cloud modes). The copy is a brand-new isolated profile: fresh
  id and fingerprint seed/identity, name with a " copy" suffix (numbered if
  taken). Copied: group, account platform, engine/Chromium runtime, device,
  screen, proxy, timezone/locale and their manual flags, block-images,
  tags, extensions and stored account credentials. **Not copied:** cookies
  or session (the copy starts logged out with its own storage), measured
  fingerprints, display scale, the custom NO. serial, or a quarantined
  proxy error.
- **Bulk Create (new screen + sidebar item):** naming pattern with `{n}` /
  `{n:03}` placeholders (a pattern without one gets the number appended),
  starting number, count capped at **100 per run**, browser engine, desktop
  device (Windows/macOS/Linux/automatic), group assignment (existing group
  or a new group in Local mode), and proxy assignment: none, one shared
  proxy, or one saved-pool proxy per profile (handed out in pool order and
  removed from the pool only after that profile is created; the run is
  blocked up front if the pool is smaller than the count). A configuration
  preview table lists every profile before the run. Creation goes through
  the real create API one profile at a time — so Local, Cloud and legacy
  remote modes all work — with real progress (finished/total), a Stop
  button, and a per-profile success/failure result list. No simulated
  progress.
- **Navigation:** "Bulk Create" was added to the sidebar only because it now
  routes to a real screen. Mobile Profiles, Device Presets and Account &
  Subscription remain absent until their phases.

## Verification

- New tests: `web/profile-wizard.test.ts` (step validation, review
  summaries without secrets, bulk naming/preview/validation), duplication
  tests in `create.test.ts` and `ui.test.ts`, Phase 3 wiring assertions in
  `dashboard-ui.test.ts`.
- Targeted: `dashboard-ui`, `web/profile-wizard`, `create`, `web/i18n`,
  `ui` — all pass.
- Full suite: **2,300 pass, 8 skip, 19 fail** (Phase 2: 2,287 pass / 19
  fail; the +13 are the new Phase 3 tests). The 19 failures are the known
  pre-existing environment failures (missing `playwright-core` patch
  install, proxy-network tests, source-runtime tests, MCP catalog
  determinism) — the MCP catalog failure was verified to also fail on the
  Phase 2 head.
- Typecheck (`bun x tsc --noEmit`): only the pre-existing `playwright-core`
  module errors.
- The UI bundles cleanly (`bun build web/index.html`). Live visual QA on a
  real desktop build is still pending, as in Phase 2.

## Notes and limits

- This fork's `Profile` type has no notes field (upstream added one later),
  so duplication has no notes to copy; the wizard likewise has no notes
  field to show.
- Bulk creation is sequential by design: each profile is a real create
  request with its own result, and a failure never aborts the rest of the
  run. Very large batches belong to import, not this screen.
- Saved-pool proxy assignment is Local/Cloud only (the pool lives on this
  computer); in legacy remote mode the option is hidden.
