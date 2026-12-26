import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(import.meta.dir, "..", path), "utf8");

test("the macOS installer, build and release workflows agree on the release file names", () => {
  const installer = read("scripts/install-macos.sh");
  const build = read(".github/workflows/macos-desktop.yml");
  const release = read(".github/workflows/macos-release.yml");

  // Apple Silicon files end in _aarch64 and Intel files in _x64, as Tauri names the .dmg.
  expect(installer).toContain('build="aarch64"');
  expect(installer).toContain('build="x64"');
  expect(installer).toContain('archive="AliasMode_${version}_${build}.app.tar.gz"');
  expect(installer).toContain('"$base/v$version/SHA256SUMS-macos.txt"');
  expect(build).toContain("arch: aarch64,");
  expect(build).toContain("arch: x64,");
  expect(build).toContain("AliasMode_${version}_${ARCH}.app.tar.gz");
  expect(build).toContain("SHA256SUMS-macos.txt");
  expect(release).toContain("SHA256SUMS-macos.txt");
  // AXD Browser has no in-app updater, so no update feed is published or read.
});
