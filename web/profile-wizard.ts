/**
 * AXD Browser Phase 3 — pure helpers for the create/edit profile wizard and
 * bulk profile creation. Kept free of React/DOM so the step validation,
 * review summaries and bulk naming/preview rules are unit-testable.
 *
 * The wizard steps are Basics → Browser/Device → Proxy → Review. Phase 4
 * device presets live in the Browser/Device step: a mobile/tablet preset
 * is browser EMULATION for device testing, not a real mobile OS.
 */

import { deviceCategoryLabel, devicePresetById, isMobilePreset } from "../device-presets.ts";

export const WIZARD_STEPS = ["Basics", "Browser / Device", "Proxy", "Review"] as const;
export type WizardStep = 0 | 1 | 2 | 3;

/** Shape of the create-profile form (mirrors BLANK_FORM in app.tsx). */
export interface CreateWizardForm {
  name: string;
  engine: "chromium" | "firefox";
  chromiumRuntime: string;
  group: string;
  platform: string;
  proxyType: string;
  host: string;
  port: string;
  user: string;
  pass: string;
  screen: string;
  platformOs: string;
  /** AXD device preset id ("" = no preset, manual desktop settings). */
  devicePreset: string;
  customNo: string;
  timezone: string;
  locale: string;
  cores: string;
  blockMedia: string;
}

/** Shape of the edit-profile form (string map filled from the edit API). */
export type EditWizardForm = Record<string, string>;

const DESKTOP_PLATFORMS = ["", "windows", "macos", "linux"];

function devicePresetError(devicePreset: string | undefined): string | null {
  const value = (devicePreset ?? "").trim();
  if (!value) return null;
  return devicePresetById(value) ? null : "Choose Desktop, Android, iOS or Tablet.";
}

/** Review/preview device label: preset name, with emulation called out. */
export function wizardDeviceLabel(devicePreset: string | undefined, platformOs: string): string {
  const preset = devicePresetById((devicePreset ?? "").trim() || undefined);
  if (!preset) return deviceLabel(platformOs);
  return isMobilePreset(preset) ? `${deviceCategoryLabel(preset)} (mobile emulation)` : deviceCategoryLabel(preset);
}

function screenError(screen: string): string | null {
  const value = screen.trim();
  if (!value) return null;
  const match = value.match(/^(\d{3,5})\s*[x*]\s*(\d{3,5})$/i);
  if (!match) return "Screen must look like 1920x1080.";
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 320 || width > 7680 || height < 320 || height > 7680) {
    return "Screen width and height must be between 320 and 7680.";
  }
  return null;
}

function timezoneError(timezone: string): string | null {
  const value = timezone.trim();
  if (!value) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return null;
  } catch {
    return "Timezone must be a valid IANA name, for example Europe/London.";
  }
}

function localeError(locale: string): string | null {
  const value = locale.trim();
  if (!value) return null;
  try {
    const parsed = new Intl.Locale(value);
    if (!parsed.language) return "Language must be a BCP-47 tag, for example en-GB.";
    return null;
  } catch {
    return "Language must be a BCP-47 tag, for example en-GB.";
  }
}

function coresError(cores: string): string | null {
  const value = cores.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 64) {
    return "Processor cores must be a whole number between 1 and 64.";
  }
  return null;
}

function customNoError(customNo: string): string | null {
  const value = customNo.trim();
  if (!value) return null;
  if (!/^\d{1,12}$/.test(value)) return "Custom NO. must be digits only (up to 12).";
  return null;
}

function collect(...errors: Array<string | null>): string[] {
  return errors.filter((error): error is string => error !== null);
}

/** Validation errors for one create-wizard step; empty means the step is valid. */
export function validateCreateStep(step: WizardStep, form: CreateWizardForm): string[] {
  switch (step) {
    case 0:
      return collect(customNoError(form.customNo));
    case 1:
      return collect(
        DESKTOP_PLATFORMS.includes(form.platformOs) ? null : "Device must be Windows, macOS or Linux.",
        devicePresetError(form.devicePreset),
        screenError(form.screen),
        timezoneError(form.timezone),
        localeError(form.locale),
        coresError(form.cores),
      );
    case 2: {
      const host = form.host.trim();
      const port = form.port.trim();
      if (!host && !port && !form.user.trim() && !form.pass) return [];
      if (!host) return ["Enter the proxy host, or clear the proxy fields for a direct connection."];
      if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        return ["Proxy port must be a number between 1 and 65535."];
      }
      return [];
    }
    case 3:
      return [0, 1, 2].flatMap((s) => validateCreateStep(s as WizardStep, form));
  }
}

