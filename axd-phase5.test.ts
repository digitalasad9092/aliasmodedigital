import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (...parts: string[]) => readFileSync(join(import.meta.dir, ...parts), "utf8").replaceAll("\r\n", "\n");
const app = read("web", "app.tsx");
const styles = read("web", "styles.css");
const agent = read("web", "agent.tsx");

test("Phase 5: Help is a real page with getting started, emulation limits and real shortcuts", () => {
  expect(app).toContain('help: "Help & Support"');
  expect(app).toContain('onClick={() => setView("help")}');
  expect(app).toContain('t("Getting started")');
  expect(app).toContain('t("Mobile profiles are emulation")');
  expect(app).toContain("not a real Android or iOS device or operating system");
  expect(app).toContain('t("Focus profile search")');
  // No fake AXD ticket system before the cloud phases.
  expect(app).toContain("there is no AXD ticket system yet");
  expect(app).not.toContain("Submit a ticket");
});

test("Phase 5: Settings shows real engine and storage data, no update UI", () => {
  expect(app).toContain('t("Browser engines")');
  expect(app).toContain("appMode?.defaultEngine");
  expect(app).toContain("runtimeDownloads.length");
  expect(app).toContain('t("Storage")');
  expect(app).toContain("setDataRoot(health.root)");
  expect(app).toContain("diskSpace.freeBytes");
  expect(app).toContain("Built on the open-source AliasMode project, licensed under Apache-2.0");
  expect(app).toContain("This build does not check for updates.");
  expect(app).not.toContain("Check for updates");
});

test("Phase 5: Extensions can be searched and filtered by engine", () => {
  expect(app).toContain('aria-label={t("Search extensions")}');
  expect(app).toContain("extEngineFilter");
  expect(app).toContain('t("No extensions match")');
  // Existing install/assign flows are preserved.
  expect(app).toContain("doInstallWebStoreExtension");
  expect(app).toContain("applyGroupExtensionDefault");
});

test("Phase 5: remaining screens share the AXD sapphire consistency layer", () => {
  expect(styles).toContain("AXD Phase 5");
  expect(styles).toContain(".tools-intro, .agent-empty");
  expect(styles).toContain(".axd-filterbar");
  expect(styles).toContain("@media (max-width: 860px)");
  expect(agent).toContain("while you use AXD Browser.");
  expect(agent).not.toContain("while you use AliasMode.");
  // Upstream cloud/support labels stay truthful until AXD cloud exists.
  expect(agent).toContain("Sign in to AliasMode Cloud");
});
