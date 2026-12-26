/**
 * AXD Browser Phase 4 — launch-time mobile browser EMULATION for Chromium.
 *
 * Keeps a raw CDP connection to the launched browser for the life of the
 * launch and applies the device preset's emulation commands
 * (Emulation.setDeviceMetricsOverride / setTouchEmulationEnabled /
 * setUserAgentOverride, see device-presets.ts) to every page target:
 * the tabs that exist at launch and new tabs discovered by polling
 * Target.getTargets.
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
 * - The engine's own fingerprint persona stays a desktop persona
 *   (--fingerprint-platform only accepts windows/macos/linux).
 */

import { emulationCommands, type DevicePreset } from "./device-presets.ts";

export interface MobileEmulationOptions {
  intervalMs?: number;
  log?: (msg: string) => void;
  onClose?: () => void;
  /** Profile locale for the Accept-Language header, e.g. "en-US". */
  acceptLanguage?: string;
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
  const commands = emulationCommands(preset, { acceptLanguage: opts.acceptLanguage });
  const pending = new Map<number, (result: any) => void>();
  const applied = new Set<string>();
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

  const applyToTarget = async (targetId: string) => {
    const attached = await send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = attached?.sessionId;
    if (typeof sessionId !== "string" || !sessionId) return;
    // Keep the session attached for the life of the watcher: emulation
    // overrides are scoped to the session that set them.
    for (const command of commands) {
      await send(command.method, command.params, sessionId);
    }
    opts.log?.(`mobile emulation (${preset.id}) applied to a tab`);
  };

  const tick = async () => {
    const targets = ((await send("Target.getTargets"))?.targetInfos ?? [])
      .filter((target: any) => target.type === "page" && typeof target.targetId === "string");
    const live = new Set<string>(targets.map((target: any) => target.targetId));
    for (const targetId of applied) if (!live.has(targetId)) applied.delete(targetId);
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
