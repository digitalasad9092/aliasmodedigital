import { expect, test } from "bun:test";
import {
  BULK_MAX_PROFILES,
  bulkPreview,
  bulkProfileNames,
  createReviewSummary,
  editReviewSummary,
  validateBulkCreate,
  validateCreateStep,
  validateEditStep,
  type BulkCreateInput,
  type CreateWizardForm,
} from "./profile-wizard.ts";

const createForm = (over: Partial<CreateWizardForm> = {}): CreateWizardForm => ({
  name: "", engine: "chromium", chromiumRuntime: "", group: "", platform: "",
  proxyType: "http", host: "", port: "", user: "", pass: "",
  screen: "", platformOs: "", devicePreset: "", customNo: "", timezone: "", locale: "", cores: "", blockMedia: "",
  ...over,
});

const bulkInput = (over: Partial<BulkCreateInput> = {}): BulkCreateInput => ({
  pattern: "AXD Profile {n:03}", startNumber: 1, count: 3,
  engine: "chromium", platformOs: "windows", devicePreset: "", group: "Social",
  proxyMode: "none", proxyType: "http", proxyHost: "", proxyPort: "", proxyUser: "", proxyPass: "",
  ...over,
});

test("create wizard: blank defaults are valid on every step", () => {
  for (const step of [0, 1, 2, 3] as const) expect(validateCreateStep(step, createForm())).toEqual([]);
});

test("create wizard: per-step validation catches bad device, screen, timezone, locale and cores", () => {
  const form = createForm({ platformOs: "android", screen: "big", timezone: "Mars/Olympus", locale: "!!", cores: "0" });
  const errors = validateCreateStep(1, form);
  expect(errors).toHaveLength(5);
  expect(validateCreateStep(0, form)).toEqual([]);
  // Review re-checks every earlier step.
  expect(validateCreateStep(3, form)).toEqual(errors);
});

test("create wizard: proxy step requires host and a real port together", () => {
  expect(validateCreateStep(2, createForm({ port: "8080" }))).toHaveLength(1);
  expect(validateCreateStep(2, createForm({ host: "1.2.3.4" }))).toHaveLength(1);
  expect(validateCreateStep(2, createForm({ host: "1.2.3.4", port: "70000" }))).toHaveLength(1);
  expect(validateCreateStep(2, createForm({ host: "1.2.3.4", port: "8080", user: "u", pass: "p" }))).toEqual([]);
});

test("edit wizard: name is required and proxy shape is checked", () => {
  expect(validateEditStep(0, { name: "  " })).toHaveLength(1);
  expect(validateEditStep(0, { name: "Shop 1" })).toEqual([]);
  expect(validateEditStep(2, { proxy: "onlyhost" })).toHaveLength(1);
  expect(validateEditStep(2, { proxy: "1.2.3.4:notaport" })).toHaveLength(1);
  expect(validateEditStep(2, { proxy: "socks5://1.2.3.4:1080:user:pass" })).toEqual([]);
  expect(validateEditStep(2, { proxy: "" })).toEqual([]);
});

test("review summaries show the configuration without secrets", () => {
  const create = createReviewSummary(createForm({
    name: "Shop 1", group: "E-commerce", platformOs: "windows", screen: "1920x1080",
    host: "1.2.3.4", port: "8080", user: "secretuser", pass: "secretpass",
  }));
  expect(create).toContainEqual({ label: "Name", value: "Shop 1" });
  expect(create).toContainEqual({ label: "Device", value: "Windows" });
  expect(create).toContainEqual({ label: "Proxy", value: "http · 1.2.3.4:8080" });
  expect(JSON.stringify(create)).not.toContain("secret");

  const edit = editReviewSummary(
    { name: "Shop 1", proxy: "1.2.3.4:8080:secretuser:secretpass", proxyType: "http", password: "hunter2" },
    "firefox",
  );
  expect(edit).toContainEqual({ label: "Browser", value: "Firefox" });
  expect(edit).toContainEqual({ label: "Proxy", value: "http · 1.2.3.4:8080" });
  expect(edit).toContainEqual({ label: "Account credentials", value: "Saved on this profile" });
  expect(JSON.stringify(edit)).not.toContain("secret");
  expect(JSON.stringify(edit)).not.toContain("hunter2");
});

