/**
 * AXD Browser Phase 4 — launch-time mobile browser EMULATION for Chromium.
 *
 * Keeps a raw CDP connection to the launched browser for the life of the
 * launch and applies the device preset's emulation commands
 * (Emulation.setDeviceMetricsOverride / setTouchEmulationEnabled /
 * setUserAgentOverride / timezone / locale, see device-presets.ts) to
 * every page target: the tabs that exist at launch and new tabs
 * discovered by polling Target.getTargets.
 *
 * Window fit: the device-metrics override fixes the layout viewport and
 * does not scale to the window, so the window must match the viewport or
 * a blank strip shows beside the page. Chromium enforces a minimum
 * window width (~500px on Windows) wider than every phone viewport
 * (360-412px), so on Windows the window simply cannot shrink to the
 * preset width — that minimum, not a failed resize, is the side gap
 * seen in test builds (window ~500px, content 412px, ~85px strip).
 * The watcher therefore: measures the true frame BEFORE applying the
 * override (afterwards innerWidth reports the emulated width and the
 * frame measurement is contaminated), tries to resize to
 * viewport + frame, verifies the resulting bounds, and if the engine
 * clamped the width, widens the emulated viewport (and screen width,
 * so the signals stay mutually consistent) to the actual inner width.
 * The page then fills the window edge-to-edge; height, DPR, touch, UA
 * and client hints stay the preset's. Tablets (800px+) fit exactly and
 * keep the preset viewport untouched.
 *
 * This is device testing emulation on a desktop engine, not a real
 * Android/iOS operating system. Known limits, by design:
 * - A brand-new tab can briefly render before the next poll applies the
 *   override (poll interval, default 500 ms). We deliberately do not use
 *   Target.setAutoAttach with waitForDebuggerOnStart: pausing every new
 *   target would also pause targets other CDP clients create (automation,
 *   fingerprint capture) and could leave tabs hung if this watcher died.
 * - Overrides are per page target; browser-internal pages (chrome://…)
 *   may reject them and are skipped quietly.
 * - Manually dragging the window wider after launch can bring the strip
 *   back; relaunching refits. The engine's own fingerprint persona stays
 *   a desktop persona (--fingerprint-platform only accepts
 *   windows/macos/linux).
 */

import { emulationCommands, type DevicePreset } from "./device-presets.ts";

export interface WindowMetrics {
  innerWidth: number;
  outerWidth: number;
  innerHeight: number;
  outerHeight: number;
  availHeight: number;
}

/** Frame (outer - inner) width, clamped to plausible window chrome. */
export function frameWidth(metrics: WindowMetrics): number {
  return Math.min(64, Math.max(0, Math.round(metrics.outerWidth - metrics.innerWidth)));
}

/**
 * Outer window bounds that make the page area exactly the emulated
 * viewport width. Height is capped at the available screen height; a
 * shorter window only scrolls.
 */
export function mobileWindowBounds(
  preset: DevicePreset,
  metrics: WindowMetrics,
): { width: number; height: number } {
  const frameH = Math.min(200, Math.max(0, Math.round(metrics.outerHeight - metrics.innerHeight)));
  const height = preset.viewportHeight + frameH;
  return {
    width: preset.viewportWidth + frameWidth(metrics),
    height: metrics.availHeight > 0 ? Math.min(height, Math.round(metrics.availHeight)) : height,
  };
}

/**
 * When the engine clamped the window wider than viewport + frame (its
 * minimum window width), the emulated width that fills the actual inner
 * width. Returns undefined when the window already fits, or when the
 * gap is implausibly large (not an engine minimum — leave the preset
 * viewport alone rather than inventing a huge "phone").
 */
export function adaptedViewportWidth(
  preset: DevicePreset,
  actualOuterWidth: number,
  frameW: number,
): number | undefined {
  const inner = Math.round(actualOuterWidth) - frameW;
  if (inner <= preset.viewportWidth + 2) return undefined;
  if (inner > preset.viewportWidth + 160) return undefined;
  return inner;
}

export interface MobileEmulationOptions {
  intervalMs?: number;
  log?: (msg: string) => void;
  onClose?: () => void;
  /** Profile locale for the Accept-Language header, e.g. "en-US". */
  acceptLanguage?: string;
  /** Profile timezone (IANA) and locale (BCP-47) for CDP overrides. */
  timezone?: string;
  locale?: string;
  /** Delay before verifying the window resize took effect. */
  fitVerifyDelayMs?: number;
  WebSocket?: typeof WebSocket;
}

/**
 * Watch the browser at `ws` until its socket closes or stop() is called,
 * applying `preset` emulation to each page target once.
 */
