import { test, expect } from "bun:test";
import {
  DEVICE_PRESETS,
  applyDevicePreset,
  devicePresetById,
  devicePresetSummary,
  devicePresetsByCategory,
  emulationCommands,
  hasMobilePreset,
  isMobilePreset,
  normalizeDevicePresetId,
} from "./device-presets.ts";

test("presets cover Android/iOS phones and tablets plus desktop", () => {
  const byCategory = devicePresetsByCategory();
  expect(byCategory.map((g) => g.category)).toEqual(["mobile", "tablet", "desktop"]);
  const os = new Set(DEVICE_PRESETS.map((p) => p.os));
  expect([...os].sort()).toEqual(["android", "ios", "linux", "macos", "windows"]);
  for (const preset of DEVICE_PRESETS) {
    expect(preset.screenWidth).toBeGreaterThanOrEqual(320);
    expect(preset.viewportWidth).toBeGreaterThan(0);
    expect(preset.devicePixelRatio).toBeGreaterThan(0);
    expect(preset.userAgent).toContain("Mozilla/5.0");
    if (preset.category === "desktop") {
      expect(preset.touch).toBe(false);
      expect(preset.maxTouchPoints).toBe(0);
    } else {
      expect(preset.touch).toBe(true);
      expect(preset.maxTouchPoints).toBeGreaterThan(0);
      // Portrait phone/tablet screens.
      expect(preset.screenHeight).toBeGreaterThan(preset.screenWidth);
    }
  }
  const ids = DEVICE_PRESETS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("known device dimensions are realistic CSS-pixel sizes", () => {
  expect(devicePresetById("iphone-15-pro")).toMatchObject({ screenWidth: 393, screenHeight: 852, devicePixelRatio: 3 });
  expect(devicePresetById("android-pixel-8")).toMatchObject({ screenWidth: 412, screenHeight: 915 });
  expect(devicePresetById("ipad-air")).toMatchObject({ screenWidth: 820, screenHeight: 1180, devicePixelRatio: 2 });
  expect(devicePresetById("nope")).toBeUndefined();
  expect(devicePresetById("")).toBeUndefined();
  expect(devicePresetById(undefined)).toBeUndefined();
});

test("normalizeDevicePresetId accepts known ids and rejects unknown ones", () => {
  expect(normalizeDevicePresetId("iphone-se")).toBe("iphone-se");
  expect(normalizeDevicePresetId("")).toBeUndefined();
  expect(normalizeDevicePresetId(undefined)).toBeUndefined();
  expect(() => normalizeDevicePresetId("android-unknown")).toThrow("unsupported device preset");
  expect(() => normalizeDevicePresetId(42)).toThrow("unsupported device preset");
});

test("applying a mobile preset sets screen and UA and pins the engine persona to the host OS", () => {
  const profile = { screenWidth: 1920, screenHeight: 1080, ua: "", platformOs: "windows" };
  applyDevicePreset(profile, "iphone-15-pro", "linux");
  expect(profile).toMatchObject({
    devicePreset: "iphone-15-pro",
    screenWidth: 393,
    screenHeight: 852,
    // Emulation runs on this computer's desktop engine; a foreign persona
    // (e.g. macOS on Windows) makes the runtime refuse to launch.
    platformOs: "linux",
  });
  expect(profile.ua).toContain("iPhone");
  expect(hasMobilePreset(profile as { devicePreset?: string })).toBe(true);
});

test("applying a mobile preset without a desktop persona falls back to the host OS", () => {
  const profile: { devicePreset?: string; screenWidth: number; screenHeight: number; ua: string; platformOs?: string } =
    { screenWidth: 1920, screenHeight: 1080, ua: "", platformOs: "" };
  applyDevicePreset(profile, "android-pixel-8", "macos");
  expect(profile.platformOs).toBe("macos");
  expect(profile.ua).toContain("Android");
});

test("applying a desktop preset sets the engine persona; clearing removes the preset", () => {
  const profile: { devicePreset?: string; screenWidth: number; screenHeight: number; ua: string; platformOs?: string } =
    { screenWidth: 393, screenHeight: 852, ua: "mobile", platformOs: "windows", devicePreset: "iphone-se" };
  applyDevicePreset(profile, "macos-desktop", "windows");
  expect(profile).toMatchObject({ devicePreset: "macos-desktop", platformOs: "macos", screenWidth: 1512 });
  expect(isMobilePreset(devicePresetById(profile.devicePreset))).toBe(false);
  applyDevicePreset(profile, undefined, "windows");
  expect(profile.devicePreset).toBeUndefined();
});

test("emulation commands carry viewport, DPR, touch and UA for mobile presets only", () => {
  const iphone = devicePresetById("iphone-15-pro")!;
  const commands = emulationCommands(iphone);
  expect(commands.map((c) => c.method)).toEqual([
    "Emulation.setDefaultBackgroundColorOverride",
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setTouchEmulationEnabled",
    "Emulation.setUserAgentOverride",
  ]);
  expect(commands[1]!.params).toMatchObject({
    width: 393, height: 852, deviceScaleFactor: 3, mobile: true, screenWidth: 393, screenHeight: 852,
  });
  expect(commands[2]!.params).toEqual({ enabled: true, maxTouchPoints: 5 });
  expect(String(commands[3]!.params.userAgent)).toContain("iPhone");

  const tablet = emulationCommands(devicePresetById("ipad-air")!);
  expect(tablet[1]!.params).toMatchObject({ width: 820, height: 1180, mobile: false });

  expect(emulationCommands(devicePresetById("windows-desktop")!)).toEqual([]);
});

test("preset summary names screen, DPR and touch", () => {
  expect(devicePresetSummary(devicePresetById("android-galaxy-s24")!)).toContain("360×780");
  expect(devicePresetSummary(devicePresetById("windows-desktop")!)).toContain("no touch");
});

test("device choices map to internal presets without exposing models", async () => {
  const { DEVICE_CHOICES, choiceForPreset, deviceCategoryLabel, presetIdForChoice, userAgentMetadata } =
    await import("./device-presets.ts");
  expect(DEVICE_CHOICES.map((c) => c.label)).toEqual(["Desktop", "Android", "iOS", "Tablet"]);
  expect(presetIdForChoice("desktop")).toBeUndefined();
  expect(presetIdForChoice("android", 0)).toBe("android-pixel-8");
  expect(presetIdForChoice("android", 1)).toBe("android-galaxy-s24");
  expect(presetIdForChoice("ios", 0)).toBe("iphone-15-pro");
  expect(choiceForPreset(devicePresetById("ipad-air"))).toBe("tablet");
  expect(deviceCategoryLabel(devicePresetById("android-galaxy-s24"))).toBe("Android");
  expect(deviceCategoryLabel(devicePresetById("iphone-se"))).toBe("iOS");
  expect(deviceCategoryLabel(devicePresetById("ipad-pro-11"))).toBe("Tablet");

  const android = emulationCommands(devicePresetById("android-pixel-8")!, { acceptLanguage: "en-US" });
  const ua = android[3]!.params as any;
  expect(ua.acceptLanguage).toBe("en-US");
  expect(ua.userAgentMetadata).toMatchObject({
    platform: "Android", platformVersion: "14.0.0", model: "Pixel 8", mobile: true,
  });
  expect(ua.userAgentMetadata.brands).toContainEqual({ brand: "Google Chrome", version: "159" });
  expect(ua.userAgentMetadata.fullVersionList).toContainEqual({ brand: "Chromium", version: "159.0.0.0" });

  const ios = userAgentMetadata(devicePresetById("iphone-15-pro")!) as any;
  expect(ios).toMatchObject({ platform: "iOS", platformVersion: "17.4.0", model: "iPhone", mobile: true });
  expect(ios.brands).toEqual([]);

  const tablet = userAgentMetadata(devicePresetById("android-tablet-pixel")!) as any;
  expect(tablet).toMatchObject({ platform: "Android", model: "Pixel Tablet", mobile: false });
});

test("emulation commands carry timezone/locale and scale consistently", () => {
  const pixel = devicePresetById("android-pixel-8")!;
  const commands = emulationCommands(pixel, {
    acceptLanguage: "ur-PK,ur;q=0.9,en-US;q=0.8,en;q=0.7",
    timezone: "Asia/Karachi",
    locale: "ur-PK",
    scale: 484 / 412,
    heightOverride: 779,
  });
  expect(commands.map((c) => c.method)).toEqual([
    "Emulation.setDefaultBackgroundColorOverride",
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setTouchEmulationEnabled",
    "Emulation.setUserAgentOverride",
    "Emulation.setTimezoneOverride",
    "Emulation.setLocaleOverride",
  ]);
  // True preset viewport/screen are kept; page scale fills the clamped
  // window edge-to-edge without inventing a 484px Pixel 8 screen.
  expect(commands[1]!.params).toMatchObject({
    width: 412, screenWidth: 412, height: 779, screenHeight: 915,
    deviceScaleFactor: 2.625, mobile: true,
    screenOrientation: { type: "portraitPrimary", angle: 0 },
  });
  expect((commands[1]!.params as any).scale).toBeCloseTo(484 / 412);
  expect(commands[4]!.params).toEqual({ timezoneId: "Asia/Karachi" });
  expect(commands[5]!.params).toEqual({ locale: "ur-PK" });
  // Invalid values are dropped, never sent to CDP.
  const bad = emulationCommands(pixel, { timezone: "Not/AZone", locale: "!!" });
  expect(bad.some((c) => c.method.includes("Timezone") || c.method.includes("Locale"))).toBe(false);
  // Scale never shrinks the page.
  expect((emulationCommands(pixel, { scale: 0.5 })[1]!.params as any).scale).toBeUndefined();
});

test("UA and client hints align to the launching engine major", async () => {
  const { acceptLanguageForLocale, validatePresetConsistency, DEVICE_PRESETS } = await import("./device-presets.ts");
  const pixel = devicePresetById("android-pixel-8")!;
  const cloak = emulationCommands(pixel, { chromeMajor: 146 });
  const ua = cloak[3]!.params as any;
  expect(ua.userAgent).toContain("Chrome/146.0.0.0");
  expect(ua.userAgentMetadata.brands).toContainEqual({ brand: "Google Chrome", version: "146" });
  expect(ua.userAgentMetadata.fullVersionList).toContainEqual({ brand: "Chromium", version: "146.0.0.0" });
  // Default (AXD Chromium) claims 159, matching the kernel feature set.
  expect(String(emulationCommands(pixel)[3]!.params.userAgent)).toContain("Chrome/159.0.0.0");
  // Accept-Language expands like real Chrome instead of a bare locale.
  expect(acceptLanguageForLocale("ur-PK")).toBe("ur-PK,ur;q=0.9,en-US;q=0.8,en;q=0.7");
  expect(acceptLanguageForLocale("en-US")).toBe("en-US,en;q=0.9");
  expect(acceptLanguageForLocale("!!")).toBeUndefined();
  // Every preset passes the consistency self-check, at both engine majors.
  for (const preset of DEVICE_PRESETS) {
    expect(validatePresetConsistency(preset, { locale: "ur-PK", timezone: "Asia/Karachi" })).toEqual([]);
    expect(validatePresetConsistency(preset, { chromeMajor: 146 })).toEqual([]);
  }
  expect(validatePresetConsistency(pixel, { locale: "!!", timezone: "Not/AZone" }).length).toBe(2);
});
