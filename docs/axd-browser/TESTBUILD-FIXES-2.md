# AXD Browser — Windows test-build fixes, round 2

Date: 2026-12-26
Branch: `axd-browser-v2`
Trigger: user retested Actions run #5 (@ `3a200ca`) with screenshots.
Confirmed working: AXD icon (setup/title/taskbar), dashboard, AXD Chromium
labels, mobile profile launches.

## Fixes

1. **Installer sidebar/header bitmaps.** `windows/sidebar.bmp` (164×314) and
   `windows/header.bmp` (150×57) were still the "AliasMode by Xreacher"
   artwork. Regenerated AXD-branded (sapphire, AXD mark, "AXD Browser / by
   Asad X Digital / Your Digital World. Your Control."), embedded as base64
   in `scripts/axd-icons.ts` (`writeAxdInstallerImages`) and written by
   `prepare-windows-bundle.ts` before `tauri build`, like the icons.
2. **Profiles still showing.** Code verified clean: no path reads or copies
   `com.aliasmode.desktop` (only comments and a path-format unit test
   mention it); the sidecar state root is the AXD app-data folder only.
   The 30 profiles are the data copied by the first test build into
   `%APPDATA%\com.asadxdigital.axdbrowser`, which persists until deleted.
   User steps: quit AXD fully (including tray: close dialog → Quit),
   delete that folder, launch → empty profile list. The uninstaller
   already has a "delete app data" checkbox.
3. **Close dialog / native strings.** "Close AliasMode?" and every other
   user-visible Rust string (shutdown, tray, sidecar service dialogs,
   MCP launcher errors) now say AXD Browser. Credential-store target
   names (`AliasMode/…`) and AliasMode Cloud labels stay for compatibility
   until the AXD cloud replaces them; About keeps Apache-2.0 attribution.
4. **Desktop shortcut icon.** Root cause: the installer updated the old
   shortcut's target but not its icon location, so it kept the AliasMode
   icon. `installer.nsi` now always recreates desktop + start-menu
   shortcuts with the icon explicitly from the current executable.
   If an old shortcut still shows the old icon after reinstalling, delete
   it and reinstall (Windows icon cache).
5. **Binary names / antivirus prompts.** Renamed: main binary
   `axd-browser`, sidecar `axd-sidecar`, MCP helper `axd-mcp`, bundled and
   runtime-downloaded Firefox executable `axd-firefox.exe` (hash verified
   before rename; macOS .app bundle name unchanged to keep its seal).
   Chromium engine binary is already `chrome.exe`. Cargo metadata now
   carries AXD Browser / Digital Asad. Honest limit: the unsigned ~547 MB
   installer will still trigger antivirus/SmartScreen scanning until
   code-signing (Phase 9); prompts will no longer name AliasMode files.
   Note: `.github/workflows/*` still reference the old binary names
   (workflow files cannot be pushed from here) and need updating when
   workflow access is available; the Windows build workflow itself only
   runs prepare + tauri build and is unaffected.
6. **Simple device choice.** Wizard and Bulk Create now offer only
   Desktop / Android / iOS / Tablet. Device models/presets are internal:
   the preset is assigned automatically and rotated across bulk-created
   profiles. The Device Presets screen and nav item are removed.
   Existing preset profiles keep working; rosters show
   Android/iOS/Tablet/Desktop. Emulation-not-a-real-OS notice kept.
7. **Mobile header consistency.** Chromium mobile emulation now sends
   full `userAgentMetadata` with the UA override so Sec-CH-UA,
   Sec-CH-UA-Mobile, Sec-CH-UA-Platform and Sec-CH-UA-Model agree with
   the emulated device, plus `acceptLanguage` from the profile locale.
   Android carries the Chrome brand list parsed from its UA; iOS (Safari
   UA) sends empty brand lists — Safari sends no Chromium client hints —
   with platform/mobile/model agreeing. Viewport/DPR/touch/screen were
   already consistent. This is standard device-emulation consistency,
   not fingerprint spoofing or bot evasion. Documented in Help.

## Verification

- Targeted suites pass (device-presets incl. new choice/metadata tests,
  mobile-emulation, profile-wizard, dashboard-ui, prepare-windows-bundle,
  firefox-install, desktop-runtime, version).
- Full suite: 2,334 pass / 8 skip / 19 fail; pre-existing environment failures
  unchanged from the 2,333 pass / 8 skip / 19 fail baseline.
- Not live-verified on Windows from this environment: installer bitmaps,
  shortcut icon refresh, renamed binaries, mobile header behaviour in a
  real launch. Needs the next test build.
