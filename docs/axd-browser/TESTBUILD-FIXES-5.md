# AXD Browser — Windows test-build fixes, round 5 (mobile improvements)

Date: 2026-12-26
Branch: `axd-browser-v2`
Trigger: user retested build #9. Confirmed good: Mobile Profiles spacing,
Agent absent, single AXD sidebar brand. Still wrong: mobile window side
gap; Mobile Profiles table had no selection checkboxes; the technical
emulation banner looked unprofessional and must not be shown.

## 1. Mobile window side gap — root cause and fix

Screenshot: Android profile window ~500px wide, page content 412px,
~85px dark blank strip on the right. Round 3 tried to resize the window
to viewport + frame (428px). That cannot work on Windows: **Chromium
enforces a minimum window width of ~500px**, wider than every phone
viewport (360–412px), so the resize was clamped and the strip stayed.
A second bug compounded it: the frame was measured *after* applying the
device-metrics override, when `innerWidth` already reports the emulated
width, corrupting the outer−inner frame measurement.

Fix (`mobile-emulation.ts`): measure the true frame before applying the
override, resize to viewport + frame, **verify** the resulting bounds
(`Browser.getWindowBounds`), and if the engine clamped the width wider,
widen the emulated viewport — and screen width with it, so
`innerWidth <= screen.width` stays consistent — to the actual inner
width (e.g. Pixel 8: 412 → 484px in a 500px window). Commands are
re-applied to all live sessions; new tabs get the adapted set. Height,
DPR, touch, UA and client hints stay the preset's. Tablets (800px+)
fit exactly and keep the preset viewport untouched. Adaptation is
capped (+160px) so a maximized/dragged window never invents a huge
"phone". Honest limit: manually dragging the window wider after launch
can bring the strip back; relaunching refits.

Also: a browser adopted after an app restart no longer gets the desktop
window-fit watcher on top of the emulation watcher (they fought over
bounds); launch already excluded mobile profiles.

## 2. Viewports audited — presets were already correct

| Preset | Viewport (CSS px) | DPR | Touch | UA model |
|---|---|---|---|---|
| Pixel 8 class | 412×915 | 2.625 | 5 | Pixel 8, Android 14 |
| Galaxy S24 class | 360×780 | 3 | 5 | SM-S921B, Android 14 |
| iPhone 15 Pro class | 393×852 | 3 | 5 | iPhone, iOS 17.4 |
| iPhone SE class | 375×667 | 2 | 5 | iPhone, iOS 17.4 |
| Pixel Tablet class | 800×1280 | 2 | 5 | Pixel Tablet |
| iPad Air class | 820×1180 | 2 | 5 | iPad |
| iPad Pro 11 class | 834×1194 | 2 | 5 | iPad |

No preset values changed. The only width change is the runtime
adaptation above, forced by the engine's minimum window width.

## 3. Selection checkboxes on Mobile Profiles

Per-row checkbox, header select-all with indeterminate state, selected
count, Clear selection, and bulk **Open / Close / Move to Trash**
reusing the All Profiles handlers (`bulkRun`/`deleteSelected`, now
id-scoped so a Mobile delete never touches selections made elsewhere;
Cloud delete keeps its edit-permission gate). Selection is the shared
profile selection set. Keyboard/aria labels on every control.

## 4. Emulation banner removed from user-visible UI

The "Mobile emulation for device testing…" banner is gone from the
Mobile Profiles page and from the device picker (wizard + Bulk Create);
empty-state and device labels no longer say "emulation" ("Create
Android profile", device column "Android"). One short functional note
remains only for Firefox (screen/window/UA only, DPR+touch need
Chromium). Factual limits stay documented in Help. No claim anywhere
that a profile is a real phone/OS.

## 5. Consistency features implemented (legitimate emulation only)

- CDP `Emulation.setTimezoneOverride` + `setLocaleOverride` from the
  profile's timezone/locale (validated; invalid values dropped), so
  page time and `navigator.language` agree with the profile and its
  Accept-Language/client hints. Applied to every tab incl. new tabs.
- Device metrics now carry portrait `screenOrientation` and position.
- Existing, verified still in place: per-profile stable preset,
  bulk rotation, UA + client-hints metadata + acceptLanguage,
  touch/maxTouchPoints, DPR, overrides on new tabs via polling,
  session restore refit.

Deferred, with reasons:
- `setHardwareConcurrencyOverride`: the engine fingerprint persona
  already owns hardware concurrency (attestation expects its value);
  overriding it per preset would create a new inconsistency.
- `prefers-color-scheme`: profiles have no color-scheme setting to
  mirror; inventing one is a product decision, not a fix.
- Script injection (`addScriptToEvaluateOnNewDocument`) for
  maxTouchPoints etc.: CDP touch emulation already covers it; no
  plugin/WebGL/canvas spoofing (out of bounds per user constraint).
- Firefox DPR/touch: engine limit, stated in UI note + Help.

## Verification

- Targeted: mobile-emulation (incl. clamped-window adaptation,
  measure-before-override ordering), device-presets (timezone/locale/
  adapted width), dashboard-ui (banner absent, checkboxes/bulk wired,
  Cloud delete gate), axd-mobile-profiles, axd-testbuild-fixes.
- Full suite and UI bundle: see commit report.
- Not live-verified on Windows from this environment: edge-to-edge
  mobile window, checkboxes/bulk actions, banner absence. Needs the
  next test build + user retest (install, open Android profile, check
  no side strip on X/Google; select mobile profiles and bulk open).
