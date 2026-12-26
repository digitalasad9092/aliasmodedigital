# AXD Browser — Repository Audit and Implementation Roadmap

Date: 2026-12-26
Product: AXD Browser by Asad X Digital
Developer: Digital Asad
Tagline: Your Digital World. Your Control.
Repository audited: `digitalasad9092/aliasmodedigital` (fork of `aliasmode/aliasmode`)
Fork head at audit: `e050808` — "Modify Windows build workflow to prepare bun baseline"
Fork version: `0.1.0-beta.80` (upstream was at `0.1.0-beta.82` when checked)

## 1. What was verified

- GitHub account connected: `digitalasad9092`.
- The fork is public, default branch `main`, Apache-2.0, and readable through the GitHub connector.
- The fork contains 7 commits not in upstream `main`, including the owner's work to disable desktop updates:
  - `4fc9edd` Disable updater artifacts creation in tauri config
  - `89b4d35` Refactor check_for_updates and update_now functions
  - `319916f` Disable desktop update functionality (UI check/install stubbed out)
  - `6334c01` Update app.tsx (large UI file change)
  - `be8944c` / `e050808` Windows build workflow (GitHub Actions, Bun baseline)
- Upstream is about 140 commits ahead of the fork's base. Merging upstream must be a deliberate, tested step — not a blind sync — because the fork intentionally disables updates and upstream changes may re-enable update paths.
- Repository size at audit: 437 tracked files, 119 test files, roughly 126,600 lines of TypeScript/TSX/Rust/CSS.

## 2. Current architecture

| Layer | Technology | Notes |
|---|---|---|
| Desktop shell | Tauri 2 (Rust, `src-tauri/`) | Windows NSIS, macOS app/dmg, Linux deb bundle configs exist |
| Dashboard UI | React 19 + TypeScript (`web/app.tsx`, ~5,966 lines; `web/styles.css`, ~2,035 lines) | Single large app file; needs gradual component/page split during redesign |
| Local runtime | Bun + TypeScript sidecar (`cli.ts`, `server.ts`, `launcher.ts`, `store.ts`) | Local API (AdsPower-compatible), MCP server, scripts/automation |
| Local storage | SQLite profile store | Profiles, groups, proxies, extensions, tags, trash |
| Browser engines | AliasMode Chromium / CloakBrowser (Chromium), AliasMode Firefox (Camoufox-based) | Engines are downloaded and hash-verified; engine source lives in separate upstream repos |
| Cloud client | Existing AliasMode Cloud client (Supabase-based auth/sync) | This is the upstream vendor's cloud; AXD needs its own backend and must not ship pointing at AliasMode Cloud |
| Updater | Vendored `tauri-plugin-updater`, `src-tauri/src/releases.rs`, `update_attempt.rs`, `update_download.rs`, `tauri.updater.conf.json` | UI entry points are disabled in the fork, but the native updater code, config and pubkey are still present |

## 3. Existing features to preserve

- Profile create/edit/duplicate/delete, groups/folders, search/filter, trash/restore
- Per-profile proxy (HTTP/HTTPS/SOCKS5), bulk proxy tools, proxy checking
- Chromium and Firefox engine profiles with isolated profile storage
- Extensions per profile, scripts (JS/Python Playwright), automation, MCP server
- Import/export (including AdsPower-style formats), portable encrypted profile sync
- Local API, session capture/restore, timezone/locale handling
- Existing test suite (119 test files) — every phase must keep it green

## 4. Gaps against the AXD requirements

1. **Branding:** Still AliasMode everywhere that matters — `productName: "AliasMode"`, identifier `com.aliasmode.desktop`, icons, installer, sidecar name (`aliasmode-sidecar`), UI text, README, cloud endpoints. Apache-2.0 `LICENSE`/`NOTICE` attribution must be retained; trademarks/branding must go.
2. **GUI:** Current dashboard does not match the approved AXD references (white/sapphire, blue sidebar, stat cards, profile table with Device column, analytics, subscription card). The reference images contain sample statistics (1,248 profiles, $12,840 revenue, Pro plan) — these must be replaced with real local/cloud data, never hardcoded.
3. **Mobile profiles:** Desktop-only today. `platformOs` accepts only `windows | macos | linux`; imported mobile user-agents are deliberately converted to desktop personas. The Chromium engine's `--fingerprint-platform` also only accepts `windows | macos | linux`, so a true Android/iOS persona is engine-level work. App-level mobile emulation (device presets, viewport, DPR, touch, mobile UA via CDP) is achievable in the app and must be labelled as emulation, not a real mobile OS.
4. **No AXD cloud:** No AXD website, customer accounts, admin panel, subscriptions, payments, licensing, or release management exists yet. The existing cloud client targets AliasMode Cloud and must be removed or replaced.
5. **Updater contradiction to resolve:** The fork disables updates and the owner asked for permanent removal, while the master prompt asks for an AXD update system. Recommended resolution: permanently remove the AliasMode updater (endpoints, pubkey, plugin, release code) in Phase 1, then build a signed AXD update system in Phase 9 once the AXD backend exists.
6. **Bulk creation:** Bulk proxy tools exist; a full bulk profile creation wizard (naming patterns, start number, device/browser/group, preview) needs building.
7. **Dashboard analytics:** Needs real local data (profile counts by device/engine, recent activity) — no fake charts.

