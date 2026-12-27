/**
 * Build a brand-new profile from scratch (the "New Profile" flow).
 *
 * Unlike AdsPower's multi-tab fingerprint form, the operator does NOT configure
 * the fingerprint by hand: each profile gets a crypto-random fingerprint seed
 * (uniqueness enforced by the store, including Trash), and the engine derives
 * a coherent fingerprint + UA from that seed at
 * launch (forcing a separate UA would risk UA/UA-CH desync). The operator only
 * supplies name / folder / proxy / (optional) screen; the initial host timezone
 * is saved without a network lookup. Chromium receives a deterministic launch seed;
 * Firefox receives a complete persisted Camoufox config.
 */

import type { Profile, ProfileEngine, ProxySpec } from "./types.ts";
import { completeProfileFingerprint, createFirefoxProfileConfig, firefoxPersonaOs, normalizeChromiumRuntime, normalizeLegacyMobileProfile, syncFirefoxTimezone } from "./firefox-config.ts";
import { chromiumDeviceScale, defaultChromiumRuntime, hostDisplayScale, hostDisplaySize } from "./aliasmode-chromium.ts";
import { generateProfileHardware, hostPlatformOs, newChromiumIdentity, newProfileGpuIdentity, platformFromUA, randomFingerprintSeed, seedFraction, switchOff } from "./fingerprint.ts";
import { hostGpuVendor } from "./host-gpu.ts";
import { normalizeProxySpec } from "./proxy.ts";
import { isFirefoxAddonId } from "./extensions.ts";
import { parseStrictCustomNo, parseStrictResolution, parsePlatformOs } from "./parse.ts";

export interface NewProfileInput {
  /** Browser identity engine. Omitted means this computer's default engine. */
  engine?: ProfileEngine;
  /** "aliasmode" (Chromium 159) or "cloakbrowser". Omitted means Chromium 159 where this computer can run it. */
  chromiumRuntime?: string;
  name?: string;
  group?: string;
  /** Account platform: "x.com", "telegram.org", or "" (none). */
  platform?: string;
  username?: string;
  password?: string;
  email?: string;
  emailPassword?: string;
  twofa?: string;
  proxy?: { type?: string; host?: string; port?: string; user?: string; pass?: string } | null;
  /**
   * "1920x1080" / "1920*1080"; empty → this computer's display for Firefox, else a random realistic
   * resolution no smaller than that display.
   */
  screen?: string;
  /** Fingerprint OS override: "windows" | "macos" | "linux". Empty/omitted → host OS. */
  platformOs?: string;
  /**
   * Deprecated (round 7): mobile profiles were removed. Accepted for API
   * backward compatibility and ignored — every new profile is desktop.
   */
  devicePreset?: string;
  /** Operator-chosen serial shown in the roster and the browser window title. */
  customNo?: string;
  /** IANA timezone that stays when the proxy changes. Empty/omitted → the proxy's or this computer's. */
  timezone?: string;
  /** BCP-47 language that stays when the proxy changes. Empty/omitted → automatic. */
  locale?: string;
  /** Processor count, e.g. "8". Empty/omitted → automatic. */
  cores?: string;
  /** Save proxy traffic: no images, no autoplay. */
  blockMedia?: boolean;
}

// Realistic desktop resolutions, so each created profile gets a varied screen.
const SCREENS: Array<[number, number]> = [
  [1920, 1080],
  [1536, 864],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [2560, 1440],
];

function randomId(): string {
  // Rejection-sample bytes < 252 (= 7*36) so every base36 char is equally
  // likely; a plain % 36 over-represents residues 0-3.
  const chars: string[] = [];
  while (chars.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < 252 && chars.length < 8) chars.push((byte % 36).toString(36));
    }
  }
  return chars.join(""); // 8 base36 chars, AdsPower-ish
}

/**
 * This computer's display as a new profile's pages would measure it, or null when unknown.
 * Chromium 155 on Windows reports the stored screen divided by the display scale, as Chrome
 * does there; every other engine reports the stored screen.
 */
export function hostScreenFloor(
  engine: ProfileEngine,
  chromiumRuntime: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): { width: number; height: number } | null {
  const display = hostDisplaySize(env);
  if (!display) return null;
  const hostScale = hostDisplayScale(env);
  const scale = hostScale / (engine === "chromium" ? chromiumDeviceScale(platform, chromiumRuntime, hostScale) : 1);
  return { width: Math.round(display.width / scale), height: Math.round(display.height / scale) };
}

