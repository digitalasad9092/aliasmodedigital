/**
 * AXD dashboard derivations (Phase 2 GUI redesign).
 *
 * Everything here is computed from the real roster already in UI state —
 * the dashboard never shows sample numbers. A profile's device comes from
 * the roster's `deviceOs` (derived server-side from the stored platform /
 * user-agent); older rosters without it fall back to the mobile-persona
 * flag, and an unknown device stays unknown rather than being guessed.
 */

export type DeviceOs = "windows" | "macos" | "linux" | "android" | "ios" | "tablet";
export type DeviceFilter = "all" | "desktop" | "mobile";

export interface DashboardProfileLike {
  engine: "chromium" | "firefox";
  group: string;
  proxy: string | null;
  running: boolean;
  mobilePersona?: boolean;
  deviceOs?: string;
}

const DEVICE_LABELS: Record<DeviceOs, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
  tablet: "Tablet",
};

export function normalizeDeviceOs(value: string | undefined | null): DeviceOs | null {
  const os = (value ?? "").trim().toLowerCase();
  return os === "windows" || os === "macos" || os === "linux" || os === "android" || os === "ios" || os === "tablet"
    ? os
    : null;
}

/** The device a profile presents, or null when the roster does not say. */
export function profileDeviceOs(profile: DashboardProfileLike): DeviceOs | null {
  return normalizeDeviceOs(profile.deviceOs);
}

export function deviceOsLabel(profile: DashboardProfileLike): string {
  const os = profileDeviceOs(profile);
  if (os) return DEVICE_LABELS[os];
  // A mobile persona whose exact OS the roster did not carry is still mobile;
  // anything else unknown is shown as a dash, never invented.
  return profile.mobilePersona ? "Mobile" : "—";
}

export function isMobileProfile(profile: DashboardProfileLike): boolean {
  const os = profileDeviceOs(profile);
  if (os) return os === "android" || os === "ios" || os === "tablet";
  return profile.mobilePersona === true;
}

export function matchesDeviceFilter(profile: DashboardProfileLike, filter: DeviceFilter): boolean {
  if (filter === "all") return true;
  return filter === "mobile" ? isMobileProfile(profile) : !isMobileProfile(profile);
}

export interface DashboardStats {
  total: number;
  desktop: number;
  mobile: number;
  running: number;
  groups: number;
  withProxy: number;
  withoutProxy: number;
  chromium: number;
  firefox: number;
}

/**
 * Real counts for the dashboard stat cards. `groupCount` is the registered
 * group/folder count from UI state (a group with no profiles still counts);
 * when it is not supplied, distinct non-empty profile groups are counted.
 */
export function dashboardStats(
  profiles: DashboardProfileLike[],
  groupCount?: number,
): DashboardStats {
  const stats: DashboardStats = {
    total: profiles.length,
    desktop: 0,
    mobile: 0,
    running: 0,
    groups: groupCount ?? new Set(profiles.map((p) => p.group).filter(Boolean)).size,
    withProxy: 0,
    withoutProxy: 0,
    chromium: 0,
    firefox: 0,
  };
  for (const profile of profiles) {
    if (isMobileProfile(profile)) stats.mobile += 1;
    else stats.desktop += 1;
    if (profile.running) stats.running += 1;
    if (profile.proxy?.trim()) stats.withProxy += 1;
    else stats.withoutProxy += 1;
    if (profile.engine === "firefox") stats.firefox += 1;
    else stats.chromium += 1;
  }
  return stats;
}
