import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AXD_VERSION, ALIASMODE_VERSION } from "./version.ts";

const root = import.meta.dir;
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

test("AXD Browser version and identity stay aligned across the desktop bundle", () => {
  expect(AXD_VERSION).toBe("2.0.0");
  // Backward-compatible export for existing importers.
  expect(ALIASMODE_VERSION).toBe(AXD_VERSION);

  const packageJson = readJson("package.json");
  expect(packageJson.name).toBe("axd-browser");
  expect(packageJson.version).toBe(AXD_VERSION);

  for (const configPath of [
    "src-tauri/tauri.conf.json",
    "src-tauri/tauri.macos.conf.json",
    "src-tauri/tauri.linux.conf.json",
  ]) {
    const config = readJson(configPath);
    expect(config.productName).toBe("AXD Browser");
    expect(config.version).toBe(AXD_VERSION);
    expect(config.identifier).toBe("com.asadxdigital.axdbrowser");
    expect(config.bundle.createUpdaterArtifacts).toBe(false);
    expect(config.bundle.publisher).toBe("Asad X Digital");
    // No updater plugin config, pubkey or endpoints may remain.
    expect(config.plugins?.updater).toBeUndefined();
  }

  const cargoToml = readFileSync(join(root, "src-tauri", "Cargo.toml"), "utf8");
  expect(cargoToml.match(/^version = "([^"]+)"$/m)?.[1]).toBe(AXD_VERSION);
  const cargoLock = readFileSync(join(root, "src-tauri", "Cargo.lock"), "utf8");
  expect(
    cargoLock.match(/\[\[package\]\]\r?\nname = "axd-browser-desktop"\r?\nversion = "([^"]+)"/)?.[1],
  ).toBe(AXD_VERSION);
});

test("the AliasMode in-app updater is permanently removed", () => {
  const cargoToml = readFileSync(join(root, "src-tauri", "Cargo.toml"), "utf8");
  expect(cargoToml).not.toContain("tauri-plugin-updater");

  const libRs = readFileSync(join(root, "src-tauri", "src", "lib.rs"), "utf8");
  expect(libRs).not.toContain("tauri_plugin_updater");
  expect(libRs).not.toContain("check_for_updates");
  expect(libRs).not.toContain("update_now");
  expect(libRs).not.toContain("allow-update-bridge");

  const app = readFileSync(join(root, "web", "app.tsx"), "utf8");
  expect(app).not.toContain('invoke("check_for_updates")');
  expect(app).not.toContain('invoke("update_now"');
  expect(app).not.toContain('invoke("last_update_result")');

  // The updater-only Tauri config, if present, must not enable artifacts.
  const updaterConfigPath = join(root, "src-tauri", "tauri.updater.conf.json");
  if (existsSync(updaterConfigPath)) {
    expect(readJson("src-tauri/tauri.updater.conf.json").bundle.createUpdaterArtifacts).toBe(false);
  }
});
