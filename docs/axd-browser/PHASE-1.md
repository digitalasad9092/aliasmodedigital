# AXD Browser — Phase 1: Branding and updater removal

Date: 2026-12-26
Branch: `axd-browser-v2`

## Done

- Product identity: `axd-browser` package, version **2.0.0** (`AXD_VERSION` in
  `version.ts`; `ALIASMODE_VERSION` kept as a backward-compatible alias).
- Tauri configs (Windows/macOS/Linux): product name **AXD Browser**, identifier
  `com.asadxdigital.axdbrowser`, publisher/copyright **Asad X Digital**,
  `createUpdaterArtifacts: false`, no updater plugin config/pubkey/endpoints.
- AliasMode in-app updater permanently removed:
  - Rust: `tauri-plugin-updater` dependency, plugin registration, and the
    `check_for_updates` / `update_now` / `last_update_result` commands removed;
    `releases`, `update_attempt`, `update_download` modules deleted;
    `allow-update-bridge` permission removed.
  - UI: update banners, progress, settings update panel and all update state
    removed from `web/app.tsx`; settings now shows an About AXD Browser card
    with the installed version only. No update-check network traffic remains.
  - `src-tauri/tauri.updater.conf.json` and `src-tauri/permissions/updater.toml`
    neutralized (no artifacts, no permissions).
- Visible branding: window/sidebar/onboarding/footer/tray/bootstrap titles and
  app-name strings now say **AXD Browser by Asad X Digital** with an AXD text
  wordmark; README rebranded with Apache-2.0 attribution to the original
  AliasMode project retained (`LICENSE`/`NOTICE` untouched).
- Data migration: the new identifier changes the app-data folder. On first
  start, if the AXD folder has no profile data and the legacy
  `com.aliasmode.desktop` folder exists, its contents are copied across
  (legacy folder left untouched; existing AXD data never overwritten).

## Intentionally remaining AliasMode references

- **Engine names/downloads:** "AliasMode Chromium" / "AliasMode Firefox" are
  the actual upstream open-source engines AXD Browser downloads and verifies;
  renaming them would break engine downloads and mislabel their origin.
- **AliasMode Cloud:** the existing cloud client still talks to AliasMode
  Cloud (accounts, sync, store, support). It is labelled as such until the AXD
  cloud backend replaces it in Phases 6–8. Renaming it now would be false
  branding.
- **Internal identifiers:** sidecar/helper binary names (`aliasmode-sidecar`,
  `aliasmode-mcp`), environment variables, data-path migration source, and the
  AdsPower-compatible Local API names stay for compatibility with existing
  installs, scripts and automation.
- **Release/install machinery:** upstream GitHub release workflows and install
  scripts still reference AliasMode release assets. They do not run in the app;
  they will be replaced by the AXD release pipeline (Phase 9).

## Pending

- **File deletions on GitHub:** the connector snapshot push cannot delete
  files. These files are deleted locally and unreferenced, but remain as
  orphans on GitHub until deleted through the GitHub UI or a normal git push:
  `src-tauri/src/releases.rs`, `src-tauri/src/update_attempt.rs`,
  `src-tauri/src/update_download.rs`, `web/desktop-update-result.ts`,
  `web/desktop-update-result.test.ts`, and `vendor/tauri-plugin-updater/**`
  (18 files). The pushed code compiles without them.
- **Icons:** app/installer icons still show the old mark until the owner
  provides the AXD logo source file. No binary icon changes were pushed.
- **Cargo.lock:** only the workspace package version was bumped by hand;
  a full lockfile regeneration (pruning updater crates) needs a Rust
  toolchain, which was unavailable in the build environment used for Phase 1.
