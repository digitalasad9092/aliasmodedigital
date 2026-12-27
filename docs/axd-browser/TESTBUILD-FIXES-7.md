# AXD Browser — test-build fixes, round 7 (build #11 retest, 2026-12-27)

User request (Roman Urdu): remove the AXD splash, remove mobile profiles
completely (still too many issues), make sure every generated profile's
fingerprint is unique and never reused with any consistency improvement
possible, and make profile open instant/fast. Next phase (cloud) only
after this build is retested.

## 1. AXD splash removed

The round-6 sapphire startup splash (data-URL page + splash-tab
replacement + default-background override) is removed completely
(`cdp.ts`, `launcher.ts`). A fresh launch is back to the normal
start-page/session behaviour. The other round-6 fixes that do not depend
on the splash stay (compact wizard, sidebar without Mobile Profiles).
The mobile CDP auto-attach watcher went with mobile profiles (below);
nothing else needed it.

## 2. Mobile profiles removed completely

- UI: Android/iOS/Tablet device icon cards gone from the create/edit
  wizard and Bulk Create (desktop platform choice only, wizard stays
  compact); All/Desktop/Mobile filter tabs removed (single profile
  list with the same checkboxes + bulk open/close/trash); mobile count
  badges, Help mobile card, and Android/iOS roster labels removed —
  Device now shows Windows/macOS/Linux.
- Generation: new profiles never get a `devicePreset`; Bulk Create has
  no device choice.
- Launch: the mobile emulation watcher and its CDP overrides
  (device metrics, touch, UA metadata, timezone/locale overrides) are
  no longer applied. `mobile-emulation.ts` and
  `web/device-presets-ui.tsx` are unimported stubs (snapshot push
  cannot delete files); `device-presets.ts` remains only as the legacy
  preset registry used to recognize and normalize old data.
- Existing data safety: a profile created with a mobile/tablet preset
  in earlier builds is **not** deleted or broken. On read/save it is
  normalized to a desktop profile (`normalizeLegacyMobileProfile` in
  `firefox-config.ts`): preset cleared, mobile UA converted to the
  matching desktop UA, phone-sized screen reset to a desktop screen,
  Firefox config restored to desktop values. Same id, storage folder,
  cookies/logins, proxy, timezone/locale and fingerprint seed are
  preserved, so it opens as a normal desktop profile with its session
  intact. Normalization is idempotent and covered by tests with a
  legacy Android fixture in SQLite, Firefox, portable and flat-txt
  import paths.
- API compatibility: `devicePreset` in create/edit/import payloads is
  still parsed (unknown preset ids in imports still error), but mobile
  creation is ignored — the profile is created as desktop. Export
  writes `device_preset=` (empty). Imported profiles with a mobile UA
  but no AXD preset keep the existing explicit "Convert to desktop"
  flow.
- Docs: `PHASE-4.md` carries a superseded note; Help has no mobile
  card; README never claimed mobile profiles.

## 3. Fingerprint uniqueness — audit findings and enforcement

Audit of the previous generation (before this round): the seed was a
32-bit hash of the visible profile id, nothing checked it against other
profiles (active or trashed), there was no database constraint, and
import/manual edit could install a duplicate seed verbatim. Same seed +
platform/screen/timezone/locale produces the same engine fingerprint,
so seed uniqueness is the core guarantee.

Now enforced:

- **Crypto-random seed**, decoupled from the profile id
  (`randomFingerprintSeed`, OS CSPRNG, non-zero uint32 — the width the
  engines accept). Profile ids use unbiased rejection sampling.
- **Database guarantee**: unique index on `fingerprint_seed` across
  ALL profiles including Trash, plus a partial unique index on a
  stored SHA-256 hash of the full effective fingerprint tuple (engine,
  runtime, seed, platform, UA, screen, timezone, locale, hardware,
  identity, display scale, full Firefox config). A one-time migration
  dedupes pre-existing duplicates (oldest profile keeps its seed,
  later duplicates are reseeded) and backfills tuple hashes.
- **Generation retry**: `ensureUniqueFingerprint` reseeds on any
  seed/tuple collision (bounded retries) and is wired into UI create,
  duplicate, AdsPower Local API create, agent create, and import
  (clones imported under new ids are reseeded and the count is
  reported; same-id re-imports keep their seed). Bulk Create creates
  sequentially through the same path, so a batch is all-unique against
  itself and existing profiles. Duplicate and fresh-identity always
  draw a fresh seed; new-identity checks Trash too. A manual seed edit
  onto another profile's seed is rejected with a clear error.
