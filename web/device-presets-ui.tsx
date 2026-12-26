/**
 * AXD Browser Phase 4 — device preset picker, Mobile Profiles screen and
 * Device Presets screen.
 *
 * Mobile/tablet presets are browser EMULATION for device testing: the
 * desktop engine runs underneath with an emulated viewport, touch and
 * user-agent. This is not a real Android/iOS device or operating system,
 * and the UI says so wherever a mobile preset can be chosen.
 */

import { devicePresetById, devicePresetsByCategory, devicePresetSummary, isMobilePreset, type DevicePreset } from "../device-presets.ts";
import { useTranslation } from "./i18n.tsx";
import type { UiProfile } from "./api.ts";

export const EMULATION_NOTICE =
  "Mobile emulation for device testing: viewport, touch and user-agent are emulated on the desktop browser engine. This is not a real Android or iOS device or operating system.";

const CATEGORY_LABELS = { mobile: "Mobile", tablet: "Tablet", desktop: "Desktop" } as const;

/** Grouped preset select with details and the emulation notice. */
export function DevicePresetPicker({
  value,
  onChange,
  engine,
  disabled = false,
}: {
  value: string;
  onChange: (presetId: string) => void;
  engine: "chromium" | "firefox";
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const grouped = devicePresetsByCategory();
  const selected = devicePresetById(value || undefined);
  return (
    <div className="fld device-preset-picker">
      <span>{t("Device preset")}</span>
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t("No preset — manual desktop settings")}</option>
        {grouped.map(({ category, presets }) => (
          <optgroup key={category} label={t(CATEGORY_LABELS[category])}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label} · {preset.screenWidth}×{preset.screenHeight}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {selected && <small>{devicePresetSummary(selected)}</small>}
      {isMobilePreset(selected) && (
        <p className="formnote emulation-note" role="note">
          {t(EMULATION_NOTICE)}{" "}
          {engine === "firefox"
            ? t("Firefox applies the screen size, window and user-agent only; device pixel ratio and touch emulation need Chromium.")
            : t("Chromium applies the full emulation (viewport, device pixel ratio, touch, user-agent) to every tab.")}
        </p>
      )}
    </div>
  );
}

function presetLabel(profile: UiProfile): string {
  const preset = devicePresetById(profile.devicePreset);
  return preset ? preset.label : profile.deviceOs ?? "—";
}

/** Real screen: only AXD mobile/tablet emulation profiles. */
export function MobileProfilesPage({
  profiles,
  busy,
  canCreate,
  onCreateMobile,
  onOpen,
  onClose,
  onEdit,
}: {
  profiles: UiProfile[];
  busy: Record<string, boolean>;
  canCreate: boolean;
  onCreateMobile: (presetId: string) => void;
  onOpen: (profile: UiProfile) => void;
  onClose: (profile: UiProfile) => void;
  onEdit: (id: string) => void;
}) {
  const { t } = useTranslation();
  const mobile = profiles.filter((profile) => profile.mobileEmulation);
  const legacy = profiles.filter((profile) => profile.mobilePersona);
  return (
    <section className="axd-page" aria-label={t("Mobile Profiles")}>
      <div className="axd-page-head">
        <div>
          <h2>{t("Mobile Profiles")}</h2>
          <p className="hint">{t(EMULATION_NOTICE)}</p>
        </div>
        <button className="btn primary" disabled={!canCreate} onClick={() => onCreateMobile("android-pixel-8")}>
          {t("Create mobile profile")}
        </button>
      </div>
      {mobile.length === 0 ? (
        <div className="axd-empty">
          <p>{t("No mobile emulation profiles yet. Create one to test how sites render on a phone or tablet viewport.")}</p>
          <button className="btn primary" disabled={!canCreate} onClick={() => onCreateMobile("iphone-15-pro")}>
            {t("Create iPhone emulation profile")}
          </button>
        </div>
      ) : (
        <table className="axd-table">
          <thead>
            <tr>
              <th>{t("Name")}</th><th>{t("Device preset")}</th><th>{t("Browser")}</th>
              <th>{t("Group")}</th><th>{t("Status")}</th><th aria-label={t("Actions")} />
            </tr>
          </thead>
          <tbody>
            {mobile.map((profile) => (
              <tr key={profile.id}>
                <td>{profile.name}</td>
                <td>{presetLabel(profile)} <span className="muted">({t("emulation")})</span></td>
                <td>{profile.engine === "firefox" ? "Firefox" : "Chrome"}</td>
                <td>{profile.group || "—"}</td>
                <td>{profile.running ? t("Running") : t("Stopped")}</td>
                <td className="axd-row-actions">
                  {profile.running ? (
                    <button className="btn sm" disabled={busy[profile.id]} onClick={() => onClose(profile)}>{t("Close")}</button>
                  ) : (
                    <button className="btn sm primary" disabled={busy[profile.id]} onClick={() => onOpen(profile)}>{t("Open")}</button>
                  )}
                  <button className="btn sm" onClick={() => onEdit(profile.id)}>{t("Edit")}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {legacy.length > 0 && (
        <p className="hint">
          {t("{n} imported mobile persona(s) without an AXD device preset still need conversion to a desktop persona before they can open; edit one from All profiles to convert it.", { n: legacy.length })}
        </p>
      )}
    </section>
  );
}

/** Real screen: every preset from the shared module, with details. */
export function DevicePresetsPage({ onCreateFromPreset, canCreate }: {
  onCreateFromPreset: (presetId: string) => void;
  canCreate: boolean;
}) {
  const { t } = useTranslation();
  const grouped = devicePresetsByCategory();
  return (
    <section className="axd-page" aria-label={t("Device Presets")}>
      <div className="axd-page-head">
        <div>
          <h2>{t("Device Presets")}</h2>
          <p className="hint">
            {t(EMULATION_NOTICE)}{" "}
            {t("Desktop presets set the desktop persona and screen. Chromium is recommended for mobile/tablet emulation; Firefox applies screen, window and user-agent only.")}
          </p>
        </div>
      </div>
      {grouped.map(({ category, presets }) => (
        <div key={category} className="axd-preset-group">
          <h3>{t(CATEGORY_LABELS[category])}</h3>
          <div className="axd-preset-grid">
            {presets.map((preset: DevicePreset) => (
              <article key={preset.id} className="axd-preset-card">
                <h4>{preset.label}</h4>
                <dl>
                  <div><dt>{t("Screen")}</dt><dd>{preset.screenWidth}×{preset.screenHeight}</dd></div>
                  <div><dt>{t("Viewport")}</dt><dd>{preset.viewportWidth}×{preset.viewportHeight}</dd></div>
                  <div><dt>{t("Device pixel ratio")}</dt><dd>{preset.devicePixelRatio}</dd></div>
                  <div><dt>{t("Touch")}</dt><dd>{preset.touch ? `${t("Yes")} · ${preset.maxTouchPoints} ${t("points")}` : t("No")}</dd></div>
                </dl>
                <p className="axd-preset-ua" title={preset.userAgent}>{preset.userAgent}</p>
                <button className="btn sm" disabled={!canCreate} onClick={() => onCreateFromPreset(preset.id)}>
                  {t("Create profile")}
                </button>
              </article>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
