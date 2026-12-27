/**
 * AXD Browser — simple device picker (Desktop / Android / iOS / Tablet)
 * as icon cards, matching the browser-engine cards. Concrete device
 * models stay internal: choosing Android/iOS/Tablet assigns a suitable
 * preset automatically. Mobile profiles live in All Profiles behind the
 * Desktop/Mobile filter tabs; there is no separate Mobile Profiles page.
 */

import {
  DEVICE_CHOICES,
  choiceForPreset,
  devicePresetById,
  isMobilePreset,
  presetIdForChoice,
  type DeviceChoice,
} from "../device-presets.ts";
import { useTranslation } from "./i18n.tsx";

const DEVICE_ICONS: Record<DeviceChoice, JSX.Element> = {
  desktop: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M9 20h6M12 16v4" /></>,
  android: <><path d="M8 3l1.5 2M16 3l-1.5 2" /><rect x="6" y="5" width="12" height="16" rx="2.5" /><circle cx="10" cy="10" r=".6" fill="currentColor" /><circle cx="14" cy="10" r=".6" fill="currentColor" /><path d="M10.5 17.5h3" /></>,
  ios: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M10.5 5h3M11 18.5h2" /></>,
  tablet: <><rect x="4.5" y="3" width="15" height="18" rx="2" /><path d="M11 18h2" /></>,
};

/**
 * Simple device choice: Desktop / Android / iOS / Tablet icon cards with
 * radio semantics. The concrete internal preset is assigned automatically
 * (rotated for variety); users never see or pick device models.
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
  const choose = (next: DeviceChoice) => {
    if (disabled) return;
    onChange(presetIdForChoice(next, Date.now()) ?? "");
  };
  return (
    <div className="fld device-preset-picker">
      <span>{t("Device")}</span>
      <div
        className="device-options"
        role="radiogroup"
        aria-label={t("Device")}
        onKeyDown={(event) => {
          if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          const index = DEVICE_CHOICES.findIndex((c) => c.id === choice);
          const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
          const next = DEVICE_CHOICES[(index + delta + DEVICE_CHOICES.length) % DEVICE_CHOICES.length]!;
          choose(next.id);
          const group = event.currentTarget;
          requestAnimationFrame(() => {
            group.querySelector<HTMLElement>(`[data-device-choice="${next.id}"]`)?.focus();
          });
        }}
      >
        {DEVICE_CHOICES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={choice === id}
            data-device-choice={id}
            className={choice === id ? "device-option selected" : "device-option"}
            disabled={disabled}
            onClick={() => choose(id)}
          >
            <svg className="icon lg" viewBox="0 0 24 24" aria-hidden="true">{DEVICE_ICONS[id]}</svg>
            <span>{t(label)}</span>
          </button>
        ))}
      </div>
      {isMobilePreset(selected) && engine === "firefox" && (
        <p className="formnote" role="note">
          {t("Firefox applies the screen size, window and user-agent only; device pixel ratio and touch need Chromium.")}
        </p>
      )}
    </div>
  );
}
