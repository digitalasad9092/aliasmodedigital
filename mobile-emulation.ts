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
 * clamped the width, applies the override's page `scale` so the TRUE
 * preset viewport renders edge-to-edge in the wider window. Pages keep
 * reading the preset's real innerWidth/screen.width (an earlier build
 * widened the viewport itself, making a Pixel 8 report a 484px screen
 * no such phone has). The layout height shrinks by the same factor so
 * the scaled page still fits the window height — innerHeight below
 * screen.height is what real phone browsers report anyway. Tablets
 * (800px+) fit exactly and keep the preset viewport untouched.
 *
 * Overrides are applied BEFORE a new tab's first navigation/request:
 * Target.setAutoAttach with waitForDebuggerOnStart pauses each new
 * target, the watcher applies the emulation commands, then releases it
 * (Runtime.runIfWaitingForDebugger) in a finally block. The previous
 * 500 ms polling let a tab's first requests leave with the desktop UA
 * and switch to mobile mid-load — a mismatch sites can flag. Polling
 * remains only as a slow reconciliation fallback. Trade-off: targets
 * other CDP clients create (automation, fingerprint capture) are also
 * paused for the milliseconds it takes to apply/release, and if this
 * watcher died mid-apply a target could stay paused; the apply path is
 * a handful of CDP round trips and always releases.
 *
 * This is device testing emulation on a desktop engine, not a real
 * Android/iOS operating system. Known limits, by design:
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
 * minimum window width), the page scale that renders the true preset
 * viewport edge-to-edge across the actual inner width, plus the layout
 * height that keeps the scaled page inside the actual inner height.
 * Returns undefined when the window already fits, or when the gap is
 * implausibly large (not an engine minimum — leave the preset alone).
 */
export function emulationScaleForWindow(
  preset: DevicePreset,
  actualOuterWidth: number,
  actualOuterHeight: number,
  frameW: number,
  frameH: number,
): { scale: number; heightOverride: number } | undefined {
  const innerWidth = Math.round(actualOuterWidth) - frameW;
  if (innerWidth <= preset.viewportWidth + 2) return undefined;
  if (innerWidth > preset.viewportWidth + 160) return undefined;
  const scale = innerWidth / preset.viewportWidth;
  const innerHeight = Math.round(actualOuterHeight) - frameH;
  const heightOverride = Math.max(320, Math.min(preset.viewportHeight, Math.floor(innerHeight / scale)));
  return { scale, heightOverride };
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
  /** Chrome major of the launching engine, for UA/client-hints alignment. */
  chromeMajor?: number;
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
  // Polling is only a reconciliation fallback now; auto-attach (below)
  // applies overrides to new tabs immediately, before first navigation.
  const intervalMs = opts.intervalMs ?? 2_000;
  const Socket = opts.WebSocket ?? WebSocket;
  const socket = new Socket(ws);
  const baseOpts = {
    acceptLanguage: opts.acceptLanguage,
    timezone: opts.timezone,
    locale: opts.locale,
    chromeMajor: opts.chromeMajor,
  };
  let commands = emulationCommands(preset, baseOpts);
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
  // width clamps it wider, scale the true preset viewport to fill the
  // actual inner width and re-apply to every live session. New tabs get
  // the scaled commands from then on. Best-effort throughout: a missing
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
    const actualHeight = actual?.bounds?.height;
    if (typeof actualWidth !== "number" || typeof actualHeight !== "number") return;
    const frameH = Math.min(200, Math.max(0, Math.round(metrics.outerHeight - metrics.innerHeight)));
    const fit = emulationScaleForWindow(preset, actualWidth, actualHeight, frameWidth(metrics), frameH);
    if (!fit) return;
    commands = emulationCommands(preset, { ...baseOpts, scale: fit.scale, heightOverride: fit.heightOverride });
    for (const sessionId of sessions.values()) {
      for (const command of commands) await send(command.method, command.params, sessionId);
    }
    opts.log?.(
      `mobile emulation (${preset.id}): window minimum ${Math.round(actualWidth)}px is wider than the ${preset.viewportWidth}px viewport; page scaled x${fit.scale.toFixed(3)} so the true ${preset.viewportWidth}px viewport fills the window`,
    );
  };

  const applyToSession = async (targetId: string, sessionId: string, waitingForDebugger: boolean) => {
    // Keep the session attached for the life of the watcher: emulation
    // overrides are scoped to the session that set them.
    sessions.set(targetId, sessionId);
    try {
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
    } finally {
      // Release the paused target even if applying failed, so a tab can
      // never hang waiting for this watcher.
      if (waitingForDebugger) await send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(() => {});
    }
  };

  const applyToTarget = async (targetId: string) => {
    const attached = await send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = attached?.sessionId;
    if (typeof sessionId !== "string" || !sessionId) return;
    await applyToSession(targetId, sessionId, false);
  };

  // Auto-attach pauses every new target before its first navigation so
  // the mobile UA/headers are already in place on the first request.
  // Non-page targets are released immediately, untouched.
  const onAttachedToTarget = (params: any) => {
    const sessionId = params?.sessionId;
    const targetInfo = params?.targetInfo;
    const waiting = params?.waitingForDebugger === true;
    if (typeof sessionId !== "string" || !targetInfo) return;
    if (targetInfo.type !== "page" || typeof targetInfo.targetId !== "string") {
      if (waiting) void send("Runtime.runIfWaitingForDebugger", {}, sessionId);
      return;
    }
    if (applied.has(targetInfo.targetId)) {
      if (waiting) void send("Runtime.runIfWaitingForDebugger", {}, sessionId);
      return;
    }
    applied.add(targetInfo.targetId);
    void applyToSession(targetInfo.targetId, sessionId, waiting).catch(() => {});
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

  socket.onopen = () => {
    void send("Target.setAutoAttach", {
      autoAttach: true,
      waitForDebuggerOnStart: true,
      flatten: true,
    }).catch(() => {});
    loop();
  };
  socket.onmessage = (event) => {
    let msg: any;
    try { msg = JSON.parse(String(event.data)); } catch { return; }
    if (msg?.method === "Target.attachedToTarget") {
      onAttachedToTarget(msg.params);
      return;
    }
    if (msg?.method === "Target.detachedFromTarget") {
      const targetId = msg.params?.targetId;
      if (typeof targetId === "string") {
        applied.delete(targetId);
        sessions.delete(targetId);
      }
      return;
    }
    const resolve = msg?.id === undefined ? undefined : pending.get(msg.id);
    if (!resolve) return;
    pending.delete(msg.id);
    resolve(msg.error ? undefined : msg.result);
  };
  socket.onclose = stop;
  socket.onerror = stop;
  return { stop };
}
