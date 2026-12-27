import { expect, test } from "bun:test";
import {
  dashboardStats,
  deviceOsLabel,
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

test("device OS labels cover desktop platforms, unknown stays a dash", () => {
  expect(deviceOsLabel(profile({ deviceOs: "windows" }))).toBe("Windows");
  expect(deviceOsLabel(profile({ deviceOs: "macos" }))).toBe("macOS");
  expect(deviceOsLabel(profile({ deviceOs: "linux" }))).toBe("Linux");
  // Mobile profiles were removed in round 7: legacy mobile values are unknown.
  expect(deviceOsLabel(profile({ deviceOs: "android" }))).toBe("—");
  expect(deviceOsLabel(profile({ deviceOs: "ios" }))).toBe("—");
  expect(deviceOsLabel(profile({ mobilePersona: true }))).toBe("Mobile");
  expect(deviceOsLabel(profile({}))).toBe("—");
  expect(normalizeDeviceOs(" Windows ")).toBe("windows");
  expect(normalizeDeviceOs("android")).toBeNull();
  expect(normalizeDeviceOs("plan9")).toBeNull();
  expect(normalizeDeviceOs(undefined)).toBeNull();
});

test("dashboard stats are computed from the roster, never hardcoded", () => {
  const roster = [
    profile({ deviceOs: "windows", group: "Social", proxy: "1.2.3.4:8080", running: true }),
    profile({ deviceOs: "macos", group: "Social", engine: "firefox" }),
    profile({ deviceOs: "linux", group: "Shop", proxy: "5.6.7.8:3128" }),
    profile({ group: "", running: true }),
  ];
  expect(dashboardStats(roster)).toEqual({
    total: 4,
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
    total: 0, running: 0, groups: 0,
    withProxy: 0, withoutProxy: 0, chromium: 0, firefox: 0,
  });
});
