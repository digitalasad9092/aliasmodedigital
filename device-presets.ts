/**
 * AXD Browser Phase 4 — device presets for mobile browser EMULATION.
 *
 * A preset describes a well-known device class (screen in CSS pixels,
 * viewport, device pixel ratio, touch, and a representative user-agent) so a
 * profile can be used for responsive / mobile-web testing on a desktop.
 *
 * Honesty rules, enforced by how the rest of the app uses this module:
 * - This is emulation for testing, NOT a real Android/iOS operating system.
 *   The desktop browser engine underneath stays a desktop engine; its
 *   `--fingerprint-platform` only understands windows/macos/linux, so a
 *   mobile preset never sends an invalid platform flag to the engine.
 * - `platformOs` on a profile therefore stays the desktop engine persona,
 *   while `devicePreset` records the emulated device. The roster's
 *   `deviceOs` reports the preset's OS family for mobile/tablet presets.
 */

export type DeviceCategory = "mobile" | "tablet" | "desktop";
export type DeviceOsFamily = "android" | "ios" | "windows" | "macos" | "linux";

export interface DevicePreset {
  /** Stable id stored on the profile, e.g. "android-pixel-8". */
  id: string;
  label: string;
  category: DeviceCategory;
  os: DeviceOsFamily;
  /** Screen size in CSS pixels (what pages read as screen.width/height). */
  screenWidth: number;
  screenHeight: number;
  /** Layout viewport in CSS pixels. */
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  touch: boolean;
  maxTouchPoints: number;
  /** Representative user-agent for emulation testing. */
  userAgent: string;
}

/**
 * Chrome major of the default AXD Chromium engine. A mobile UA claiming a
 * much older Chrome than the engine underneath (previously 126 beside a 159
 * kernel) is itself an inconsistency sites can see: the UA, client hints and
 * the actual JS/CSS feature set must tell the same story. At launch the
 * watcher substitutes the real engine major (see EmulationOptions.chromeMajor)
 * so profiles on the older CloakBrowser runtime stay consistent too.
 */
export const DEFAULT_CHROME_MAJOR = 159;

const ANDROID_CHROME = `Mozilla/5.0 (Linux; Android 14; {model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${DEFAULT_CHROME_MAJOR}.0.0.0 Mobile Safari/537.36`;
const ANDROID_TABLET_CHROME = `Mozilla/5.0 (Linux; Android 14; {model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${DEFAULT_CHROME_MAJOR}.0.0.0 Safari/537.36`;

