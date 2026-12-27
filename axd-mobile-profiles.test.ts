/**
 * AXD Browser round 7 — mobile profiles removed. Cross-module tests:
 * creation ignores the deprecated devicePreset input, legacy mobile-preset
 * profiles normalize to desktop without losing data, and every import path
 * (portable, flat txt) lands as a desktop profile.
 */
import { test, expect } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { buildNewProfile, duplicateProfile, freshIdentity } from "./create.ts";
import { deriveFingerprintFlags, isMobileUserAgent } from "./fingerprint.ts";
import { ProfileStore } from "./store.ts";
import { listUiProfiles } from "./ui.ts";
import { encodePortableProfile, decodePortableProfile } from "./portable-profile.ts";
import { parseExport, serializeAdsTxt } from "./parse.ts";
import type { Profile } from "./types.ts";

const tmpStore = () => new ProfileStore(join(mkdtempSync(join(tmpdir(), "axd-mobile-")), "profiles.db"));

/** A profile as build #11 stored it: Android preset, phone screen, mobile UA. */
function legacyMobileProfile(over: Partial<Profile> = {}): Profile {
  const base = buildNewProfile({ engine: "chromium", name: "Phone 1" }, () => false);
  return {
    ...base,
    devicePreset: "android-pixel-8",
    screenWidth: 412,
    screenHeight: 915,
    ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36",
    platformOs: "windows",
    username: "someone",
    cookies: [{ name: "sid", value: "keep-me", domain: ".example.com", path: "/" } as Profile["cookies"][number]],
    ...over,
  };
}

test("creation ignores the deprecated devicePreset input and stays desktop", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone 1", devicePreset: "iphone-15-pro" }, () => false);
  expect(p.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(p.ua)).toBe(false);
  expect(p.screenWidth).toBeGreaterThanOrEqual(1024);
  const flags = deriveFingerprintFlags(p);
  expect(flags.some((f) => f === "--fingerprint-platform=ios" || f === "--fingerprint-platform=android")).toBe(false);
  // Even an unknown preset id is ignored, never an error (API compatibility).
  expect(() => buildNewProfile({ engine: "chromium", devicePreset: "nokia-3310" }, () => false)).not.toThrow();
  const firefox = buildNewProfile({ engine: "firefox", devicePreset: "android-pixel-8" }, () => false);
  expect(firefox.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(firefox.ua)).toBe(false);
});

test("legacy mobile profile in SQLite reads back as desktop, data preserved", () => {
  const dir = mkdtempSync(join(tmpdir(), "axd-mobile-legacy-"));
  const path = join(dir, "profiles.db");
  const store = new ProfileStore(path);
  const legacy = legacyMobileProfile();
  // Write it the way build #11 did, bypassing round-7 normalization.
  store.upsertProfile({ ...legacy, devicePreset: undefined, ua: "", screenWidth: 1920, screenHeight: 1080 });
  const db = new Database(path);
  db.query(`UPDATE profiles SET device_preset = 'android-pixel-8', ua = ?, screen_width = 412, screen_height = 915 WHERE id = ?`)
    .run(legacy.ua, legacy.id);
  db.close();

  const reopened = new ProfileStore(path);
  const read = reopened.getProfile(legacy.id)!;
  expect(read.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(read.ua)).toBe(false);
  expect(read.screenWidth).toBeGreaterThanOrEqual(1024);
  expect(read.screenWidth).toBeGreaterThanOrEqual(read.screenHeight);
  // Same identity/storage: id, seed, credentials, cookies all survive.
  expect(read.id).toBe(legacy.id);
  expect(read.fingerprintSeed).toBe(legacy.fingerprintSeed);
  expect(read.username).toBe("someone");
  expect(read.cookies).toHaveLength(1);
  expect(read.platformOs).toBe("windows");
  // Saving persists the cleared preset (idempotent normalization).
  reopened.upsertProfile(read);
  const db2 = new Database(path);
  const row = db2.query<{ device_preset: string }, [string]>(`SELECT device_preset FROM profiles WHERE id = ?`).get(legacy.id);
  expect(row!.device_preset).toBe("");
  db2.close();
});

