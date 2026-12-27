/**
 * Round 7 — fingerprint uniqueness: no two generated profiles share a
 * fingerprint seed or full fingerprint tuple, including profiles in
 * Trash. Covers generation (200 profiles), duplicate, import reseeding,
 * manual seed edits, preset-at-creation, and the dedupe migration.
 */
import { test, expect } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { buildNewProfile, duplicateProfile } from "./create.ts";
import { fingerprintTupleHash, validateProfileConsistency } from "./fingerprint.ts";
import { ProfileStore } from "./store.ts";
import { importBuffers } from "./inbox.ts";
import { serializeAdsTxt } from "./parse.ts";

const tmpPath = () => join(mkdtempSync(join(tmpdir(), "axd-unique-")), "profiles.db");
const tmpStore = () => new ProfileStore(tmpPath());

test("200 generated profiles: unique ids, seeds and tuples, all consistent", () => {
  const store = tmpStore();
  const profiles = Array.from({ length: 200 }, (_, i) =>
    store.insertNewProfile(() => buildNewProfile(
      { engine: "chromium", name: `Bulk ${i + 1}`, platformOs: "windows", group: "Bulk" },
      (id) => store.hasProfileId(id),
    )));
  expect(new Set(profiles.map((p) => p.id)).size).toBe(200);
  expect(new Set(profiles.map((p) => p.fingerprintSeed)).size).toBe(200);
  expect(new Set(profiles.map((p) => fingerprintTupleHash(p))).size).toBe(200);
  for (const profile of profiles) expect(validateProfileConsistency(profile)).toEqual([]);
  store.close();
});

test("trashed profiles keep their seed reserved; restore stays unique", () => {
  const store = tmpStore();
  const first = Array.from({ length: 10 }, () =>
    store.insertNewProfile(() => buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id))));
  for (const profile of first) store.trashProfile(profile.id);
  const second = Array.from({ length: 10 }, () =>
    store.insertNewProfile(() => buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id))));
  const allSeeds = [...first, ...second].map((p) => p.fingerprintSeed);
  expect(new Set(allSeeds).size).toBe(20);
  for (const profile of first) store.restoreProfile(profile.id);
  expect(new Set(store.listProfiles().map((p) => p.fingerprintSeed)).size).toBe(20);
  store.close();
});

test("a colliding seed is reseeded by ensureUniqueFingerprint, not cloned", () => {
  const store = tmpStore();
  const a = store.insertNewProfile(() => buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id)));
  const b = buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id));
  b.fingerprintSeed = a.fingerprintSeed;
  expect(store.ensureUniqueFingerprint(b)).toBe(true);
  expect(b.fingerprintSeed).not.toBe(a.fingerprintSeed);
  store.upsertProfile(b);
  expect(store.listProfiles()).toHaveLength(2);
  store.close();
});

test("duplicating 50 times: every copy has its own seed, none equals the source", () => {
  const store = tmpStore();
  const source = store.insertNewProfile(() => buildNewProfile(
    { engine: "chromium", name: "Source", platformOs: "windows" },
    (id) => store.hasProfileId(id),
  ));
  const copies = Array.from({ length: 50 }, () => {
    const copy = duplicateProfile(source, (id) => store.hasProfileId(id), store.listProfiles().map((p) => p.name));
    store.ensureUniqueFingerprint(copy);
    store.upsertProfile(copy);
    return copy;
  });
  const seeds = copies.map((p) => p.fingerprintSeed);
  expect(new Set(seeds).size).toBe(50);
  expect(seeds).not.toContain(source.fingerprintSeed);
  expect(new Set(copies.map((p) => fingerprintTupleHash(p))).size).toBe(50);
  store.close();
});

test("importing the same seed under new ids reseeds the clones and reports it", async () => {
  const store = tmpStore();
  const original = store.insertNewProfile(() => buildNewProfile(
    { engine: "chromium", name: "Original" },
    (id) => store.hasProfileId(id),
  ));
  // Two exports of other profiles carrying the original's seed.
  const clones = [0, 1].map((i) => {
    const clone = buildNewProfile({ engine: "chromium", name: `Clone ${i}` }, () => false);
    clone.fingerprintSeed = original.fingerprintSeed;
    return clone;
  });
  const txt = serializeAdsTxt(clones);
  const result = await importBuffers(store, [{ name: "clones.txt", bytes: new TextEncoder().encode(txt) }], () => {});
  expect(result.reseeded).toBe(2);
  const seeds = store.listProfiles().map((p) => p.fingerprintSeed);
  expect(new Set(seeds).size).toBe(3);
  expect(store.getProfile(original.id)!.fingerprintSeed).toBe(original.fingerprintSeed);
  store.close();
});

test("manual seed edit onto another profile's seed is rejected", () => {
  const store = tmpStore();
  const a = store.insertNewProfile(() => buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id)));
  const b = store.insertNewProfile(() => buildNewProfile({ engine: "chromium" }, (id) => store.hasProfileId(id)));
  expect(() => store.upsertProfile({ ...b, fingerprintSeed: a.fingerprintSeed }))
    .toThrow("already used by another profile");
  // The failed edit left b untouched.
  expect(store.getProfile(b.id)!.fingerprintSeed).toBe(b.fingerprintSeed);
  store.close();
});

test("migration dedupes pre-existing duplicate seeds including Trash, then indexes exist", () => {
  const path = tmpPath();
  const store = new ProfileStore(path);
  const a = store.insertNewProfile(() => buildNewProfile({ engine: "chromium", name: "A" }, (id) => store.hasProfileId(id)));
  const b = store.insertNewProfile(() => buildNewProfile({ engine: "chromium", name: "B" }, (id) => store.hasProfileId(id)));
  store.trashProfile(b.id);
  store.close();
  // Simulate a pre-round-7 database: no unique indexes, duplicate seed.
  const db = new Database(path);
  db.exec(`DROP INDEX profiles_fingerprint_seed_unique`);
  db.exec(`DROP INDEX profiles_fingerprint_tuple_unique`);
  db.query(`UPDATE profiles SET fingerprint_seed = ?, fingerprint_tuple_hash = '' WHERE id = ?`).run(a.fingerprintSeed, b.id);
  db.query(`UPDATE profiles SET fingerprint_tuple_hash = '' WHERE id = ?`).run(a.id);
  db.close();

  const reopened = new ProfileStore(path);
  const seeds = reopened.listSeeds();
  expect(seeds.size).toBe(2);
  expect(reopened.getProfile(a.id)!.fingerprintSeed).toBe(a.fingerprintSeed); // oldest keeps its seed
  const db2 = new Database(path);
  const indexes = db2.query<{ name: string }, []>(
    `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'profiles_fingerprint%'`,
  ).all().map((row) => row.name);
  expect(indexes).toContain("profiles_fingerprint_seed_unique");
  expect(indexes).toContain("profiles_fingerprint_tuple_unique");
  db2.close();
  reopened.close();
});

test("validateProfileConsistency flags mismatched signals", () => {
  const good = buildNewProfile({ engine: "chromium", platformOs: "windows" }, () => false);
  expect(validateProfileConsistency(good)).toEqual([]);
  expect(validateProfileConsistency({ ...good, fingerprintSeed: 0 }).join(" ")).toContain("seed");
  expect(validateProfileConsistency({
    ...good,
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36",
  }).join(" ")).toContain("disagrees with user-agent platform");
  expect(validateProfileConsistency({
    ...good,
    chromiumRuntime: undefined,
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36",
  }).join(" ")).toContain("engine major");
  expect(validateProfileConsistency({
    ...good,
    ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36",
  }).join(" ")).toContain("mobile");
});