test("bulk naming: placeholders, zero padding and appended numbers", () => {
  expect(bulkProfileNames("AXD Profile {n:03}", 1, 3)).toEqual(["AXD Profile 001", "AXD Profile 002", "AXD Profile 003"]);
  expect(bulkProfileNames("Shop {n}", 10, 2)).toEqual(["Shop 10", "Shop 11"]);
  expect(bulkProfileNames("Warmup", 5, 2)).toEqual(["Warmup 5", "Warmup 6"]);
  expect(bulkProfileNames("", 1, 1)).toEqual(["AXD Profile 001"]);
  expect(bulkProfileNames("A {n} B {n:02}", 7, 1)).toEqual(["A 7 B 07"]);
});

test("bulk validation: count cap, start number, device and proxy modes", () => {
  expect(validateBulkCreate(bulkInput(), 0)).toEqual([]);
  expect(validateBulkCreate(bulkInput({ count: BULK_MAX_PROFILES + 1 }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ count: 0 }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ startNumber: -1 }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ pattern: " " }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ platformOs: "ios" }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ proxyMode: "single" }), 0)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ proxyMode: "single", proxyHost: "1.2.3.4", proxyPort: "8080" }), 0)).toEqual([]);
  // Saved-pool mode needs one saved proxy per profile.
  expect(validateBulkCreate(bulkInput({ proxyMode: "saved-pool", count: 3 }), 2)).toHaveLength(1);
  expect(validateBulkCreate(bulkInput({ proxyMode: "saved-pool", count: 3 }), 3)).toEqual([]);
});

test("bulk preview lists every profile with its real configuration", () => {
  const rows = bulkPreview(bulkInput({ count: 2, engine: "firefox", platformOs: "macos" }));
  expect(rows).toEqual([
    { name: "AXD Profile 001", browser: "Firefox", device: "macOS", group: "Social", proxy: "Direct connection" },
    { name: "AXD Profile 002", browser: "Firefox", device: "macOS", group: "Social", proxy: "Direct connection" },
  ]);
  const pooled = bulkPreview(bulkInput({ count: 2, proxyMode: "saved-pool" }));
  expect(pooled.map((row) => row.proxy)).toEqual(["Saved proxy 1 of 2", "Saved proxy 2 of 2"]);
});

test("device presets: validation and emulation-labelled review/bulk labels", () => {
  expect(validateCreateStep(1, createForm({ devicePreset: "iphone-15-pro", screen: "393x852" }))).toEqual([]);
  expect(validateCreateStep(1, createForm({ devicePreset: "unknown-device" }))).toHaveLength(1);
  expect(validateEditStep(1, { name: "P", devicePreset: "ipad-air", resolution: "820*1180" })).toEqual([]);
  expect(validateEditStep(1, { name: "P", devicePreset: "nope" })).toHaveLength(1);
  const review = createReviewSummary(createForm({ devicePreset: "android-pixel-8", screen: "412x915" }));
  expect(review.find((row) => row.label === "Device")!.value).toContain("mobile emulation");
  const desktop = createReviewSummary(createForm({ devicePreset: "windows-desktop" }));
  expect(desktop.find((row) => row.label === "Device")!.value).not.toContain("emulation");
  expect(validateBulkCreate(bulkInput({ devicePreset: "iphone-se" }), 0)).toEqual([]);
  expect(validateBulkCreate(bulkInput({ devicePreset: "nope" }), 0)).toHaveLength(1);
  expect(bulkPreview(bulkInput({ count: 1, devicePreset: "iphone-se" }))[0]!.device).toContain("mobile emulation");
});
