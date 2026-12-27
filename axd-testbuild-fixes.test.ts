import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyDevicePreset } from "./device-presets.ts";
import { deriveFingerprintFlags } from "./fingerprint.ts";
import { AXD_ICON_FILES, AXD_INSTALLER_IMAGES, writeAxdIcons } from "./scripts/axd-icons.ts";
import { mkdtempSync, readFileSync as read } from "node:fs";
import { tmpdir } from "node:os";

const root = import.meta.dir;
const readRepo = (path: string) => readFileSync(join(root, path), "utf8");

describe("AXD test-build fixes (2026-12-26 Windows install feedback)", () => {
  test("no automatic legacy AliasMode data migration in the desktop shell", () => {
    const lib = readRepo("src-tauri/src/lib.rs");
    expect(lib).not.toContain("migrate_legacy_data_dir");
    expect(lib).not.toContain("copy_tree");
    expect(lib).toContain("never reads or copies");
  });

  test("no Telegram popup, Support AliasMode, buy-proxy offer or Services UI", () => {
    const app = readRepo("web/app.tsx");
    for (const gone of [
      "TelegramPrompt", "useTelegramPrompt", "SupportPanel", "SupportPromptCard",
      "ProxyProviderOffer", "proxyOfferUrl", "ServicesPage", "t.me/aliasmode",
      't("Support AliasMode")', 't("Buy proxies at the AliasMode price")',
    ]) expect(app).not.toContain(gone);
    expect(readRepo("web/proxies.tsx")).not.toContain("ProxyProviderOffer");
    expect(readRepo("web/store.tsx")).not.toContain("ProxyProviderOffer");
    expect(readRepo("web/proxy-offer.tsx")).not.toContain("nobleproxy");
  });

  test("engine labels are AXD-branded", () => {
    const app = readRepo("web/app.tsx");
    expect(app).toContain('"AXD Chromium"');
    expect(app).toContain('"AXD Firefox"');
    expect(app).not.toContain('"AliasMode Chromium"');
    expect(app).not.toContain('"AliasMode Firefox"');
    expect(app).not.toContain('t("AliasMode Chromium 159');
  });

  test("mobile preset pins the desktop engine persona to the host OS", () => {
    const profile = { devicePreset: undefined as string | undefined, screenWidth: 1920, screenHeight: 1080, ua: "", platformOs: "macos" };
    applyDevicePreset(profile, "iphone-15-pro", "windows");
    expect(profile.platformOs).toBe("windows");
    expect(profile.screenWidth).toBe(393);
  });

  test("desktop profile flags carry its screen and desktop platform (mobile removed round 7)", () => {
    const flags = deriveFingerprintFlags({
      fingerprintSeed: 42, screenWidth: 1920, screenHeight: 1080,
      platformOs: "windows", ua: "",
      timezone: "", locale: "",
    } as never);
    expect(flags).toContain("--fingerprint-screen-width=1920");
    expect(flags).toContain("--fingerprint-platform=windows");
    expect(flags.some((flag) => flag.includes("ios") || flag.includes("android"))).toBe(false);
  });

  test("AXD icons are embedded and materialise for the bundle build", () => {
    expect(Object.keys(AXD_ICON_FILES).sort()).toEqual(["icon.icns", "icon.ico", "icon.png"]);
    const dir = mkdtempSync(join(tmpdir(), "axd-icons-"));
    const written = writeAxdIcons(dir);
    expect(written).toHaveLength(3);
    const png = read(join(dir, "src-tauri", "icons", "icon.png"));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    const ico = read(join(dir, "src-tauri", "icons", "icon.ico"));
    expect(ico.readUInt16LE(2)).toBe(1); // ICO type
    for (const script of ["scripts/prepare-windows-bundle.ts", "scripts/prepare-macos-bundle.ts", "scripts/prepare-linux-bundle.ts"]) {
      expect(readRepo(script)).toContain("writeAxdIcons");
    }
  });

  test("wizard modal is responsive and launch errors are sticky alerts", () => {
    const app = readRepo("web/app.tsx");
    expect(app).toContain("modal axd-wizard-modal");
    expect(app).toContain('className="error axd-action-error" role="alert"');
    const css = readRepo("web/styles.css");
    expect(css).toContain(".axd-wizard-modal { max-width: 680px; }");
    expect(css).toContain("@media (max-width: 720px)");
  });

  test("NSIS installer bitmaps fit their slots with safe text margins", () => {
    // Regression: the header bitmap clipped "AXD Browser" to "AXD Browse"
    // at the right edge of the 150x57 MUI header slot.
    const inspect = (base64: string) => {
      const bmp = Buffer.from(base64, "base64");
      expect(bmp.subarray(0, 2).toString()).toBe("BM");
      const dataOffset = bmp.readUInt32LE(10);
      const width = bmp.readInt32LE(18);
      const height = Math.abs(bmp.readInt32LE(22));
      expect(bmp.readUInt16LE(28)).toBe(24); // 24bpp
      const rowBytes = Math.ceil((width * 3) / 4) * 4;
      let minBrightX = width;
      let maxBrightX = -1;
      let bright = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = dataOffset + y * rowBytes + x * 3;
          if (bmp[i] + bmp[i + 1] + bmp[i + 2] > 420) {
            bright++;
            if (x < minBrightX) minBrightX = x;
            if (x > maxBrightX) maxBrightX = x;
          }
        }
      }
      return { width, height, bright, minBrightX, maxBrightX };
    };
    const header = inspect(AXD_INSTALLER_IMAGES["header.bmp"]);
    expect([header.width, header.height]).toEqual([150, 57]);
    expect(header.bright).toBeGreaterThan(500);
    expect(header.width - 1 - header.maxBrightX).toBeGreaterThanOrEqual(6);
    const sidebar = inspect(AXD_INSTALLER_IMAGES["sidebar.bmp"]);
    expect([sidebar.width, sidebar.height]).toEqual([164, 314]);
    expect(sidebar.bright).toBeGreaterThan(2000);
    expect(sidebar.minBrightX).toBeGreaterThanOrEqual(10);
    expect(sidebar.width - 1 - sidebar.maxBrightX).toBeGreaterThanOrEqual(10);
  });
});