## 5. Recommended architecture

### Desktop (this repository)
- Keep Tauri 2 + React + Bun sidecar + SQLite. No rewrite.
- Split `web/app.tsx` gradually into pages/components as each screen is redesigned; introduce a design system (CSS variables, light default + dark mode, sapphire palette from the references).
- New `device-presets` model: Android phone/tablet, iPhone, iPad, Windows, macOS, Linux presets with screen, viewport, DPR, touch, UA template, locale/timezone defaults. Stored on the profile; applied at launch (CDP device emulation for Chromium; documented limits for Firefox).
- Remove AliasMode Cloud client and updater; add an AXD cloud client (auth, license, plan entitlements) talking only to the AXD API. No private secrets in the desktop binary; license tokens are signed server-side (e.g. Ed25519) and verified with a public key.

### Cloud (new codebase, separate from desktop repo)
- Recommended: a VPS (not shared hosting) running a single full-stack app + PostgreSQL, because the product needs webhooks, background jobs, file downloads, queues and long-lived API processes.
- If the current Hostinger plan is shared hosting, it can host a marketing site only; the SaaS backend/admin/API should go on a Hostinger VPS (or equivalent). Final choice depends on the owner's actual plan and domain.
- Modules: marketing site, auth (email verification, password reset), customer dashboard, plans/subscriptions, payments, licensing/device activation, downloads/releases, support tickets, super-admin panel, audit logs, announcements, coupons.
- Payments: Stripe, JazzCash, Easypaisa and PayFast adapters behind one payment interface, each enabled only when the merchant account/API access actually exists. Signed webhook verification, idempotency, invoices, refunds. No simulated payments.

### Updates
- Phase 9: admin publishes signed releases; desktop checks the AXD API, verifies signatures, downloads and installs without touching profile data.

## 6. Phased roadmap

- **Phase 1 — Audit and branding:** This audit; AXD branch; product name/identifier/icons/installer/sidecar rename; remove AliasMode updater and cloud endpoints; version set to AXD `2.0.0` line; license/NOTICE retained. Acceptance: app builds, tests pass, no AliasMode branding in UI/installer, no update check traffic.
- **Phase 2 — GUI redesign:** Design system, sidebar layout per references, light/dark, dashboard with real local stats, profile table with Device column and Desktop/Mobile filters.
- **Phase 3 — Profile management:** Create/edit wizard, duplication, groups, search/filter, proxy assignment polish.
- **Phase 4 — Mobile profiles and bulk creation:** Device presets, mobile emulation profiles (Android/iOS/tablet), bulk creation wizard with preview. Acceptance: mobile profile launches with correct viewport/DPR/touch/UA; UI clearly labels emulation.
- **Phase 5 — Proxies, scripts, extensions, settings, help:** Screen-by-screen redesign and completion.
- **Phase 6 — Cloud website and customer dashboard.**
- **Phase 7 — Super-admin panel.**
- **Phase 8 — Subscriptions, payments, licensing, desktop cloud connection.**
- **Phase 9 — AXD signed update system and Hostinger deployment.**
- **Phase 10 — Full testing, documentation, release.**

Each phase lands as logical Git commits on the AXD branch with tests run; `main` stays untouched until the owner approves a merge/release.

## 7. Decisions and inputs needed from the owner

1. Confirm the updater resolution above (remove AliasMode updater now; AXD updater in Phase 9), or no updater ever.
2. AXD logo source file (the reference images show an AXD mark; a clean logo/icon file is needed for app/installer icons), or approval to recreate it.
3. Hostinger plan type (shared/VPS, plan name) and domain name for the website/API.
4. Which payment merchant accounts already exist (Stripe/JazzCash/Easypaisa/PayFast) — do not send secret keys in chat; they will be entered through secure configuration.
5. Plan pricing and limits for FREE/STARTER/PRO/BUSINESS/ENTERPRISE (can start with admin-configurable defaults).
6. Build targets for the first AXD release (Windows only, or also macOS/Linux).
7. Whether to merge upstream AliasMode updates (beta.82+) before Phase 1, keeping the updater disabled.
