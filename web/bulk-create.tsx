/**
 * AXD Browser Phase 3 — Bulk Create screen.
 *
 * Creates real profiles one by one through the same create API as the
 * New profile wizard (so Local, Cloud and legacy remote modes all work),
 * with a configuration preview before the run and a per-profile
 * success/failure result as each request completes. Progress is the real
 * count of finished requests — never simulated.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createProfile, type ProxyCheckInput } from "./api.ts";
import { proxyRequest } from "./proxies.tsx";
import { useTranslation } from "./i18n.tsx";
import {
  BULK_MAX_PROFILES,
  bulkPreview,
  bulkProfileNames,
  validateBulkCreate,
  type BulkCreateInput,
  type BulkProxyMode,
} from "./profile-wizard.ts";
import type { SavedProxyView } from "../proxy-tools-types.ts";
import { DevicePresetPicker } from "./device-presets-ui.tsx";
import { choiceForPreset, devicePresetById, presetIdForChoice } from "../device-presets.ts";

interface BulkResult {
  name: string;
  ok: boolean;
  detail: string;
}

export interface BulkCreatePageProps {
  active: boolean;
  groups: string[];
  allowCreateGroup: boolean;
  defaultEngine: "chromium" | "firefox";
  defaultChromiumRuntime: string;
  legacyRemote: boolean;
  canEdit: boolean;
  onCreated: () => Promise<void> | void;
  onOpenProfiles: () => void;
}

export function BulkCreatePage(props: BulkCreatePageProps) {
  const { t } = useTranslation();
  const [pattern, setPattern] = useState("AXD Profile {n:03}");
  const [startNumber, setStartNumber] = useState("1");
  const [count, setCount] = useState("10");
  const [engine, setEngine] = useState<"chromium" | "firefox">(props.defaultEngine);
  const [platformOs, setPlatformOs] = useState("");
  const [devicePreset, setDevicePreset] = useState("");
  const [group, setGroup] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [proxyMode, setProxyMode] = useState<BulkProxyMode>("none");
  const [proxyType, setProxyType] = useState("http");
  const [proxyHost, setProxyHost] = useState("");
  const [proxyPort, setProxyPort] = useState("");
  const [proxyUser, setProxyUser] = useState("");
  const [proxyPass, setProxyPass] = useState("");
  const [savedProxies, setSavedProxies] = useState<SavedProxyView[]>([]);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<BulkResult[]>([]);
  const [runError, setRunError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const cancelRef = useRef(false);

  const loadSavedProxies = async () => {
    try {
      const response = await proxyRequest("pool-list", {});
      const body = response.ok ? await response.json() as { proxies?: SavedProxyView[] } : null;
      setSavedProxies(Array.isArray(body?.proxies) ? body.proxies : []);
    } catch {
      setSavedProxies([]);
    }
  };

  useEffect(() => {
    if (props.active && !props.legacyRemote) void loadSavedProxies();
    // Reload the saved-proxy pool each time the screen is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.active]);

  const input: BulkCreateInput = {
    pattern,
    startNumber: Number(startNumber),
    count: Number(count),
    engine,
    platformOs,
    devicePreset,
    group: newGroup.trim() || group,
    proxyMode,
    proxyType,
    proxyHost,
    proxyPort,
    proxyUser,
    proxyPass,
  };
  const errors = useMemo(
    () => validateBulkCreate(input, savedProxies.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pattern, startNumber, count, engine, platformOs, devicePreset, group, newGroup, proxyMode, proxyType, proxyHost, proxyPort, savedProxies.length],
  );
  const preview = useMemo(
    () => (errors.length ? [] : bulkPreview(input)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [errors.length, pattern, startNumber, count, engine, platformOs, devicePreset, group, newGroup, proxyMode, proxyType, proxyHost, proxyPort],
  );

  const run = async () => {
    if (running || errors.length || !props.canEdit) return;
    cancelRef.current = false;
    setRunning(true);
    setFinished(false);
    setRunError(null);
    setResults([]);
    const names = bulkProfileNames(input.pattern, input.startNumber, input.count);
    // Saved proxies are handed out in pool order, one per profile, and leave
    // the pool only after that profile was created successfully.
    const pool = [...savedProxies];
    let createdAny = false;
    try {
      for (const [index, name] of names.entries()) {
        if (cancelRef.current) {
          setResults((current) => [...current, { name, ok: false, detail: t("Not attempted — run stopped") }]);
          continue;
        }
        let proxy: ProxyCheckInput | null = null;
        let poolKey = "";
        if (input.proxyMode === "single") {
          proxy = { type: proxyType, host: proxyHost, port: proxyPort, user: proxyUser, pass: proxyPass };
        } else if (input.proxyMode === "saved-pool") {
          const next = pool.shift();
          if (!next) {
            setResults((current) => [...current, { name, ok: false, detail: t("No saved proxy left") }]);
            continue;
          }
          poolKey = next.key;
          try {
            const response = await proxyRequest("pool-take", { key: poolKey });
            const body = response.ok ? await response.json() as { proxy?: { type: string; host: string; port: string | number; user?: string; pass?: string } } : null;
            if (!body?.proxy) throw new Error("gone");
            proxy = {
              type: body.proxy.type,
              host: body.proxy.host,
              port: String(body.proxy.port),
              user: body.proxy.user ?? "",
              pass: body.proxy.pass ?? "",
            };
          } catch {
            setResults((current) => [...current, { name, ok: false, detail: t("Saved proxy is no longer available") }]);
            continue;
          }
        }
        try {
          const r = await createProfile({
            name,
            engine,
            ...(engine === "chromium" && !props.legacyRemote
              ? { chromiumRuntime: (props.defaultChromiumRuntime || "cloakbrowser") as "aliasmode" | "cloakbrowser" }
              : {}),
            group: input.group,
            ...(platformOs && !devicePreset ? { platformOs } : {}),
            ...(devicePreset ? { devicePreset: presetIdForChoice(choiceForPreset(devicePresetById(devicePreset)), index) ?? devicePreset } : {}),
            proxy,
          });
          if (r.ok) {
            createdAny = true;
            if (poolKey) await proxyRequest("pool-remove", { keys: [poolKey] }).catch(() => {});
            setResults((current) => [...current, { name, ok: true, detail: t("Created") }]);
          } else {
            setResults((current) => [...current, { name, ok: false, detail: r.error || t("Create failed") }]);
          }
        } catch (error) {
          setResults((current) => [...current, {
            name,
            ok: false,
            detail: error instanceof Error ? error.message : String(error),
          }]);
        }
      }
    } catch (error) {
      setRunError(error instanceof Error ? error.message : String(error));
    } finally {
      setRunning(false);
      setFinished(true);
      if (createdAny) await props.onCreated();
      if (!props.legacyRemote) void loadSavedProxies();
    }
  };

  if (!props.active) return null;
  const succeeded = results.filter((result) => result.ok).length;
  const failed = results.length - succeeded;

  return (
    <div className="axd-bulk">
      <section className="axd-bulk-card">
        <h2>{t("Bulk Create Profiles")}</h2>
        <p className="hint">
          {t("Create up to {max} profiles in one run. Every profile gets its own isolated storage and fingerprint.", { max: String(BULK_MAX_PROFILES) })}
        </p>
        <div className="axd-bulk-grid">
          <label className="fld">
            <span>{t("Naming pattern")}</span>
            <input value={pattern} disabled={running} onChange={(e) => setPattern(e.target.value)} placeholder="AXD Profile {n:03}" />
            <small>{t("{n} is the number, {n:03} pads it to three digits.")}</small>
          </label>
          <label className="fld">
            <span>{t("Starting number")}</span>
            <input value={startNumber} disabled={running} inputMode="numeric" onChange={(e) => setStartNumber(e.target.value.replace(/[^\d]/g, ""))} />
          </label>
          <label className="fld">
            <span>{t("Count")}</span>
            <input value={count} disabled={running} inputMode="numeric" onChange={(e) => setCount(e.target.value.replace(/[^\d]/g, ""))} />
          </label>
          <label className="fld">
            <span>{t("Browser")}</span>
            <select value={engine} disabled={running} onChange={(e) => setEngine(e.target.value as "chromium" | "firefox")}>
              <option value="chromium">Chrome</option>
              <option value="firefox">Firefox</option>
            </select>
          </label>
          <label className="fld">
            <span>{t("Device")}</span>
            <select value={platformOs} disabled={running} onChange={(e) => setPlatformOs(e.target.value)}>
              <option value="">{t("Automatic (this computer)")}</option>
              <option value="windows">Windows</option>
              <option value="macos">macOS</option>
              <option value="linux">Linux</option>
            </select>
          </label>
          <DevicePresetPicker value={devicePreset} engine={engine} disabled={running} onChange={setDevicePreset} />
          <label className="fld">
            <span>{t("Group")}</span>
            <select value={group} disabled={running} onChange={(e) => setGroup(e.target.value)}>
              <option value="">{t("Ungrouped")}</option>
              {props.groups.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          {props.allowCreateGroup && (
            <label className="fld">
              <span>{t("Or new group")}</span>
              <input value={newGroup} disabled={running} onChange={(e) => setNewGroup(e.target.value)} placeholder={t("New group name")} />
            </label>
          )}
          <label className="fld">
            <span>{t("Proxy assignment")}</span>
            <select value={proxyMode} disabled={running} onChange={(e) => setProxyMode(e.target.value as BulkProxyMode)}>
              <option value="none">{t("No proxy (direct connection)")}</option>
              <option value="single">{t("Same proxy for all profiles")}</option>
              {!props.legacyRemote && (
                <option value="saved-pool">
                  {t("One saved proxy per profile ({count} available)", { count: String(savedProxies.length) })}
                </option>
              )}
            </select>
          </label>
        </div>
        {proxyMode === "single" && (
          <div className="axd-bulk-grid">
            <label className="fld">
              <span>{t("Proxy type")}</span>
              <select value={proxyType} disabled={running} onChange={(e) => setProxyType(e.target.value)}>
                <option value="http">http</option>
                <option value="https">https</option>
                <option value="socks5">socks5</option>
              </select>
            </label>
            <label className="fld">
              <span>{t("Host")}</span>
              <input value={proxyHost} disabled={running} onChange={(e) => setProxyHost(e.target.value)} />
            </label>
            <label className="fld">
              <span>{t("Port")}</span>
              <input value={proxyPort} disabled={running} inputMode="numeric" onChange={(e) => setProxyPort(e.target.value)} placeholder="8080" />
            </label>
            <label className="fld">
              <span>{t("Proxy user")}</span>
              <input value={proxyUser} disabled={running} onChange={(e) => setProxyUser(e.target.value)} />
            </label>
            <label className="fld">
              <span>{t("Proxy pass")}</span>
              <input type="password" value={proxyPass} disabled={running} onChange={(e) => setProxyPass(e.target.value)} />
            </label>
          </div>
        )}
        {errors.length > 0 && (
          <div className="modal-err" role="alert">{errors.join(" ")}</div>
        )}
        {runError && <div className="modal-err" role="alert">{runError}</div>}
        <div className="axd-bulk-progress">
          {running ? (
            <>
              <progress max={input.count || 1} value={results.length} aria-label={t("Bulk creation progress")} />
              <span>{t("Created {done} of {total}…", { done: String(results.length), total: String(input.count) })}</span>
              <button type="button" className="btn" onClick={() => { cancelRef.current = true; }}>{t("Stop")}</button>
            </>
          ) : (
            <>
              <button type="button" className="btn primary" disabled={errors.length > 0 || !props.canEdit} onClick={() => void run()}>
                {t("Create {count} profiles", { count: String(input.count || 0) })}
              </button>
              {finished && (
                <span role="status">
                  {t("{succeeded} created, {failed} failed.", { succeeded: String(succeeded), failed: String(failed) })}
                </span>
              )}
              {finished && succeeded > 0 && (
                <button type="button" className="btn" onClick={props.onOpenProfiles}>{t("View profiles")}</button>
              )}
            </>
          )}
        </div>
      </section>

      {preview.length > 0 && (
        <section className="axd-bulk-card">
          <h2>{t("Configuration preview")}</h2>
          <div className="axd-bulk-preview">
            <table>
              <thead>
                <tr>
                  <th>{t("Name")}</th><th>{t("Browser")}</th><th>{t("Device")}</th><th>{t("Group")}</th><th>{t("Proxy")}</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.name}>
                    <td>{row.name}</td><td>{row.browser}</td><td>{row.device}</td><td>{row.group}</td><td>{row.proxy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {results.length > 0 && (
        <section className="axd-bulk-card">
          <h2>{t("Results")}</h2>
          <ul className="axd-bulk-results">
            {results.map((result, index) => (
              <li key={`${result.name}-${index}`}>
                <span className={result.ok ? "ok" : "fail"}>{result.ok ? "✓" : "✕"}</span>
                <span>{result.name}</span>
                <span className="muted">{result.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