test("legacy Firefox mobile profile normalizes its config to desktop", () => {
  const store = tmpStore();
  const base = buildNewProfile({ engine: "firefox", name: "FF Phone" }, () => false);
  const mobileUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36";
  const legacy: Profile = {
    ...base,
    devicePreset: "android-pixel-8",
    screenWidth: 412,
    screenHeight: 915,
    ua: mobileUa,
    firefox: {
      ...base.firefox!,
      config: {
        ...base.firefox!.config,
        "navigator.userAgent": mobileUa,
        "headers.User-Agent": mobileUa,
        "navigator.maxTouchPoints": 5,
        "screen.width": 412,
        "screen.height": 915,
      },
    },
  };
  store.upsertProfile(legacy);
  const read = store.getProfile(legacy.id)!;
  expect(read.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(read.ua)).toBe(false);
  expect(read.firefox!.config["navigator.userAgent"]).toBe(read.ua);
  expect(read.firefox!.config["navigator.maxTouchPoints"]).toBe(0);
  expect(read.screenWidth).toBeGreaterThanOrEqual(1024);
});

test("duplication and fresh identity of a legacy mobile profile are desktop", () => {
  const source = legacyMobileProfile();
  const copy = duplicateProfile(source, () => false);
  expect(copy.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(copy.ua)).toBe(false);
  expect(copy.screenWidth).toBeGreaterThanOrEqual(1024);
  expect(copy.fingerprintSeed).not.toBe(source.fingerprintSeed);
  const fresh = freshIdentity(source, () => false);
  expect(fresh.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(fresh.ua)).toBe(false);
});

test("roster reports desktop deviceOs only; no mobileEmulation field", () => {
  const store = tmpStore();
  const legacy = legacyMobileProfile();
  store.upsertProfile(legacy);
  const row = listUiProfiles(store).find((r) => r.id === legacy.id)!;
  expect(row.deviceOs).toBe("windows");
  expect(row.mobilePersona).toBeFalsy();
  expect("mobileEmulation" in row).toBe(false);
  expect("devicePreset" in row).toBe(false);
});

test("portable payload with a legacy preset decodes as desktop; unknown preset still rejected", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone" }, () => false);
  const payload = encodePortableProfile(p) as any;
  payload.profile.devicePreset = "iphone-se";
  payload.profile.ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1";
  payload.profile.screenWidth = 375;
  payload.profile.screenHeight = 667;
  const decoded = decodePortableProfile(payload);
  expect(decoded.profile.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(decoded.profile.ua)).toBe(false);
  expect(decoded.profile.screenWidth).toBeGreaterThanOrEqual(1024);
  const bad = encodePortableProfile(p) as any;
  bad.profile.devicePreset = "unknown-device";
  expect(() => decodePortableProfile(bad)).toThrow();
});

test("flat txt import of a legacy mobile export lands as desktop; export writes no preset", () => {
  const legacy = legacyMobileProfile();
  const txt = serializeAdsTxt([legacy]);
  expect(txt).toContain("device_preset=\n");
  const legacyTxt = txt.replace("device_preset=\n", "device_preset=android-pixel-8\n");
  const { profiles, errors } = parseExport(legacyTxt);
  expect(errors).toEqual([]);
  expect(profiles[0]!.devicePreset).toBeUndefined();
  expect(isMobileUserAgent(profiles[0]!.ua)).toBe(false);
  expect(profiles[0]!.screenWidth).toBeGreaterThanOrEqual(1024);
});

test("flat import of an unknown device_preset is a validation error, not a silent drop", () => {
  const p = buildNewProfile({ engine: "chromium", name: "Phone" }, () => false);
  const txt = serializeAdsTxt([p]).replace("device_preset=\n", "device_preset=unknown-device\n");
  const { imports } = parseExport(txt);
  expect(imports[0]!.validationErrors.join(" ")).toContain("unsupported device preset");
});
