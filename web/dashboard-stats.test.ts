import { expect, test } from "bun:test";
import {
  dashboardStats,
  deviceOsLabel,
  isMobileProfile,
  matchesDeviceFilter,
  normalizeDeviceOs,
  type DashboardProfileLike,
} from "./dashboard-stats.ts";

const profile = (over: Partial<DashboardProfileLike>): DashboardProfileLike => ({
  engine: "chromium",
  group: "",
  proxy: null,
  running: false,
  ...over,
});

test("device OS labels cover desktop and mobile, unknown stays a dash", () => {
  expect(deviceOsLabel(profile({ deviceOs: "windows" }))).toBe("Windows");
  expect(deviceOsLabel(profile({ deviceOs: "macos" }))).toBe("macOS");
  expect(deviceOsLabel(profile({ deviceOs: "linux" }))).toBe("Linux");
  expect(deviceOsLabel(profile({ deviceOs: "android" }))).toBe("Android");
  expect(deviceOsLabel(profile({ deviceOs: "ios" }))).toBe("iOS");
  expect(deviceOsLabel(profile({ mobilePersona: true }))).toBe("Mobile");
  expect(deviceOsLabel(profile({}))).toBe("—");
  expect(normalizeDeviceOs(" Windows ")).toBe("windows");
  expect(normalizeDeviceOs("plan9")).toBeNull();
  expect(normalizeDeviceOs(undefined)).toBeNull();
});

test("mobile detection prefers deviceOs and falls back to the persona flag", () => {
  expect(isMobileProfile(profile({ deviceOs: "android" }))).toBe(true);
  expect(isMobileProfile(profile({ deviceOs: "ios" }))).toBe(true);
  expect(isMobileProfile(profile({ deviceOs: "windows", mobilePersona: true }))).toBe(false);
  expect(isMobileProfile(profile({ mobilePersona: true }))).toBe(true);
  expect(isMobileProfile(profile({}))).toBe(false);
});

test("device filter tabs actually partition the roster", () => {
  const roster = [
    profile({ deviceOs: "windows" }),
    profile({ deviceOs: "macos" }),
    profile({ deviceOs: "android" }),
    profile({ mobilePersona: true }),
    profile({}),
  ];
  expect(roster.filter((p) => matchesDeviceFilter(p, "all"))).toHaveLength(5);
  expect(roster.filter((p) => matchesDeviceFilter(p, "desktop"))).toHaveLength(3);
  expect(roster.filter((p) => matchesDeviceFilter(p, "mobile"))).toHaveLength(2);
});

test("dashboard stats are computed from the roster, never hardcoded", () => {
  const roster = [
    profile({ deviceOs: "windows", group: "Social", proxy: "1.2.3.4:8080", running: true }),
    profile({ deviceOs: "android", group: "Social", engine: "firefox" }),
    profile({ deviceOs: "ios", group: "Shop", proxy: "5.6.7.8:3128" }),
    profile({ group: "", running: true }),
  ];
  expect(dashboardStats(roster)).toEqual({
    total: 4,
    desktop: 2,
    mobile: 2,
    running: 2,
    groups: 2,
    withProxy: 2,
    withoutProxy: 2,
    chromium: 3,
    firefox: 1,
  });
  // A registered-but-empty group still counts when the caller supplies it.
  expect(dashboardStats(roster, 5).groups).toBe(5);
  expect(dashboardStats([])).toEqual({
    total: 0, desktop: 0, mobile: 0, running: 0, groups: 0,
    withProxy: 0, withoutProxy: 0, chromium: 0, firefox: 0,
  });
});
