# AXD Browser — Windows test-build fixes

Date: 2026-12-26
Branch: `axd-browser-v2`
Trigger: user installed Actions run #4 (@ `23c4149`) on Windows and reported
seven issues. All are addressed here.

## Fixes

1. **AXD icon.** New sapphire rounded-square icon with a white AXD mark
   (`src-tauri/icons/icon.{png,ico,icns}`). Because the branch sync path
   cannot be relied on for binaries, the icons are also embedded as base64
   in `scripts/axd-icons.ts`; `prepare-{windows,macos,linux}-bundle.ts`
   call `writeAxdIcons()` before `tauri build`, so the CI-built installer,
   executable, shortcuts and tray carry the AXD mark.
2. **Telegram popup removed.** The AliasMode Telegram join prompt, the
   Support AliasMode nav/panel/prompt/settings card, the Services
   marketplace page, the NobleProxy buy-proxy offers (sidebar cart, profile
   dialog, Proxies page, import offer, store link mode) and the Xreacher
   outreach offer are all removed from the UI, and their external URLs are
   removed from the desktop shell allowlist. No fake AXD support or proxy
   store replaces them; the Proxies screen manages the user's own proxies,
   and Help points at real in-app screens. AliasMode Cloud functionality
   labels remain until the AXD cloud (Phases 6–8) replaces them, and the
   Apache-2.0 attribution remains in About/Help.
3. **No automatic profile import.** `migrate_legacy_data_dir` is deleted.
   AXD Browser starts fresh in its own folder
   (`%APPDATA%\com.asadxdigital.axdbrowser`) and never reads or copies the
   AliasMode folder automatically. Manual import features are unchanged.
   To clear data copied by the earlier test build, delete
   `%APPDATA%\com.asadxdigital.axdbrowser` before launching the new build.
4. **Mobile profile launch.** Three launch-path defects fixed:
   - Applying a mobile/tablet preset now pins the desktop engine persona
     (`platformOs`) to the host OS. A leftover macOS persona made the
     Chromium runtime refuse to launch on Windows
     (`chromium155_macos_on_windows` preflight), which is how a new mobile
     profile could fail to open; the preflight also exempts emulation
     profiles now.
   - Mobile emulation profiles no longer pass phone-sized
     `--fingerprint-screen-width/height` flags to the desktop engine; the
     CDP device-metrics override supplies the emulated screen/viewport.
   - The device-shaped window has a 420px minimum width, and launch
     errors render in a sticky `role="alert"` banner so a failure cannot
     scroll away unseen.
   Not live-verified on Windows from this environment; needs the next
   test build to confirm a mobile profile opens.
5. **Engine naming.** User-visible engine labels are "AXD Chromium" /
   "AXD Firefox" (wizard, roster, Settings). Internal engine ids and
   download sources are unchanged.
6. **Wizard polish.** Create/edit wizard modal is wider (700px), field
   rows wrap instead of squeezing, inputs are full-width with
   `min-width: 0`, step tabs wrap 2×2 on narrow windows, review rows
   stack on small screens, and the modal goes near-full-screen below
   720px. Light/dark use the existing design tokens.

## Verification

- New regression tests: `axd-testbuild-fixes.test.ts`.
- Targeted suites (dashboard-ui, store, proxies, i18n, phase5, launcher,
  device-presets, fingerprint, wizard, mobile profiles/emulation) pass.
- Full suite and UI bundle results are recorded in the commit/PR notes
  for this change; pre-existing environment failures are unchanged from
  the Phase 5 baseline.
