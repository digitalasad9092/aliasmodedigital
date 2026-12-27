# AXD Browser — test-build fixes, round 6 (build #10 retest, 2026-12-27)

User retest of build #10: mobile window edge-to-edge confirmed (side gap
gone). Four points raised; fixes below. No emulation banner in the UI, no
real-phone-OS claim, legitimate device-signal consistency only.

## 1. Mobile Profiles sidebar entry removed

All Profiles already filters Desktop/Mobile, so the separate left-sidebar
"Mobile Profiles" menu and its page/route are removed (`web/app.tsx`,
`web/device-presets-ui.tsx`). Parity verified in All Profiles with the
Mobile filter active: per-row + select-all checkboxes, bulk
open/close/move/trash, and the Cloud edit-permission gate
(`selectedEditable`) all already exist there. Creating a mobile profile
still works via the wizard Device choice and Bulk Create. The Help
"Mobile profiles are emulation" card now links to the filtered roster
("View mobile profiles") instead of the removed page.

## 2. Wizard step 2 compact + device icon cards

Root cause of the big empty gap: `.axd-wizard-modal .fld { flex: 1 1 180px }`
also matched fields stacked directly in the column modal body, where the
flex basis became a ~180px tall empty area. The rule is now scoped to
`.fld-row > .fld`. Modal padding/gaps tightened (16px/22px, 12px gap),
browser cards shorter (64px), fingerprint preset box compact when no
presets are saved (hint hidden, tighter padding); modal height follows
content and scrolls only on short viewports.

Device selection is now icon cards like browser selection — Desktop
(monitor), Android (phone), iOS (phone), Tablet — in a 4-column grid
(2 on narrow screens) with selected state, `radiogroup`/`radio`
semantics, `aria-checked`, and arrow-key navigation. The shared
`DevicePresetPicker` component means wizard, edit wizard, and Bulk
Create all get the cards; the dropdown is gone.

## 3. White blank window on profile open

Diagnosis: a fresh Chromium launch opened on a blank/new-tab page while
fingerprint capture, search-provider setup, and session/cookie injection
ran before the first navigation — seconds of white. Fixes:

- Fresh interactive launches (not session restore, not headless, not
  automation) open on a branded AXD sapphire splash page
  (`AXD_STARTUP_SPLASH_URL` in `cdp.ts`, passed by `launcher.ts`
  buildArgs). The first startup navigation replaces the splash tab
  (`openChromiumPages` treats it as blank); it carries no profile data.
- Mobile tabs get `Emulation.setDefaultBackgroundColorOverride`
  (AXD sapphire) so new tabs do not flash white either.
- Mobile overrides now apply via `Target.setAutoAttach` with
  `waitForDebuggerOnStart` (see point 4), removing the 500 ms poll delay
  before a new tab is emulated.

Honest limit: engine startup time itself remains; the window now shows
AXD branding during it instead of white. Firefox launches are unchanged.

## 4. Mobile X login "temporarily limited" vs desktop reaching password

Inconsistencies found and fixed (legitimate consistency only):

1. **UA Chrome version vs engine**: Android presets claimed
   `Chrome/126` while the AXD Chromium engine is 159 (CloakBrowser 146) —
   UA/client hints disagreed with the kernel's actual feature set.
   Presets now default to 159, and at launch the watcher rewrites the UA
   and client-hints brands/fullVersionList to the launching engine's
   major (`chromeMajor` from `launcher.ts`: 159 / 146). Existing
   profiles are corrected at launch even if their stored UA is old.
2. **Viewport widened away from the device model**: the round-5 gap fix
   widened a Pixel 8 viewport/screen 412→~484px, a screen no such phone
   has. Replaced with `Emulation.setDeviceMetricsOverride` page `scale`
   (innerWidth ÷ preset width): the true 412×915 viewport/screen is
   reported and renders edge-to-edge in the clamped ~500px window.
   Layout height shrinks by the same factor so the scaled page fits the
   window height (innerHeight < screen.height matches real phones).
   Tablets unchanged.
3. **Accept-Language shape**: the bare profile locale (`ur-PK` alone,
   which no real browser sends and which forced X into Urdu while the
   desktop profile showed English) is expanded like real Chrome:
   `ur-PK,ur;q=0.9,en-US;q=0.8,en;q=0.7` (`acceptLanguageForLocale`).
   Locale/timezone themselves still come from the profile, same defaults
   as desktop; nothing mobile-specific forces a different locale.
4. **Headers before first request**: overrides were applied by 500 ms
   polling, so a new tab's first requests could leave with the desktop
   UA and switch to mobile mid-load. `Target.setAutoAttach` with
   `waitForDebuggerOnStart: true` now pauses each new target, applies
   the emulation commands, then releases it in a `finally`
   (`Runtime.runIfWaitingForDebugger`); non-page targets are released
   untouched. Polling remains only as a 2 s reconciliation fallback.
   Trade-off: targets other CDP clients create pause for the
   milliseconds of apply/release.
5. **Self-check**: `validatePresetConsistency` verifies UA model vs
   client-hints model, UA/brand major vs engine, viewport vs screen,
   DPR/touch sanity, Mobile-token/category agreement, and locale/
   timezone validity. It runs at preset application (generation) and is
   tested for every preset at both engine majors.

Remaining engine limits (documented in Help, not spoofed): WebGL, fonts,
and hardware signals come from the desktop engine persona
(`platformOs` stays windows/macos/linux); an iOS Safari UA inside
Chromium carries no Chromium client hints, so Android is recommended
for social logins (Help only). A "temporarily limited" login can also
be account/IP rate-limiting — the retest used no proxy and repeated
attempts; waiting, or a proxy whose location matches the profile
timezone/language, helps more than retrying. No login bypass is
promised.

## Tests

Targeted: device-presets, mobile-emulation (incl. auto-attach
apply-before-release ordering and scale fit), axd-mobile-profiles,
dashboard-ui, cdp (splash tab replacement), launcher (splash only on
fresh interactive launches), web bundle — all passing. Full suite
result recorded in the commit message / report vs the round-5 baseline
of 2,337 pass / 8 skip / 19 pre-existing environment failures.
