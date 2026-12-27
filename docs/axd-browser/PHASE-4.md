# AXD Browser — Phase 4: Advanced mobile profile system

> **Superseded 2026-12-27 (round 7):** the user asked for mobile profiles
> to be removed completely. The feature described below no longer exists
> in the app: no device picker, no filter tabs, no emulation watcher.
> Existing mobile-preset profiles normalize to desktop profiles on load
> with data/logins preserved. See `TESTBUILD-FIXES-7.md`. This file is
> kept as the historical record of the Phase 4 work.

Date: 2026-12-26
Branch: `axd-browser-v2`

## Emulation, not a real mobile OS — read this first

AXD mobile profiles are **mobile browser emulation for device testing**.
The desktop browser engine runs underneath; AXD layers an emulated
viewport, device pixel ratio, touch input and a mobile user-agent on top
of it. This is **not** a real Android or iOS device or operating system:

- There is no Android/iOS kernel, no mobile app store, no telephony,
  carrier, sensors, or real device hardware.
- The engine's own fingerprint persona stays a **desktop** persona. The
  Chromium engine's `--fingerprint-platform` flag only accepts
  `windows` / `macos` / `linux`; AXD never passes `android`/`ios` to it.
- Sites see a phone/tablet-sized viewport, touch points and a mobile
  user-agent, which is what responsive-layout and mobile-web testing
  needs. It is not a tool for disguising a desktop browser as a phone to
  evade detection, and no anti-detection/anti-bot mechanism was added.

The UI states this wherever a mobile preset can be chosen (wizard,
Bulk Create, Mobile Profiles, Device Presets).

## Done

