/**
 * AXD Browser — simple device picker (Desktop / Android / iOS / Tablet)
 * and the Mobile Profiles screen. Concrete device models stay internal:
 * choosing Android/iOS/Tablet assigns a suitable preset automatically.
 */

import { useEffect, useRef } from "react";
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
      {isMobilePreset(selected) && engine === "firefox" && (
        <p className="formnote" role="note">
          {t("Firefox applies the screen size, window and user-agent only; device pixel ratio and touch need Chromium.")}
        </p>
      )}
    </div>
  );
}

function presetLabel(profile: UiProfile): string {
  const preset = devicePresetById(profile.devicePreset);
  return preset ? deviceCategoryLabel(preset) : profile.deviceOs ?? "—";
}

/** Real screen: only AXD mobile/tablet profiles, with selection + bulk actions. */
export function MobileProfilesPage({
  profiles,
  busy,
  canCreate,
  selected,
  deleteLabel,
  canDelete,
  onToggle,
  onToggleAll,
  onClearSelection,
  onOpenSelected,
  onCloseSelected,
  onDeleteSelected,
  onCreateMobile,
  onOpen,
  onClose,
  onEdit,
}: {
  profiles: UiProfile[];
  busy: Record<string, boolean>;
  canCreate: boolean;
  /** Shared profile selection (same set as All Profiles). */
  selected: Set<string>;
  deleteLabel: string;
  canDelete: boolean;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[]) => void;
  onClearSelection: (ids: string[]) => void;
  onOpenSelected: (ids: string[]) => void;
  onCloseSelected: (ids: string[]) => void;
  onDeleteSelected: (ids: string[]) => void;
  onCreateMobile: (presetId: string) => void;
  onOpen: (profile: UiProfile) => void;
  onClose: (profile: UiProfile) => void;
  onEdit: (id: string) => void;
}) {
  const { t } = useTranslation();
  const mobile = profiles.filter((profile) => profile.mobileEmulation);
  const legacy = profiles.filter((profile) => profile.mobilePersona);
  const selectedMobile = mobile.filter((profile) => selected.has(profile.id));
  const allSelected = mobile.length > 0 && selectedMobile.length === mobile.length;
  const someSelected = selectedMobile.length > 0 && !allSelected;
  const anyRunning = selectedMobile.some((profile) => profile.running);
  const anyStopped = selectedMobile.some((profile) => !profile.running);
  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);
  return (
    <section className="axd-page" aria-label={t("Mobile Profiles")}>
      {/* The shell header already titles this page; no duplicate heading here. */}
      <div className="axd-page-head">
        <span className="spacer" />
        <button className="btn primary axd-page-action" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("android", Date.now())!)}>
          {t("Create mobile profile")}
        </button>
      </div>
      {selectedMobile.length > 0 && (
        <div className="toolbar active" role="toolbar" aria-label={t("Bulk actions")}>
          <span className="selcount">{t("{count} selected", { count: selectedMobile.length })}</span>
          <button type="button" className="btn ghost" onClick={() => onClearSelection(mobile.map((p) => p.id))}>
            {t("Clear selection")}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!anyStopped}
            onClick={() => onOpenSelected(selectedMobile.map((p) => p.id))}
          >
            {t("Open")}
          </button>
          {anyRunning && (
            <button
              type="button"
              className="btn solid-danger"
              onClick={() => onCloseSelected(selectedMobile.map((p) => p.id))}
            >
              {t("Close")}
            </button>
          )}
          <span className="spacer" />
          {canDelete && (
            <button
              type="button"
              className="btn danger"
              onClick={() => onDeleteSelected(selectedMobile.map((p) => p.id))}
            >
              {deleteLabel}
            </button>
          )}
        </div>
      )}
      {mobile.length === 0 ? (
        <div className="axd-empty">
          <p>{t("No mobile profiles yet. Create one to open sites in a phone or tablet view.")}</p>
          <div className="axd-empty-actions">
            <button className="btn primary" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("android", Date.now())!)}>
              {t("Create Android profile")}
            </button>
            <button className="btn" disabled={!canCreate} onClick={() => onCreateMobile(presetIdForChoice("ios", Date.now())!)}>
              {t("Create iOS profile")}
            </button>
          </div>
        </div>
      ) : (
        <div className="axd-table-wrap"><table className="axd-table">
          <thead>
            <tr>
              <th className="axd-check-col">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allSelected}
                  aria-label={t("Select all mobile profiles")}
                  onChange={() => onToggleAll(mobile.map((p) => p.id))}
                />
              </th>
              <th>{t("Name")}</th><th>{t("Device")}</th><th>{t("Browser")}</th>
              <th>{t("Group")}</th><th>{t("Status")}</th><th aria-label={t("Actions")} />
            </tr>
          </thead>
          <tbody>
            {mobile.map((profile) => (
              <tr key={profile.id} className={selected.has(profile.id) ? "selected" : undefined}>
                <td className="axd-check-col">
                  <input
                    type="checkbox"
                    checked={selected.has(profile.id)}
                    aria-label={t("Select {name}", { name: profile.name })}
                    onChange={() => onToggle(profile.id)}
                  />
                </td>
                <td>{profile.name}</td>
                <td>{presetLabel(profile)}</td>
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
          {t("{n} imported mobile persona(s) still need conversion before they can open; edit one from All profiles to convert it.", { n: legacy.length })}
        </p>
      )}
    </section>
  );
}