/** Validation errors for one edit-wizard step; empty means the step is valid. */
export function validateEditStep(step: WizardStep, form: EditWizardForm): string[] {
  switch (step) {
    case 0:
      return collect(
        (form.name ?? "").trim() ? null : "Profile name cannot be blank.",
        customNoError(form.customNo ?? ""),
      );
    case 1:
      return collect(
        DESKTOP_PLATFORMS.includes(form.platformOs ?? "") ? null : "Device must be Windows, macOS or Linux.",
        devicePresetError(form.devicePreset ?? ""),
        screenError(form.resolution ?? ""),
        timezoneError(form.timezone ?? ""),
        localeError(form.locale ?? ""),
        coresError(form.cores ?? ""),
        seedError(form.fingerprintSeed ?? ""),
      );
    case 2: {
      const proxy = (form.proxy ?? "").trim();
      if (!proxy) return [];
      // The server parses host:port[:user:pass] (or a scheme URL) strictly;
      // here we only catch the obviously incomplete shapes early.
      const withoutScheme = proxy.replace(/^(socks5?|https?):\/\//i, "");
      const parts = withoutScheme.split(":");
      if (parts.length < 2 || !parts[0]?.trim()) {
        return ["Proxy must look like host:port or host:port:username:password."];
      }
      const port = (parts[1] ?? "").trim();
      if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        return ["Proxy port must be a number between 1 and 65535."];
      }
      return [];
    }
    case 3:
      return [0, 1, 2].flatMap((s) => validateEditStep(s as WizardStep, form));
  }
}

function seedError(seed: string): string | null {
  const value = seed.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 4_294_967_295) {
    return "Fingerprint seed must be a whole number between 1 and 4294967295.";
  }
  return null;
}

export interface ReviewRow {
  label: string;
  value: string;
}

const deviceLabel = (platformOs: string) =>
  ({ windows: "Windows", macos: "macOS", linux: "Linux" } as Record<string, string>)[platformOs] ?? "Automatic (this computer)";

/** Review-step summary for a new profile. Never includes proxy credentials. */
export function createReviewSummary(form: CreateWizardForm): ReviewRow[] {
  const rows: ReviewRow[] = [
    { label: "Name", value: form.name.trim() || "Automatic" },
    { label: "Group", value: form.group.trim() || "Ungrouped" },
    { label: "Platform", value: form.platform.trim() || "None" },
    { label: "Browser", value: form.engine === "firefox" ? "Firefox" : "Chrome" },
    { label: "Device", value: wizardDeviceLabel(form.devicePreset, form.platformOs) },
    { label: "Screen", value: form.screen.trim() || "Automatic" },
  ];
  if (form.timezone.trim()) rows.push({ label: "Timezone", value: form.timezone.trim() });
  if (form.locale.trim()) rows.push({ label: "Language", value: form.locale.trim() });
  if (form.cores.trim()) rows.push({ label: "Processor cores", value: form.cores.trim() });
  if (form.blockMedia === "1") rows.push({ label: "Save proxy traffic", value: "Block images" });
  if (form.customNo.trim()) rows.push({ label: "Custom NO.", value: form.customNo.trim() });
  rows.push({
    label: "Proxy",
    value: form.host.trim() ? `${form.proxyType} · ${form.host.trim()}:${form.port.trim()}` : "Direct connection (no proxy)",
  });
  return rows;
}

