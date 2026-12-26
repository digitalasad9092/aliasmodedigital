# AXD Browser — Windows test-build fixes, round 4

Date: 2026-12-26
Branch: `axd-browser-v2`
Trigger: user screenshot of the uninstaller (build #8): the image above
the green progress bar did not fit — "AXD Browser" was clipped to
"AXD Browse" at the right edge of the blue header band.

## Fix

**NSIS header bitmap text fit.** The 150×57 MUI header bitmap
(`windows/header.bmp`, shown on installing/uninstalling progress pages)
drew the title at a fixed font size wider than the slot, so the final
glyphs ran off the right edge (bright-pixel bounding box reached
x=149, i.e. zero margin). Regenerated with measured auto-fit text:
white AXD chip (37×37) + "AXD Browser" (84px wide) + "Asad X Digital",
leaving a 13px right margin. The 164×314 sidebar was verified and
regenerated the same way (title side margins ≈14px; previously ≈12px).

Bitmaps stay base64-embedded in `scripts/axd-icons.ts`
(`writeAxdInstallerImages`, written by `prepare-windows-bundle.ts`);
the new `scripts/generate-installer-images.py` reproduces them with
font-size auto-fitting so text can never clip again. A regression test
(`axd-testbuild-fixes.test.ts`) asserts both bitmaps' dimensions and
that bright content keeps safe margins from the edges.

## Verification

- Rendered previews inspected: full "AXD Browser" visible in header,
  sidebar text centered with margins.
- Targeted + full test suite results recorded in the commit report.
- Not live-verified on Windows from this environment: install and
  uninstall header appearance needs the next test build.
