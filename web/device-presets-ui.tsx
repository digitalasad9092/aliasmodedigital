/**
 * AXD Browser — simple device picker (Desktop / Android / iOS / Tablet)
 * and the Mobile Profiles screen. Concrete device models stay internal:
 * choosing Android/iOS/Tablet assigns a suitable preset automatically.
 *
 * Mobile/tablet presets are browser EMULATION for device testing: the
 * desktop engine runs underneath with an emulated viewport, touch and
 * user-agent. This is not a real Android/iOS device or operating system,
 * and the UI says so wherever a mobile preset can be chosen.
 */

import {
  DEVICE_CHOICES,
  choiceForPreset,
  deviceCategoryLabel,
  devicePresetById,
  isMobilePreset,
  presetIdForChoice,
  type DeviceChoice,
} from "../device-presets.ts";
import { useTranslation } from "./i18n.tsx";
import type { UiProfile } from "./api.ts";

export const EMULATION_NOTICE =
  "Mobile emulation for device testing: viewport, touch and user-agent are emulated on the desktop browser engine. This is not a real Android or iOS device or operating system.";

/**
 * Simple device choice: Desktop / Android / iOS / Tablet. The concrete
 * internal preset is assigned automatically (rotated for variety); users
 * never see or pick device models.
 */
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
  const selected = devicePresetById(value || undefined);
  const choice = choiceForPreset(selected);
  return (
    <div className="fld device-preset-picker">
      <span>{t("Device")}</span>
      <select
        value={choice}
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value as DeviceChoice;
          onChange(presetIdForChoice(next, Date.now()) ?? "");
        }}
      >
        {DEVICE_CHOICES.map(({ id, label }) => (
          <option key={id} value={id}>{t(label)}</option>
        ))}
      </select>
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
  return preset ? deviceCategoryLabel(preset) : profile.deviceOs ?? "—";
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
      {/* The shell header already titles this page; no duplicate heading here. */}
      <div className="axd-page-head">
        <p className="formnote emulation-note axd-page-notice" role="note">{t(EMULATION_NOTICE)}</p>
        <button className="btn primary axd-page-action" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("android", Date.now())!)}>
          {t("Create mobile profile")}
        </button>
      </div>
      {mobile.length === 0 ? (
        <div className="axd-empty">
          <p>{t("No mobile emulation profiles yet. Create one to test how sites render on a phone or tablet viewport.")}</p>
          <div className="axd-empty-actions">
            <button className="btn primary" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("android", Date.now())!)}>
              {t("Create Android emulation profile")}
            </button>
            <button className="btn" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("ios", Date.now())!)}>
              {t("Create iOS emulation profile")}
            </button>
          </div>
        </div>
      ) : (
        <div className="axd-table-wrap"><table className="axd-table">
          <thead>
            <tr>
              <th>{t("Name")}</th><th>{t("Device")}</th><th>{t("Browser")}</th>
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
        </table></div>
      )}
      {legacy.length > 0 && (
        <p className="hint">
          {t("{n} imported mobile persona(s) without AXD mobile emulation still need conversion to a desktop persona before they can open; edit one from All profiles to convert it.", { n: legacy.length })}
        </p>
      )}
    </section>
  );
}