/** Review-step summary for an edited profile. Never includes secrets. */
export function editReviewSummary(form: EditWizardForm, engine: "chromium" | "firefox" | null): ReviewRow[] {
  const proxy = (form.proxy ?? "").trim();
  const proxyHostPort = proxy ? proxy.replace(/^(socks5?|https?):\/\//i, "").split(":").slice(0, 2).join(":") : "";
  const rows: ReviewRow[] = [
    { label: "Name", value: (form.name ?? "").trim() || "—" },
    { label: "Group", value: (form.group ?? "").trim() || "Ungrouped" },
    { label: "Platform", value: (form.platform ?? "").trim() || "None" },
    { label: "Browser", value: engine === "firefox" ? "Firefox" : engine === "chromium" ? "Chrome" : "—" },
    { label: "Device", value: wizardDeviceLabel(form.devicePreset ?? "", form.platformOs ?? "") },
    { label: "Screen", value: (form.resolution ?? "").trim() || "Automatic" },
  ];
  if ((form.tags ?? "").trim()) rows.push({ label: "Tags", value: form.tags!.trim() });
  if ((form.timezone ?? "").trim()) rows.push({ label: "Timezone", value: form.timezone!.trim() });
  if ((form.locale ?? "").trim()) rows.push({ label: "Language", value: form.locale!.trim() });
  if (form.blockMedia === "1") rows.push({ label: "Save proxy traffic", value: "Block images" });
  rows.push({
    label: "Proxy",
    value: proxy ? `${form.proxyType ?? "http"} · ${proxyHostPort}` : "Direct connection (no proxy)",
  });
  rows.push({
    label: "Account credentials",
    value: [form.username, form.password, form.email, form.twofa].some((value) => !!(value ?? "").trim())
      ? "Saved on this profile"
      : "None",
  });
  return rows;
}

// ---- Bulk profile creation ---------------------------------------------------

/** Hard cap for one bulk run; each profile is a real create request. */
export const BULK_MAX_PROFILES = 100;

export type BulkProxyMode = "none" | "single" | "saved-pool";

export interface BulkCreateInput {
  /** Naming pattern; `{n}` is the number, `{n:03}` zero-pads it. */
  pattern: string;
  startNumber: number;
  count: number;
  engine: "chromium" | "firefox";
  platformOs: string;
  /** AXD device preset id ("" = no preset). */
  devicePreset: string;
  group: string;
  proxyMode: BulkProxyMode;
  /** Single-proxy fields, used when proxyMode is "single". */
  proxyType: string;
  proxyHost: string;
  proxyPort: string;
  proxyUser: string;
  proxyPass: string;
}

/**
 * Names for a bulk run. `{n}` / `{n:03}` in the pattern is replaced by the
 * sequence number; a pattern without a placeholder gets " <n>" appended so
 * every profile still gets a distinct name.
 */
export function bulkProfileNames(pattern: string, startNumber: number, count: number): string[] {
  const base = pattern.trim() || "AXD Profile {n:03}";
  const hasPlaceholder = /\{n(?::\d+)?\}/.test(base);
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const number = startNumber + index;
    if (!hasPlaceholder) return `${base} ${number}`;
    return base.replace(/\{n(?::(\d+))?\}/g, (_match, width: string | undefined) =>
      width ? String(number).padStart(Number(width), "0") : String(number));
  });
}

/**
 * Validation for a bulk run. `savedProxyCount` is how many unused saved
 * proxies are available when proxyMode is "saved-pool" (one per profile).
 */
export function validateBulkCreate(input: BulkCreateInput, savedProxyCount: number): string[] {
  const errors: string[] = [];
  if (!input.pattern.trim()) errors.push("Enter a naming pattern, for example AXD Profile {n:03}.");
  if (!Number.isInteger(input.startNumber) || input.startNumber < 0 || input.startNumber > 999_999) {
    errors.push("Starting number must be a whole number between 0 and 999999.");
  }
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > BULK_MAX_PROFILES) {
    errors.push(`Count must be between 1 and ${BULK_MAX_PROFILES} profiles per run.`);
  }
  if (!DESKTOP_PLATFORMS.includes(input.platformOs)) {
    errors.push("Device must be Windows, macOS or Linux.");
  }
  const presetError = devicePresetError(input.devicePreset);
  if (presetError) errors.push(presetError);
  if (input.proxyMode === "single") {
    if (!input.proxyHost.trim()) errors.push("Enter the proxy host, or choose a different proxy option.");
    else if (!/^\d+$/.test(input.proxyPort.trim()) || Number(input.proxyPort) < 1 || Number(input.proxyPort) > 65535) {
      errors.push("Proxy port must be a number between 1 and 65535.");
    }
  }
  if (input.proxyMode === "saved-pool" && Number.isInteger(input.count) && input.count > savedProxyCount) {
    errors.push(
      `Only ${savedProxyCount} saved ${savedProxyCount === 1 ? "proxy is" : "proxies are"} available, ` +
      `but ${input.count} profiles need one each. Lower the count or add saved proxies first.`,
    );
  }
  return errors;
}

export interface BulkPreviewRow {
  name: string;
  browser: string;
  device: string;
  group: string;
  proxy: string;
}

/** Configuration preview shown before a bulk run starts. */
export function bulkPreview(input: BulkCreateInput): BulkPreviewRow[] {
  const names = bulkProfileNames(input.pattern, input.startNumber, input.count);
  return names.map((name, index) => ({
    name,
    browser: input.engine === "firefox" ? "Firefox" : "Chrome",
    device: wizardDeviceLabel(input.devicePreset, input.platformOs),
    group: input.group.trim() || "Ungrouped",
    proxy: input.proxyMode === "none"
      ? "Direct connection"
      : input.proxyMode === "single"
        ? `${input.proxyType} · ${input.proxyHost.trim()}:${input.proxyPort.trim()}`
        : `Saved proxy ${index + 1} of ${names.length}`,
  }));
}
