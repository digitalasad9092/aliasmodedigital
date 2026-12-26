import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyDevicePreset } from "./device-presets.ts";
import { deriveFingerprintFlags } from "./fingerprint.ts";
import { AXD_ICON_FILES, writeAxdIcons } from "./scripts/axd-icons.ts";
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

  test("mobile emulation profile gets no phone-sized fingerprint-screen flags", () => {
    const flags = deriveFingerprintFlags({
      fingerprintSeed: 42, screenWidth: 393, screenHeight: 852,
      platformOs: "windows", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      devicePreset: "iphone-15-pro", timezone: "", locale: "",
    } as never);
    expect(flags.some((flag) => flag.startsWith("--fingerprint-screen"))).toBe(false);
    expect(flags).toContain("--fingerprint-platform=windows");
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
    expect(css).toContain(".axd-wizard-modal { max-width: 700px; }");
    expect(css).toContain("@media (max-width: 720px)");
  });
});
