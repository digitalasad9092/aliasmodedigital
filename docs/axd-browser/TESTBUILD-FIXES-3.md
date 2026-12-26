# AXD Browser — Windows test-build fixes, round 3

Date: 2026-12-26
Branch: `axd-browser-v2`
Trigger: user retested Actions run #7 (@ `d2f4c49`) with screenshots
(Mobile Profiles empty state, Agent page, mobile profile window open).
Confirmed from screenshots: fresh data (only his own created profiles),
mobile profile launches and renders a mobile page.

## Fixes

1. **Mobile Profiles page overlap/clipping.** Root causes: the shell
   header already titles the page, and the page repeated "Mobile
   Profiles" as a second heading directly underneath; `.axd-page` /
   `.axd-bulk` had only 2px side padding inside a padding-less
   workspace, so headings, notice text and the top-right
   "Create mobile profile" button sat flush against the sheet edges.
   Now: single heading (shell header), 24px page padding (14px under
   720px), the emulation notice is a full-width note beside the create
   button with wrapping, empty state offers Android + iOS create
   buttons in a wrapping row, the profiles table scrolls horizontally
   inside its own wrapper instead of clipping, row actions wrap, and
   the wizard/Bulk device picker select + notice are full-width with
   break-word. Bulk grid columns use `minmax(min(180px,100%),1fr)`.
2. **Agent removed completely from the user-visible app** (user
   request): sidebar nav item, Agent screen/route and page title,
   floating sparkle launcher + side panel (`AgentHost` no longer
   rendered or imported, `agent.css` no longer loaded), "Ask agent"
   profile-menu item, Scripts "Customize with AI" cards, "Ask AI to
   fix" buttons (run panel + schedules), public-library AI customize,
   and the Help text mentioning the Agent. Manual Scripts, Schedules,
   Public library import, automation and the MCP/runtime-descriptor
   backend are untouched. `web/agent.tsx` / `agent.css` remain in the
   repo unimported (snapshot push cannot delete files).
3. **Double AXD in sidebar brand.** Was wordmark chip "AXD" + text
   "AXD Browser". Now chip "AXD" + "Browser" (version beside it,
   "by Asad X Digital" below); onboarding brand fixed the same way.
4. **Mobile window side gap.** Root cause: the CDP
   `Emulation.setDeviceMetricsOverride` fixes the layout viewport at
   the preset width (360–412px for phones) and does not scale to the
   window, while the launch window was floored at 420px wide — so the
   page rendered at viewport width with a blank dark strip beside it.
   Fix: launch window is now viewport + ~16px frame (no 420 floor),
   and the emulation watcher resizes the browser window once after
   applying emulation (`Browser.setWindowBounds`) to viewport +
   measured frame (outer−inner), height capped at the available
   screen. Emulated viewport/DPR/touch/UA/client-hints are unchanged.
   Honest limit: if the user manually drags the mobile window wider
   afterwards, the strip can reappear (the override still does not
   scale); relaunching refits it. Firefox already claims
   outerWidth = viewport width and is unchanged.

## Verification

- Targeted: dashboard-ui, mobile-emulation (incl. new window-bounds /
  watcher-resize tests), scripts, bundle (UI builds), axd-mobile-
  profiles, axd-phase5, axd-testbuild-fixes — all pass.
- Full suite: 2,332 pass / 8 skip / 20 fail vs baseline 2,334 / 8 / 19.
  Delta explained: 3 removed Script-AI tests, 2 new mobile window-fit
  tests, and 1 flaky environment failure ("hot rollback journals",
  migration.test.ts) that passes in isolation; the other 19 are the
  pre-existing environment failures. Stale Agent locale keys removed
  from ru-RU/zh-CN/zh-TW.
- Not live-verified on Windows from this environment: mobile page
  layout, Agent absence, brand lockup, mobile window edge-to-edge.
  Needs the next test build + user retest.