/**
 * A random realistic resolution not smaller than `floor`, or `floor` itself when none is.
 * On a smaller screen a maximized window would have to shrink to fit it.
 */
export function defaultScreen(floor: { width: number; height: number } | null, random = Math.random): { width: number; height: number } {
  const fits = SCREENS.filter(([width, height]) => !floor || (width >= floor.width && height >= floor.height));
  if (!fits.length) return floor!;
  const [width, height] = fits[Math.floor(random() * fits.length)]!;
  return { width, height };
}

/**
 * The engine of a new profile that names none: AliasMode Chromium on Windows and AliasMode
 * Firefox on macOS and Linux. CloakBrowser profiles on one computer can be linked to each other.
 */
export function defaultProfileEngine(platform: NodeJS.Platform = process.platform): ProfileEngine {
  return platform === "darwin" || platform === "linux" ? "firefox" : "chromium";
}

/** A unique profile id, collision-checked against `exists`. */
export function generateId(exists: (id: string) => boolean): string {
  for (let i = 0; i < 100; i++) {
    const id = randomId();
    if (!exists(id)) return id;
  }
  throw new Error("could not generate a unique profile id");
}

/** This computer's GPU vendor for a new profile, unless the gpu-family switch is off. */
function newProfileGpuVendor(): string | undefined {
  return switchOff("gpu-family") ? undefined : hostGpuVendor();
}

/** `gpuVendor` is this computer's GPU vendor: a new profile claims a GPU of that vendor where it can. */
export function buildNewProfile(
  input: NewProfileInput,
  exists: (id: string) => boolean,
  seedFor: (id: string) => number = () => randomFingerprintSeed(),
  gpuVendor = newProfileGpuVendor(),
): Profile {
  const id = generateId(exists);
  const seed = seedFor(id);

  const proxy: ProxySpec | null = normalizeProxySpec(input.proxy);

  // A named Chromium runtime implies Chromium. A CloakBrowser profile stores no runtime.
  const engine = input.engine ?? (input.chromiumRuntime ? "chromium" : defaultProfileEngine());
  if (engine !== "chromium" && engine !== "firefox") throw new Error("unsupported profile engine");
  const chromiumRuntime = input.chromiumRuntime
    ? normalizeChromiumRuntime(input.chromiumRuntime, engine)
    : engine === "chromium" ? defaultChromiumRuntime() : undefined;
  const screen = (input.screen || "").trim();
  // A real Firefox reports the display it runs on, and its window then fits that display.
  const display = hostScreenFloor(engine, chromiumRuntime);
  // The auto screen is drawn from the seed (not Math.random), so the whole
  // generated tuple is a function of the unique seed.
  const selected = screen ? parseStrictResolution(screen) : engine === "firefox" && display ? display : defaultScreen(display, () => seedFraction(seed ^ 0x51ab3));
  const platformOs = parsePlatformOs(input.platformOs) ?? hostPlatformOs();
  const firefox = engine === "firefox"
    ? createFirefoxProfileConfig(selected.width, selected.height, platformOs, seed, gpuVendor)
    : undefined;
  const identity = chromiumRuntime ? newChromiumIdentity(newProfileGpuIdentity(platformOs, hostPlatformOs(), gpuVendor)) : undefined;
  const firefoxUa = firefox?.config["navigator.userAgent"];
  const firefoxScreenWidth = firefox?.config["screen.width"];
  const firefoxScreenHeight = firefox?.config["screen.height"];
  const firefoxTimezone = firefox?.config.timezone;

  const profile = completeProfileFingerprint({
    id,
    engine,
    ...(chromiumRuntime ? { chromiumRuntime } : {}),
    ...(identity ? { identity } : {}),
    ...(engine === "chromium" && !chromiumRuntime ? { hardware: generateProfileHardware(seed) } : {}),
    ...(firefox ? { firefox } : {}),
    accId: "",
    name: (input.name || "").trim() || id, // AdsPower auto-names blank profiles after the id
    group: (input.group || "").trim(),
    platform: (input.platform || "").trim(),
    username: (input.username || "").trim(),
    password: input.password || "",
    email: (input.email || "").trim(),
    emailPassword: input.emailPassword || "",
    twofa: (input.twofa || "").trim(),
    proxy,
    customNo: parseStrictCustomNo(input.customNo),
    ua: typeof firefoxUa === "string" ? firefoxUa : "", // Firefox's UA is generated with its persisted Camoufox config
    // ...but the platform must be pinned, or a blank UA means no
    // --fingerprint-platform flag and the browser inherits whatever host it
    // happens to run on — a silent identity change on a move between boxes.
    // An explicit operator choice wins; otherwise fall back to the host OS.
    platformOs,
    timezone: typeof firefoxTimezone === "string" ? firefoxTimezone : Intl.DateTimeFormat().resolvedOptions().timeZone,
    screenWidth: typeof firefoxScreenWidth === "number" ? firefoxScreenWidth : selected.width,
    screenHeight: typeof firefoxScreenHeight === "number" ? firefoxScreenHeight : selected.height,
    fingerprintSeed: seed,
    cookies: [],
    seeded: false,
  });
  return profile;
}

