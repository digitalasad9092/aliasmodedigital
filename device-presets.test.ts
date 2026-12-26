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
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setTouchEmulationEnabled",
    "Emulation.setUserAgentOverride",
  ]);
  expect(commands[0]!.params).toMatchObject({
    width: 393, height: 852, deviceScaleFactor: 3, mobile: true, screenWidth: 393, screenHeight: 852,
  });
  expect(commands[1]!.params).toEqual({ enabled: true, maxTouchPoints: 5 });
  expect(String(commands[2]!.params.userAgent)).toContain("iPhone");

  const tablet = emulationCommands(devicePresetById("ipad-air")!);
  expect(tablet[0]!.params).toMatchObject({ width: 820, height: 1180, mobile: false });

  expect(emulationCommands(devicePresetById("windows-desktop")!)).toEqual([]);
});

test("preset summary names screen, DPR and touch", () => {
  expect(devicePresetSummary(devicePresetById("android-galaxy-s24")!)).toContain("360×780");
  expect(devicePresetSummary(devicePresetById("windows-desktop")!)).toContain("no touch");
});