- **Device presets module** (`device-presets.ts`, shared by server and
  web UI, unit-tested): Android Phone (Pixel 8 class, Galaxy S24 class),
  Android Tablet (Pixel Tablet class), iPhone (15 Pro, SE), iPad (Air,
  Pro 11"), and Windows/macOS/Linux desktop presets. Each preset carries
  id, label, category (mobile/tablet/desktop), OS family
  (android/ios/windows/macos/linux), screen size, viewport, device pixel
  ratio, touch/maxTouchPoints, and a realistic user-agent for emulation
  testing. Locale/timezone stay on the existing profile fields.
- **Profile model:** new optional `Profile.devicePreset` field,
  backward compatible. Persisted in SQLite as an additive
  `device_preset` column (existing databases migrate in place; old
  profiles read back with no preset). `platformOs` remains the desktop
  engine persona — a mobile preset never stores `android`/`ios` there.
  Unknown preset ids are rejected loudly at create/edit/import instead
  of being silently dropped. The preset is carried by duplication,
  fresh identity, portable export/import, flat txt/xlsx export
  (`device_preset` column) and update files. The roster API exposes
  `devicePreset`, `mobileEmulation`, and `deviceOs` (`android`/`ios` for
  mobile/tablet presets), so the Phase 2 Device column and
  All/Desktop/Mobile tabs are truthful.
- **Create/edit wizard:** the Browser/Device step gains a device preset
  picker grouped Mobile/Tablet/Desktop with screen/DPR/touch details.
  Selecting a preset sets the screen (and desktop persona for desktop
  presets); selecting a mobile/tablet preset shows the emulation notice
  and the Firefox limits. The review step labels the device
  "… (mobile emulation)". **Bulk Create** gains the same preset picker;
  its preview shows the emulation label and each created profile carries
  the preset.
- **Mobile Profiles screen + sidebar item:** lists only AXD
  mobile/tablet emulation profiles (real roster data, real count in the
  sidebar) with working Open/Close/Edit and Create-mobile-profile
  actions. Legacy imported mobile personas without a preset are counted
  separately with an explanation — they are not presented as working
  mobile profiles. **Device Presets screen + sidebar item:** every preset
  from the shared module with screen/viewport/DPR/touch/user-agent and a
  Create-profile-from-preset action that opens the wizard prefilled.
- **Chromium launch emulation** (`mobile-emulation.ts` + launcher
  integration): when a mobile/tablet preset Chromium profile launches, a
  CDP watcher starts as soon as the browser's debug endpoint is ready —
  before startup navigation — and applies, per page target:
  `Emulation.setDeviceMetricsOverride` (viewport width/height,
  deviceScaleFactor = preset DPR, `mobile` flag, screen size),
  `Emulation.setTouchEmulationEnabled` (maxTouchPoints), and
  `Emulation.setUserAgentOverride` (preset user-agent). The window opens
  device-shaped. Existing tabs are covered immediately; new tabs are
  discovered by polling `Target.getTargets` every 500 ms and covered
  then. The watcher stops when the launch ends and restarts for a
  browser adopted after an app restart. Emulation failure is logged and
  never fails the launch.
  - **Tab-coverage limits (honest):** a brand-new tab can briefly render
    at desktop size before the next poll applies the override (≤500 ms).
    AXD deliberately does not use `Target.setAutoAttach` with
    wait-for-debugger, which would pause targets other CDP clients
    create (automation, fingerprint capture) and could hang tabs if the
    watcher died. Browser-internal pages (`chrome://…`) may reject the
    override and are skipped. Workers/popups are not separate page
    targets and inherit their page's emulation as the engine allows.
  - The launch fingerprint capture runs after the watcher starts, so a
    captured sample may reflect the emulated viewport/user-agent.
- **Firefox:** genuinely supported parts only — preset screen size,
  window size, user-agent and `navigator.maxTouchPoints` are written
  into the saved Firefox config and re-applied at launch. Firefox has no
  equivalent of the CDP device-metrics/DPR/touch emulation here, so
  **device pixel ratio is not emulated on Firefox** and the UI/docs say
  Chromium is recommended for mobile/tablet emulation. No fake support.
- **No more desktop conversion for AXD mobile profiles:** create, edit,
  import, duplication and the convert-mobile endpoint all preserve
  mobile-preset profiles. The legacy behaviour is unchanged for imported
  mobile user-agents **without** an AXD preset: they still cannot launch
  as a phone and are offered conversion to a desktop persona.

## How to create a mobile profile

1. Sidebar → **Mobile Profiles** → **Create mobile profile** (or
   **Device Presets** → pick a device → **Create profile**, or
   **New profile** → Browser/Device step → Device preset).
2. Choose a Mobile/Tablet preset (Chromium recommended), set group/proxy
   as usual, review — the Device row says "(mobile emulation)" — and
   create.
3. Open it from Mobile Profiles or All profiles. It launches in a
   device-shaped window with the emulated viewport, touch and
   user-agent applied to its tabs.
4. Bulk: **Bulk Create** → choose a device preset → preview → run.

## Verification

- New tests: `device-presets.test.ts` (preset catalogue, apply/clear,
  CDP payload construction), `mobile-emulation.test.ts` (watcher applies
  emulation to existing and newly appearing tabs over a fake CDP socket,
  ignores non-page targets, stops cleanly), `axd-mobile-profiles.test.ts`
  (create desktop/mobile/Firefox presets, unknown-preset rejection,
  duplication + fresh identity carry, SQLite persistence/clearing and
  additive migration from a pre-Phase-4 database, roster
  `deviceOs`/`mobileEmulation` vs legacy `mobilePersona`, portable and
  flat export/import carry), wizard/bulk preset tests in
  `web/profile-wizard.test.ts`, Phase 4 wiring assertions in
  `dashboard-ui.test.ts` (Phase 2/3 assertions updated where Phase 4
  legitimately supersedes them).
- Targeted: presets, emulation watcher, mobile profiles, wizard,
  dashboard-ui, i18n, create, ui, parse, portable-profile, fingerprint,
  cloud-profile-editor, cloud-browser, firefox-config, store, launcher —
  all pass.
- Full suite: **2,323 pass, 8 skip, 19 fail** (Phase 3 baseline was
  2,300/8/19; the +23 are Phase 4 tests). The 19 failures are the known
  pre-existing environment failures: missing `playwright-core` patch
  install, proxy-network tests, source-runtime tests, and MCP catalog
  determinism. No new failures.
- Typecheck (`bun x tsc --noEmit`): only the pre-existing
  `playwright-core` module errors. UI bundle (`bun build
  web/index.html`) builds cleanly.
- **Not live-verified:** no real Chromium/Firefox binary was launched in
  this environment, so the CDP emulation watcher is verified by unit
  tests against a fake CDP socket and by the pure payload tests, not by
  opening a real browser window. First real-device check should confirm:
  phone-sized viewport + DPR in DevTools, touch points, mobile
  user-agent, and new-tab coverage timing.

## Pending / known limits

- Engine-level mobile personas (a true Android/iOS fingerprint platform)
  remain impossible with the current engines; that is an engine project,
  not an app setting, and is not claimed here.
- Phase 1 orphaned updater files still await deletion on GitHub (the
  snapshot push cannot delete): `src-tauri/src/releases.rs`,
  `src-tauri/src/update_attempt.rs`, `src-tauri/src/update_download.rs`,
  `web/desktop-update-result.ts`, `web/desktop-update-result.test.ts`,
  `vendor/tauri-plugin-updater/**` (18 files).
- AXD icons still pending the logo source file.
- Live visual QA of the new screens in the desktop shell is still
  pending (headless screenshot capture is restricted here).