export const DEVICE_PRESETS: readonly DevicePreset[] = [
  {
    id: "android-pixel-8",
    label: "Android Phone — Pixel 8 class",
    category: "mobile",
    os: "android",
    screenWidth: 412, screenHeight: 915,
    viewportWidth: 412, viewportHeight: 915,
    devicePixelRatio: 2.625,
    touch: true, maxTouchPoints: 5,
    userAgent: ANDROID_CHROME.replace("{model}", "Pixel 8"),
  },
  {
    id: "android-galaxy-s24",
    label: "Android Phone — Galaxy S24 class",
    category: "mobile",
    os: "android",
    screenWidth: 360, screenHeight: 780,
    viewportWidth: 360, viewportHeight: 780,
    devicePixelRatio: 3,
    touch: true, maxTouchPoints: 5,
    userAgent: ANDROID_CHROME.replace("{model}", "SM-S921B"),
  },
  {
    id: "iphone-15-pro",
    label: "iPhone 15 Pro class",
    category: "mobile",
    os: "ios",
    screenWidth: 393, screenHeight: 852,
    viewportWidth: 393, viewportHeight: 852,
    devicePixelRatio: 3,
    touch: true, maxTouchPoints: 5,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  },
  {
    id: "iphone-se",
    label: "iPhone SE class",
    category: "mobile",
    os: "ios",
    screenWidth: 375, screenHeight: 667,
    viewportWidth: 375, viewportHeight: 667,
    devicePixelRatio: 2,
    touch: true, maxTouchPoints: 5,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  },
  {
    id: "android-tablet-pixel",
    label: "Android Tablet — Pixel Tablet class",
    category: "tablet",
    os: "android",
    screenWidth: 800, screenHeight: 1280,
    viewportWidth: 800, viewportHeight: 1280,
    devicePixelRatio: 2,
    touch: true, maxTouchPoints: 5,
    userAgent: ANDROID_TABLET_CHROME.replace("{model}", "Pixel Tablet"),
  },
  {
    id: "ipad-air",
    label: "iPad Air class",
    category: "tablet",
    os: "ios",
    screenWidth: 820, screenHeight: 1180,
    viewportWidth: 820, viewportHeight: 1180,
    devicePixelRatio: 2,
    touch: true, maxTouchPoints: 5,
    userAgent: "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  },
  {
    id: "ipad-pro-11",
    label: "iPad Pro 11 class",
    category: "tablet",
    os: "ios",
    screenWidth: 834, screenHeight: 1194,
    viewportWidth: 834, viewportHeight: 1194,
    devicePixelRatio: 2,
    touch: true, maxTouchPoints: 5,
    userAgent: "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  },
  {
    id: "windows-desktop",
    label: "Windows Desktop — 1920×1080",
    category: "desktop",
    os: "windows",
    screenWidth: 1920, screenHeight: 1080,
    viewportWidth: 1920, viewportHeight: 1080,
    devicePixelRatio: 1,
    touch: false, maxTouchPoints: 0,
    userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${DEFAULT_CHROME_MAJOR}.0.0.0 Safari/537.36`,
  },
  {
    id: "macos-desktop",
    label: "macOS Desktop — MacBook Pro 14 class",
    category: "desktop",
    os: "macos",
    screenWidth: 1512, screenHeight: 982,
    viewportWidth: 1512, viewportHeight: 982,
    devicePixelRatio: 2,
    touch: false, maxTouchPoints: 0,
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${DEFAULT_CHROME_MAJOR}.0.0.0 Safari/537.36`,
  },
  {
    id: "linux-desktop",
    label: "Linux Desktop — 1920×1080",
    category: "desktop",
    os: "linux",
    screenWidth: 1920, screenHeight: 1080,
    viewportWidth: 1920, viewportHeight: 1080,
    devicePixelRatio: 1,
    touch: false, maxTouchPoints: 0,
    userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${DEFAULT_CHROME_MAJOR}.0.0.0 Safari/537.36`,
  },
] as const;

const BY_ID = new Map(DEVICE_PRESETS.map((preset) => [preset.id, preset]));

/** The preset with this id, or undefined for blank/unknown ids. */
export function devicePresetById(id: string | undefined | null): DevicePreset | undefined {
  return id ? BY_ID.get(id.trim()) : undefined;
}

export function isMobilePreset(preset: DevicePreset | undefined | null): boolean {
  return !!preset && preset.category !== "desktop";
}

/** True when the profile carries a known mobile/tablet emulation preset. */
export function hasMobilePreset(profile: { devicePreset?: string }): boolean {
  return isMobilePreset(devicePresetById(profile.devicePreset));
}

/**
 * Validate a stored/submitted preset id. Blank means "no preset" (undefined);
 * an unknown id is an error, never silently dropped, so a profile created by
 * a newer AXD version fails loudly instead of losing its device.
 */
export function normalizeDevicePresetId(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !BY_ID.has(value.trim())) {
    throw new Error(`unsupported device preset: ${String(value)}`);
  }
  return value.trim();
}

/** Presets grouped for pickers, in display order. */
export function devicePresetsByCategory(): Array<{ category: DeviceCategory; label: string; presets: DevicePreset[] }> {
  return ([
    ["mobile", "Mobile"],
    ["tablet", "Tablet"],
    ["desktop", "Desktop"],
  ] as const).map(([category, label]) => ({
    category,
    label,
    presets: DEVICE_PRESETS.filter((preset) => preset.category === category),
  }));
}

/** One-line preset summary for pickers and the Device Presets screen. */
export function devicePresetSummary(preset: DevicePreset): string {
  const touch = preset.touch ? `touch (${preset.maxTouchPoints} points)` : "no touch";
  return `${preset.screenWidth}×${preset.screenHeight} · DPR ${preset.devicePixelRatio} · ${touch}`;
}

/**
 * The profile fields a preset drives. Applying a preset sets the stored
 * screen and user-agent from the preset. A desktop preset also sets the
 * engine persona (`platformOs`) to its OS. A mobile/tablet preset keeps the
 * existing desktop engine persona (or the host's) because the engine cannot
 * take an Android/iOS platform flag — emulation is layered on at launch.
 */
export interface PresetProfileFields {
  devicePreset?: string;
  screenWidth: number;
  screenHeight: number;
  ua: string;
  platformOs?: string;
}

export function applyDevicePreset<T extends PresetProfileFields>(
  profile: T,
  presetId: string | undefined,
  hostOs: "windows" | "macos" | "linux",
): T {
  const preset = devicePresetById(normalizeDevicePresetId(presetId));
  if (!preset) {
    delete profile.devicePreset;
    return profile;
  }
  const issues = validatePresetConsistency(preset);
  if (issues.length) throw new Error(`inconsistent device preset ${preset.id}: ${issues.join("; ")}`);
  profile.devicePreset = preset.id;
  profile.screenWidth = preset.screenWidth;
  profile.screenHeight = preset.screenHeight;
  profile.ua = preset.userAgent;
  if (preset.category === "desktop") {
    profile.platformOs = preset.os;
  } else {
    // Mobile/tablet emulation runs on the desktop engine of THIS computer.
    // Pin the engine persona to the host OS: a leftover macOS persona (from
    // a fingerprint preset or an iPhone/iPad choice) makes the Chromium
    // runtime refuse to launch on Windows, which is exactly how a new
    // mobile profile failed to open in the first Windows test build.
    profile.platformOs = hostOs;
  }
  return profile;
}


/**
 * Simplified device choice shown in the UI. Users pick Android / iOS /
 * Tablet / Desktop only; the concrete preset model stays internal and is
 * chosen automatically (rotated by seed for variety across profiles).
 */
export type DeviceChoice = "desktop" | "android" | "ios" | "tablet";

export const DEVICE_CHOICES: ReadonlyArray<{ id: DeviceChoice; label: string }> = [
  { id: "desktop", label: "Desktop" },
  { id: "android", label: "Android" },
  { id: "ios", label: "iOS" },
  { id: "tablet", label: "Tablet" },
];

const CHOICE_PRESETS: Record<Exclude<DeviceChoice, "desktop">, readonly string[]> = {
  android: ["android-pixel-8", "android-galaxy-s24"],
  ios: ["iphone-15-pro", "iphone-se"],
  tablet: ["android-tablet-pixel", "ipad-air", "ipad-pro-11"],
};

/** Internal preset id for a UI device choice; undefined for Desktop. */
export function presetIdForChoice(choice: DeviceChoice, seed = 0): string | undefined {
  if (choice === "desktop") return undefined;
  const ids = CHOICE_PRESETS[choice];
  return ids[Math.abs(Math.trunc(seed)) % ids.length];
}

/** UI device choice an existing preset belongs to (for editing profiles). */
export function choiceForPreset(preset: DevicePreset | undefined | null): DeviceChoice {
  if (!preset || preset.category === "desktop") return "desktop";
  if (preset.category === "tablet") return "tablet";
  return preset.os === "ios" ? "ios" : "android";
}

/** Short category label for rosters: Android / iOS / Tablet / Desktop. */
export function deviceCategoryLabel(preset: DevicePreset | undefined | null): string {
  switch (choiceForPreset(preset)) {
    case "android": return "Android";
    case "ios": return "iOS";
    case "tablet": return "Tablet";
    default: return "Desktop";
  }
}

/** One CDP command of the launch-time emulation setup. */
export interface EmulationCommand {
  method: string;
  params: Record<string, unknown>;
}

/**
 * The CDP commands that apply a preset to one Chromium page target:
 * device metrics (viewport + DPR + mobile flag), touch emulation, and the
 * user-agent override. Pure, so payload construction is unit-tested without
 * a browser. Desktop presets need no emulation and return no commands.
 */
/**
 * User-agent client-hints metadata that AGREES with the preset UA, so the
 * Sec-CH-UA / Sec-CH-UA-Mobile / Sec-CH-UA-Platform / Sec-CH-UA-Model
 * headers a site reads match the emulated device instead of leaking the
 * desktop engine's hints next to a mobile UA. This is standard device
 * emulation consistency (the same metadata Chrome itself sends on the
 * real device class), not fingerprint spoofing.
 *
 * Android presets carry the Chrome brand list parsed from their UA.
 * iOS presets use a Safari UA: Safari sends no Chromium client hints, so
 * the brand lists are empty (no contradictory Chromium brand) while
 * platform/mobile/model still agree with the UA.
 */
export function userAgentMetadata(preset: DevicePreset, chromeMajor?: number): Record<string, unknown> {
  const mobile = preset.category === "mobile";
  if (preset.os === "android") {
    const version = String(chromeMajor && chromeMajor > 0 ? Math.trunc(chromeMajor) : DEFAULT_CHROME_MAJOR);
    const model = /Android [^;]+; ([^)]+)\)/.exec(preset.userAgent)?.[1] ?? "";
    const brands = [
      { brand: "Chromium", version },
      { brand: "Google Chrome", version },
      { brand: "Not-A.Brand", version: "99" },
    ];
    return {
      brands,
      fullVersionList: brands.map(({ brand, version: v }) => ({
        brand,
        version: brand === "Not-A.Brand" ? "99.0.0.0" : `${v}.0.0.0`,
      })),
      platform: "Android",
      platformVersion: "14.0.0",
      architecture: "",
      model,
      mobile,
      bitness: "",
    };
  }
  // iOS / iPadOS Safari.
  const osVersion = /OS (\d+)_(\d+)/.exec(preset.userAgent);
  return {
    brands: [],
    fullVersionList: [],
    platform: "iOS",
    platformVersion: osVersion ? `${osVersion[1]}.${osVersion[2]}.0` : "17.4.0",
    architecture: "",
    model: preset.category === "tablet" ? "iPad" : "iPhone",
    mobile,
    bitness: "",
  };
}

export interface EmulationOptions {
  acceptLanguage?: string;
  /** Profile timezone (IANA name); applied so page time agrees with the profile. */
  timezone?: string;
  /** Profile locale (BCP-47); applied so navigator.language agrees with Accept-Language. */
  locale?: string;
  /**
   * Chrome major of the engine actually launching the profile. The Android
   * UA and client hints are rewritten to this major so they agree with the
   * kernel's feature set instead of claiming an older browser.
   */
  chromeMajor?: number;
  /**
   * Page scale used only when the browser window cannot shrink to the
   * preset viewport (Chromium enforces a ~500px minimum window width on
   * Windows, wider than every phone viewport). Scaling renders the true
   * preset viewport edge-to-edge in the wider window while pages still
   * read the preset's real innerWidth/screen.width — unlike widening the
   * viewport, which made a Pixel 8 report a 484px screen no such phone
   * has. See mobile-emulation.ts.
   */
  scale?: number;
  /**
   * Layout height below the preset viewport height, paired with `scale`
   * so the scaled page fits the window height. screenHeight stays the
   * preset's; innerHeight < screen.height matches real phone browsers.
   */
  heightOverride?: number;
}

/**
 * Expand a profile locale into the Accept-Language value a real Chrome on
 * that device sends: the locale, its base language, then English fallbacks
 * with descending q-values. Sending the bare locale ("ur-PK" alone) is a
 * shape no real browser produces and forces sites into that one language.
 */
export function acceptLanguageForLocale(locale: string | undefined): string | undefined {
  const valid = validLocale(locale);
  if (!valid) return undefined;
  const parts = [valid];
  const base = valid.split("-")[0]!;
  if (base !== valid) parts.push(`${base};q=0.9`);
  if (base !== "en") parts.push("en-US;q=0.8", "en;q=0.7");
  else if (valid !== "en-US") parts.push("en;q=0.9");
  return parts.join(",");
}

function validTimezone(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return undefined;
  }
}

function validLocale(value: string | undefined): string | undefined {
  return value && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(value) ? value : undefined;
}

export function emulationCommands(
  preset: DevicePreset,
  opts: EmulationOptions = {},
): EmulationCommand[] {
  if (preset.category === "desktop") return [];
  const timezone = validTimezone(opts.timezone);
  const locale = validLocale(opts.locale);
  const chromeMajor = opts.chromeMajor && opts.chromeMajor > 0 ? Math.trunc(opts.chromeMajor) : DEFAULT_CHROME_MAJOR;
  const userAgent = preset.userAgent.replace(/Chrome\/\d+\.0\.0\.0/, `Chrome/${chromeMajor}.0.0.0`);
  const scale = opts.scale && opts.scale > 1 ? Math.min(opts.scale, 1.5) : undefined;
  return [
    {
      // AXD sapphire instead of a white flash while the first page paints.
      method: "Emulation.setDefaultBackgroundColorOverride",
      params: { color: { r: 6, g: 42, b: 110, a: 1 } },
    },
    {
      method: "Emulation.setDeviceMetricsOverride",
      params: {
        width: preset.viewportWidth,
        height: opts.heightOverride && opts.heightOverride >= 320 && opts.heightOverride < preset.viewportHeight
          ? Math.round(opts.heightOverride)
          : preset.viewportHeight,
        deviceScaleFactor: preset.devicePixelRatio,
        mobile: preset.category === "mobile",
        screenWidth: preset.screenWidth,
        screenHeight: preset.screenHeight,
        positionX: 0,
        positionY: 0,
        ...(scale ? { scale } : {}),
        screenOrientation: { type: "portraitPrimary", angle: 0 },
      },
    },
    {
      method: "Emulation.setTouchEmulationEnabled",
      params: { enabled: preset.touch, maxTouchPoints: preset.maxTouchPoints },
    },
    {
      method: "Emulation.setUserAgentOverride",
      params: {
        userAgent,
        ...(opts.acceptLanguage ? { acceptLanguage: opts.acceptLanguage } : {}),
        userAgentMetadata: userAgentMetadata(preset, chromeMajor),
      },
    },
    ...(timezone
      ? [{ method: "Emulation.setTimezoneOverride", params: { timezoneId: timezone } }]
      : []),
    ...(locale
      ? [{ method: "Emulation.setLocaleOverride", params: { locale } }]
      : []),
  ];
}

/**
 * Self-check that a preset's signals tell one consistent story: UA model vs
 * client-hints model, UA Chrome major vs the launching engine, viewport vs
 * screen, DPR/touch sanity, and a valid locale/timezone pair. Returns the
 * list of problems (empty when consistent). Used by tests for every preset
 * and available at generation time; it only reports, never spoofs.
 */
export function validatePresetConsistency(
  preset: DevicePreset,
  opts: { chromeMajor?: number; locale?: string; timezone?: string } = {},
): string[] {
  const issues: string[] = [];
  if (preset.viewportWidth > preset.screenWidth || preset.viewportHeight > preset.screenHeight) {
    issues.push(`viewport ${preset.viewportWidth}x${preset.viewportHeight} exceeds screen ${preset.screenWidth}x${preset.screenHeight}`);
  }
  if (!(preset.devicePixelRatio >= 1 && preset.devicePixelRatio <= 4)) {
    issues.push(`implausible devicePixelRatio ${preset.devicePixelRatio}`);
  }
  if (preset.category === "desktop") {
    if (preset.touch || preset.maxTouchPoints !== 0) issues.push("desktop preset claims touch");
  } else if (!preset.touch || preset.maxTouchPoints < 1) {
    issues.push("mobile/tablet preset lacks touch points");
  }
  const metadata = userAgentMetadata(preset, opts.chromeMajor) as {
    model?: string; mobile?: boolean; platform?: string;
    brands?: Array<{ brand: string; version: string }>;
  };
  if (preset.os === "android") {
    const uaModel = /Android [^;]+; ([^)]+)\)/.exec(preset.userAgent)?.[1];
    if (!uaModel || metadata.model !== uaModel) issues.push(`UA model ${uaModel} != client-hints model ${metadata.model}`);
    if (!/Android/.test(preset.userAgent) || metadata.platform !== "Android") issues.push("Android UA/platform mismatch");
    const expectedMajor = String(opts.chromeMajor && opts.chromeMajor > 0 ? Math.trunc(opts.chromeMajor) : DEFAULT_CHROME_MAJOR);
    const brand = metadata.brands?.find((b) => b.brand === "Google Chrome");
    if (brand?.version !== expectedMajor) issues.push(`client-hints Chrome ${brand?.version} != engine major ${expectedMajor}`);
    const uaMajor = /Chrome\/(\d+)\./.exec(preset.userAgent)?.[1];
    if (!opts.chromeMajor && uaMajor !== expectedMajor) issues.push(`UA Chrome ${uaMajor} != default engine major ${expectedMajor}`);
    const mobileUa = / Mobile Safari\//.test(preset.userAgent);
    if (mobileUa !== (preset.category === "mobile")) issues.push("Mobile UA token disagrees with category");
    if (metadata.mobile !== (preset.category === "mobile")) issues.push("client-hints mobile flag disagrees with category");
  }
  if (preset.os === "ios") {
    if (!/(iPhone|iPad)/.test(preset.userAgent)) issues.push("iOS UA lacks iPhone/iPad token");
    if (metadata.platform !== "iOS") issues.push("iOS client-hints platform mismatch");
    if ((metadata.brands?.length ?? 0) !== 0) issues.push("Safari UA must not carry Chromium brands");
  }
  if (opts.locale !== undefined && !validLocale(opts.locale)) issues.push(`invalid locale ${opts.locale}`);
  if (opts.timezone !== undefined && !validTimezone(opts.timezone)) issues.push(`invalid timezone ${opts.timezone}`);
  return issues;
}