/**
 * "New identity": the profile with the fingerprint a new profile on the same system, engine and
 * runtime gets: a random seed that `taken` does not use, a new screen and new hardware. Its
 * cookies, display scale, stored identity and measured or imported fingerprints go; the GPU decision
 * is made again on this computer. Name, folder, proxy, login
 * details, notes, tags and extensions stay.
 */
export function freshIdentity(
  profile: Profile,
  taken: (seed: number) => boolean = () => false,
  gpuVendor = newProfileGpuVendor(),
): Profile {
  profile = normalizeLegacyMobileProfile(profile);
  let seed: number;
  do seed = randomFingerprintSeed();
  while (seed === profile.fingerprintSeed || taken(seed));
  const engine = profile.engine ?? "chromium";
  const fresh = buildNewProfile({
    engine,
    ...(engine === "chromium" ? { chromiumRuntime: profile.chromiumRuntime ?? "cloakbrowser" } : {}),
    platformOs: engine === "firefox" ? firefoxPersonaOs(profile) : profile.platformOs,
  }, () => false, () => seed, gpuVendor);
  // The stored identity goes too: the new one takes this computer's GPU decision, as a new profile does.
  const { displayScale: _scale, fpObserved: _observed, fpExpected: _expected, fpVerdict: _verdict, hardware, identity: _identity, ...kept } = profile;
  const next: Profile = {
    ...kept,
    // The old identity's language, never this computer's.
    locale: completeProfileFingerprint(profile).locale,
    ...(fresh.firefox ? { firefox: fresh.firefox, ua: fresh.ua, platformOs: fresh.platformOs } : {}),
    // Without stored hardware, the engine draws it from the seed.
    ...(hardware && fresh.hardware ? { hardware: fresh.hardware } : {}),
    ...(fresh.identity ? { identity: fresh.identity } : {}),
    screenWidth: fresh.screenWidth,
    screenHeight: fresh.screenHeight,
    fingerprintSeed: seed,
    cookies: [],
    seeded: false,
  };
  if (next.firefox) {
    // The fresh config carries this computer's timezone; keep the old identity's.
    const { timezone: _host, ...config } = next.firefox.config;
    const oldTimezone = profile.firefox?.config.timezone;
    const timezone = profile.timezone || (typeof oldTimezone === "string" ? oldTimezone : "");
    next.firefox = { ...next.firefox, config: { ...config, ...(timezone ? { timezone } : {}) } };
  }
  return completeProfileFingerprint(next);
}

/**
 * A new imported profile that names no browser, as AdsPower and other tools export it, gets the
 * browser of every other new profile on this computer. It keeps its screen, system, seed and
 * timezone. Chrome extensions need Chromium.
 */
export function withDefaultBrowser(profile: Profile, gpuVendor = newProfileGpuVendor()): Profile {
  const engine = profile.engine ?? (profile.extensions?.some((id) => !isFirefoxAddonId(id)) ? "chromium" : defaultProfileEngine());
  if (engine === "chromium") {
    const chromiumRuntime = defaultChromiumRuntime();
    const gpu = chromiumRuntime
      ? newProfileGpuIdentity(parsePlatformOs(profile.platformOs) ?? platformFromUA(profile.ua) ?? hostPlatformOs(), hostPlatformOs(), gpuVendor)
      : undefined;
    const identity = chromiumRuntime ? newChromiumIdentity(gpu) : undefined;
    return { ...profile, engine, ...(chromiumRuntime ? { chromiumRuntime } : {}), ...(identity ? { identity } : {}) };
  }
  const platformOs = parsePlatformOs(profile.platformOs) ?? hostPlatformOs();
  const firefox = createFirefoxProfileConfig(profile.screenWidth, profile.screenHeight, platformOs, profile.fingerprintSeed, gpuVendor);
  const { "navigator.userAgent": ua, "screen.width": width, "screen.height": height, timezone } = firefox.config;
  const imported: Profile = {
    ...profile,
    engine,
    firefox,
    platformOs,
    ua: typeof ua === "string" ? ua : "",
    screenWidth: typeof width === "number" ? width : profile.screenWidth,
    screenHeight: typeof height === "number" ? height : profile.screenHeight,
    timezone: profile.timezone || (typeof timezone === "string" ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone),
  };
  syncFirefoxTimezone(imported);
  // A legacy AXD mobile-preset import becomes a desktop profile (round 7).
  return completeProfileFingerprint(normalizeLegacyMobileProfile(imported));
}