export function watchMobileEmulation(
  ws: string,
  preset: DevicePreset,
  opts: MobileEmulationOptions = {},
): { stop(): void } {
  const intervalMs = opts.intervalMs ?? 500;
  const Socket = opts.WebSocket ?? WebSocket;
  const socket = new Socket(ws);
  let commands = emulationCommands(preset, {
    acceptLanguage: opts.acceptLanguage,
    timezone: opts.timezone,
    locale: opts.locale,
  });
  const pending = new Map<number, (result: any) => void>();
  const applied = new Set<string>();
  const sessions = new Map<string, string>();
  let windowFitted = false;
  let nextId = 1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const send = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
    new Promise<any>((resolve) => {
      if (closed) return resolve(undefined);
      const id = nextId++;
      pending.set(id, resolve);
      try {
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      } catch {
        pending.delete(id);
        resolve(undefined);
      }
    });

  const stop = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    for (const resolve of pending.values()) resolve(undefined);
    pending.clear();
    try { socket.close(); } catch {}
    opts.onClose?.();
  };

  const measure = async (sessionId: string): Promise<WindowMetrics | null> => {
    const evaluated = await send("Runtime.evaluate", {
      expression: "JSON.stringify({innerWidth,outerWidth,innerHeight,outerHeight,availHeight:screen.availHeight})",
      returnByValue: true,
    }, sessionId);
    try {
      const metrics = JSON.parse(evaluated?.result?.value ?? "null") as WindowMetrics | null;
      return metrics && metrics.innerWidth > 0 ? metrics : null;
    } catch {
      return null;
    }
  };

  // Resize the window to the viewport; if the engine's minimum window
  // width clamps it wider, widen the emulated viewport to fill the
  // actual inner width and re-apply to every live session. New tabs get
  // the adapted commands from then on. Best-effort throughout: a missing
  // Browser domain just leaves the launch size.
  const fitWindow = async (targetId: string, metrics: WindowMetrics) => {
    const win = await send("Browser.getWindowForTarget", { targetId });
    if (typeof win?.windowId !== "number") return;
    const desired = mobileWindowBounds(preset, metrics);
    await send("Browser.setWindowBounds", {
      windowId: win.windowId,
      bounds: { ...desired, windowState: "normal" },
    });
    await new Promise((resolve) => setTimeout(resolve, opts.fitVerifyDelayMs ?? 200));
    if (closed) return;
    const actual = await send("Browser.getWindowBounds", { windowId: win.windowId });
    const actualWidth = actual?.bounds?.width;
    if (typeof actualWidth !== "number") return;
    const adapted = adaptedViewportWidth(preset, actualWidth, frameWidth(metrics));
    if (!adapted) return;
    commands = emulationCommands(preset, {
      acceptLanguage: opts.acceptLanguage,
      timezone: opts.timezone,
      locale: opts.locale,
      widthOverride: adapted,
    });
    for (const sessionId of sessions.values()) {
      for (const command of commands) await send(command.method, command.params, sessionId);
    }
    opts.log?.(
      `mobile emulation (${preset.id}): window minimum ${Math.round(actualWidth)}px is wider than the ${preset.viewportWidth}px viewport; emulated width adapted to ${adapted}px so the page fills the window`,
    );
  };

  const applyToTarget = async (targetId: string) => {
    const attached = await send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = attached?.sessionId;
    if (typeof sessionId !== "string" || !sessionId) return;
    // Keep the session attached for the life of the watcher: emulation
    // overrides are scoped to the session that set them.
    sessions.set(targetId, sessionId);
    // Measure BEFORE the override: afterwards innerWidth reports the
    // emulated viewport, which would corrupt the frame measurement.
    const metrics = !windowFitted && commands.length > 0 ? await measure(sessionId) : null;
    for (const command of commands) {
      await send(command.method, command.params, sessionId);
    }
    opts.log?.(`mobile emulation (${preset.id}) applied to a tab`);
    if (metrics && !windowFitted) {
      windowFitted = true;
      await fitWindow(targetId, metrics).catch(() => {});
    }
  };

  const tick = async () => {
    const targets = ((await send("Target.getTargets"))?.targetInfos ?? [])
      .filter((target: any) => target.type === "page" && typeof target.targetId === "string");
    const live = new Set<string>(targets.map((target: any) => target.targetId));
    for (const targetId of applied) {
      if (!live.has(targetId)) {
        applied.delete(targetId);
        sessions.delete(targetId);
      }
    }
    for (const target of targets) {
      if (closed) return;
      if (applied.has(target.targetId)) continue;
      // Mark before applying so a slow attach is not retried every poll;
      // a failed attach is retried on the next launch instead of looping.
      applied.add(target.targetId);
      await applyToTarget(target.targetId).catch(() => {});
    }
  };

  const loop = () => {
    if (closed) return;
    tick().catch(() => {}).finally(() => {
      if (!closed) timer = setTimeout(loop, intervalMs);
    });
  };

  socket.onopen = loop;
  socket.onmessage = (event) => {
    let msg: any;
    try { msg = JSON.parse(String(event.data)); } catch { return; }
    const resolve = msg?.id === undefined ? undefined : pending.get(msg.id);
    if (!resolve) return;
    pending.delete(msg.id);
    resolve(msg.error ? undefined : msg.result);
  };
  socket.onclose = stop;
  socket.onerror = stop;
  return { stop };
}