- **Consistency**: `validateProfileConsistency` checks seed range,
  desktop platform, mobile UA, platform vs UA platform, stored
  Chromium UA major vs engine major (blank UA = engine-generated,
  always in sync), screen minimums, plausible core counts,
  timezone/locale validity, GPU anchor platform, and Firefox
  config/UA/screen agreement. Auto screen choice is now seed-derived
  (reproducible per profile) instead of `Math.random`. Fingerprint
  presets never carry a seed, so preset + unique seed still differ
  per profile.
- Tests: 200 generated profiles assert unique ids/seeds/tuples and
  consistency; trash/restore keeps seeds reserved; 50 duplicates all
  unique; import reseeding reported; manual duplicate seed rejected;
  migration dedupe including a trashed row.

Honest scope: "unique" means no two profiles share a seed or the full
effective fingerprint tuple. Visible settings a user deliberately pins
the same on many profiles (same screen, timezone, or a saved
fingerprint preset) can still match between profiles — the seed-driven
engine signals underneath still differ. No undetectability is claimed
anywhere in the UI or docs; this is legitimate per-profile identity
uniqueness and signal consistency only. Cloud-side seed enforcement
belongs to the cloud phase (the server is not in this repo).

## 4. Instant profile open / fast threads

Launch-pipeline audit (UI click → sidecar → launcher) found the serial
chain: proxy geoIP lookup (up to ~5s, twice on slow proxies) → binary
verify → process scans → prefs churn → spawn → CDP poll (250ms
quantization) → fingerprint capture → cookies → navigation awaiting
DOMContentLoaded. The HTTP response (and "Opening…") waits for all of
it, long after the window is visible.

Shipped this round (safe, behaviour-preserving):

- **Launch timing instrumentation**: monotonic phase marks
  (geoip/binary/spawn/cdp/capture/ready) and one summary log line per
  launch (`launch-timing <id> total=…ms geoip=…ms …`), profile id and
  durations only, no PII — slow opens are now diagnosable from the log.
- **GeoIP skip when unused**: when nothing in the launch can use the
  exit answer (manual timezone, no WebRTC IP, no geolocation
  switches), the open no longer blocks on the lookup; the cache is
  warmed in the background via the existing prefetch.
- **Faster CDP readiness poll**: 50ms initial, doubling to 250ms
  (was fixed 250ms — average +125ms after the browser was ready).
- **Bulk open concurrency 4 → 6** (sidecar admission allows 7 starts,
  one slot reserved for stop/cleanup). No global launcher lock exists;
  same-profile starts coalesce, different profiles open in parallel.
- **Open button feedback**: spinner + `aria-busy` immediately on click,
  button disabled while opening (no double-launch).

Deliberately not changed this round (needs the timing data first, or a
user decision): fingerprint capture before navigation (blank-page
placement is deliberate), navigation awaiting DOMContentLoaded
(automation semantics), imported-cookie ensure worker, pre-warming
engine hash/software probe/DPAPI at startup. Honest limits: first-ever
engine download, antivirus scanning of the unsigned build/engine, a
dead proxy's lookup budget, and Chromium cold start itself remain
outside code control.

## Tests

Targeted: mobile-removal/legacy normalization, fingerprint uniqueness
(200 profiles), dashboard stats, profile wizard, create, CDP,
launcher, dashboard UI. Full suite compared against the round-6
baseline of 2,340 pass / 8 skip / 20 fail (1 flaky environment test);
see the round-7 report for exact numbers.

## Retest checklist

1. Open a desktop profile: no splash page, window opens normally.
2. Sidebar/list: no Mobile Profiles, no All/Desktop/Mobile tabs.
3. New-profile wizard + Bulk Create: no Android/iOS/Tablet picker;
   wizard step 2 still compact.
4. Existing Android/iOS/Tablet profiles from earlier builds: still in
   the list, open as desktop profiles, logins/storage preserved.
5. Create several profiles (and a bulk batch): each opens with its own
   fingerprint identity.
6. Open click shows spinner/"Opening…" immediately; bulk-open several
   profiles at once and compare speed.