/** "Shop 1" → "Shop 1 copy", then "Shop 1 copy 2", … skipping names in use. */
export function duplicateProfileName(name: string, existingNames: Iterable<string>): string {
  const taken = new Set([...existingNames].map((value) => value.trim().toLowerCase()));
  const base = name.trim() || "Profile";
  const first = `${base} copy`;
  if (!taken.has(first.toLowerCase())) return first;
  for (let n = 2; ; n++) {
    const candidate = `${base} copy ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * Duplicate a profile as a brand-new, isolated profile (AXD Phase 3).
 *
 * Copied: name (with a " copy" suffix), group, account platform, engine and
 * Chromium runtime, device platform, screen, proxy, timezone/locale (and
 * their manual flags), block-media, tags, extensions and the stored
 * account credentials — it is the operator's own profile, duplicated on
 * purpose.
 *
 * NOT copied: cookies/session (the copy starts logged out, with its own
 * storage), the fingerprint seed/identity (a fresh seed is generated, so
 * the copy is a distinct browser identity), measured/expected fingerprints,
 * display scale, the custom NO. serial, and any quarantined proxy error.
 */
export function duplicateProfile(
  source: Profile,
  exists: (id: string) => boolean,
  existingNames: Iterable<string> = [],
  gpuVendor = newProfileGpuVendor(),
): Profile {
  source = normalizeLegacyMobileProfile(source);
  const engine = source.engine ?? "chromium";
  const fresh = buildNewProfile({
    engine,
    ...(engine === "chromium" ? { chromiumRuntime: source.chromiumRuntime ?? "cloakbrowser" } : {}),
    name: duplicateProfileName(source.name, existingNames),
    group: source.group,
    platform: source.platform ?? "",
    screen: `${source.screenWidth}x${source.screenHeight}`,
    platformOs: engine === "firefox" ? firefoxPersonaOs(source) : source.platformOs,
    username: source.username,
    password: source.password,
    email: source.email ?? "",
    emailPassword: source.emailPassword ?? "",
    twofa: source.twofa,
    proxy: source.proxy ? { ...source.proxy } : null,
    ...(source.timezone ? { timezone: source.timezone } : {}),
    ...(source.locale ? { locale: source.locale } : {}),
  }, exists, undefined, gpuVendor);
  const copy: Profile = {
    ...fresh,
    // buildNewProfile already minted a fresh id, seed and engine identity;
    // carry over the settings it does not accept as input.
    // buildNewProfile takes timezone/locale only as later fingerprint edits,
    // so carry the source values over explicitly.
    ...(source.timezone ? { timezone: source.timezone } : {}),
    ...(source.locale ? { locale: source.locale } : {}),
    ...(source.blockMedia ? { blockMedia: true as const } : {}),
    ...(source.timezoneManual ? { timezoneManual: true } : {}),
    ...(source.localeManual ? { localeManual: true } : {}),
    ...(source.extensions?.length ? { extensions: [...source.extensions] } : {}),
    ...(source.tags?.length ? { tags: [...source.tags] } : {}),
    cookies: [],
    seeded: false,
  };
  if (copy.firefox && source.timezone) {
    const { timezone: _host, ...config } = copy.firefox.config;
    copy.firefox = { ...copy.firefox, config: { ...config, timezone: source.timezone } };
  }
  return completeProfileFingerprint(copy);
}

/**
 * Give a profile a different fingerprint seed in place (round 7 uniqueness
 * enforcement): used when a generated/imported seed is already taken by
 * another profile. Seed-derived stored fields are redrawn (CloakBrowser
 * hardware); measured/imported fingerprint expectations are dropped
 * because the identity they described no longer exists. Cookies, storage,
 * proxy, timezone/locale and screen are untouched.
 */
export function reseedProfile(profile: Profile, seed: number): Profile {
  const next: Profile = { ...profile, fingerprintSeed: seed };
  if ((next.engine ?? "chromium") === "chromium" && !next.chromiumRuntime && next.hardware) {
    next.hardware = generateProfileHardware(seed);
  }
  delete next.fpExpected;
  delete next.fpVerdict;
  return next;
}
