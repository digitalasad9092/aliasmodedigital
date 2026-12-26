/**
 * AXD Browser Phase 4 — cross-module tests for the mobile emulation system:
 * create/duplicate/fresh-identity, SQLite persistence, roster deviceOs,
 * portable + flat export/import carry, and engine flag safety.
 */
import { test, expect } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { buildNewProfile, duplicateProfile, freshIdentity } from "./create.ts";
import { deriveFingerprintFlags } from "./fingerprint.ts";
import { ProfileStore } from "./store.ts";
import { listUiProfiles } from "./ui.ts";
import { encodePortableProfile, decodePortableProfile } from "./portable-profile.ts";
import { parseExport, serializeAdsTxt } from "./parse.ts";

const tmpStore = () => new ProfileStore(join(mkdtempSync(join(tmpdir(), "axd-mobile-")), "profiles.db"));

test("creating a mobile preset profile sets preset screen/UA and keeps a desktop engine persona", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone 1", devicePreset: "iphone-15-pro" }, () => false);
  expect(p.devicePreset).toBe("iphone-15-pro");
  expect(p.screenWidth).toBe(393);
  expect(p.screenHeight).toBe(852);
  expect(p.ua).toContain("iPhone");
  expect(["windows", "macos", "linux"]).toContain(p.platformOs ?? "");
  const flags = deriveFingerprintFlags(p);
  expect(flags.some((f) => f === "--fingerprint-platform=ios" || f === "--fingerprint-platform=android")).toBe(false);
});

test("creating a desktop preset profile sets the desktop persona", () => {
  const p = buildNewProfile({ engine: "chromium", devicePreset: "macos-desktop" }, () => false);
  expect(p.platformOs).toBe("macos");
  expect(p.screenWidth).toBe(1512);
});

test("unknown device preset is rejected at creation", () => {
  expect(() => buildNewProfile({ engine: "chromium", devicePreset: "nokia-3310" }, () => false))
    .toThrow("unsupported device preset");
});

test("Firefox mobile preset gets screen/UA/touch config (documented limits, no DPR claim)", () => {
  const p = buildNewProfile({ engine: "firefox", devicePreset: "android-pixel-8" }, () => false);
  expect(p.devicePreset).toBe("android-pixel-8");
  expect(p.ua).toContain("Android");
  expect(p.firefox!.config["navigator.userAgent"]).toBe(p.ua);
  expect(p.firefox!.config["navigator.maxTouchPoints"]).toBe(5);
  expect(p.firefox!.config["screen.width"]).toBe(412);
});

test("duplication and fresh identity carry the device preset", () => {
  const source = buildNewProfile({ engine: "chromium", name: "Phone", devicePreset: "android-galaxy-s24" }, () => false);
  const copy = duplicateProfile(source, () => false);
  expect(copy.devicePreset).toBe("android-galaxy-s24");
  expect(copy.screenWidth).toBe(360);
  const fresh = freshIdentity(source, () => false);
  expect(fresh.devicePreset).toBe("android-galaxy-s24");
  expect(fresh.ua).toContain("Android");
});

test("device preset persists in SQLite and clears cleanly", () => {
  const store = tmpStore();
  const p = buildNewProfile({ engine: "chromium", name: "Tablet", devicePreset: "ipad-air" }, () => false);
  store.upsertProfile(p);
  expect(store.getProfile(p.id)!.devicePreset).toBe("ipad-air");
  store.upsertProfile({ ...p, devicePreset: undefined });
  expect(store.getProfile(p.id)!.devicePreset).toBeUndefined();
});

test("an older database without the device_preset column migrates additively", () => {
  const dir = mkdtempSync(join(tmpdir(), "axd-mobile-old-"));
  const path = join(dir, "profiles.db");
  const first = new ProfileStore(path);
  const legacy = buildNewProfile({ engine: "chromium", name: "Legacy" }, () => false);
  first.upsertProfile(legacy);
  // Simulate a pre-Phase-4 database by removing the new column.
  const db = new Database(path);
  db.exec("ALTER TABLE profiles DROP COLUMN device_preset");
  db.close();
  const reopened = new ProfileStore(path);
  expect(reopened.getProfile(legacy.id)!.devicePreset).toBeUndefined();
  const p = buildNewProfile({ engine: "chromium", name: "New", devicePreset: "android-pixel-8" }, () => false);
  reopened.upsertProfile(p);
  expect(reopened.getProfile(p.id)!.devicePreset).toBe("android-pixel-8");
});

test("roster reports android/ios deviceOs and mobileEmulation for preset profiles only", () => {
  const store = tmpStore();
  const phone = buildNewProfile({ engine: "chromium", name: "Phone", devicePreset: "android-pixel-8" }, () => false);
  const legacy = { ...buildNewProfile({ engine: "chromium", name: "Legacy" }, () => false),
    ua: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36" };
  store.upsertProfile(phone);
  store.upsertProfile(legacy);
  const roster = listUiProfiles(store);
  const phoneRow = roster.find((r) => r.id === phone.id)!;
  expect(phoneRow.deviceOs).toBe("android");
  expect(phoneRow.devicePreset).toBe("android-pixel-8");
  expect(phoneRow.mobileEmulation).toBe(true);
  expect(phoneRow.mobilePersona).toBeFalsy();
  const legacyRow = roster.find((r) => r.id === legacy.id)!;
  expect(legacyRow.mobilePersona).toBe(true);
  expect(legacyRow.mobileEmulation).toBeFalsy();
});

test("portable export/import carries the preset and rejects unknown presets", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone", devicePreset: "iphone-se" }, () => false);
  const decoded = decodePortableProfile(encodePortableProfile(p) as any);
  expect(decoded.profile.devicePreset).toBe("iphone-se");
  const payload = encodePortableProfile(p) as any;
  payload.profile.devicePreset = "unknown-device";
  expect(() => decodePortableProfile(payload)).toThrow();
});

test("flat txt export/import carries device_preset and keeps the mobile profile mobile", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone", devicePreset: "android-pixel-8" }, () => false);
  const txt = serializeAdsTxt([p]);
  expect(txt).toContain("device_preset=android-pixel-8");
  const { profiles, errors } = parseExport(txt);
  expect(errors).toEqual([]);
  expect(profiles[0]!.devicePreset).toBe("android-pixel-8");
  expect(profiles[0]!.ua).toContain("Android");
  expect(profiles[0]!.screenWidth).toBe(412);
});

test("flat import of an unknown device_preset is a validation error, not a silent drop", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone", devicePreset: "android-pixel-8" }, () => false);
  const txt = serializeAdsTxt([p]).replace("device_preset=android-pixel-8", "device_preset=unknown-device");
  const { imports } = parseExport(txt);
  expect(imports[0]!.validationErrors.join(" ")).toContain("unsupported device preset");
});
