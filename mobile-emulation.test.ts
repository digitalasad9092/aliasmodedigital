/**
 * Round 7: mobile profiles and the CDP emulation watcher were removed.
 * The module is an unimported stub (snapshot push cannot delete files);
 * legacy mobile-preset profiles normalize to desktop instead — see
 * axd-mobile-profiles.test.ts.
 */
import { test, expect } from "bun:test";
import * as mobileEmulation from "./mobile-emulation.ts";

test("mobile emulation module exports nothing (feature removed)", () => {
  expect(Object.keys(mobileEmulation)).toEqual([]);
});
