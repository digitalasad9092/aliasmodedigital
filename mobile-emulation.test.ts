import { test, expect } from "bun:test";
import { emulationScaleForWindow, mobileWindowBounds, watchMobileEmulation } from "./mobile-emulation.ts";
import { devicePresetById } from "./device-presets.ts";

/** Minimal fake CDP socket: records sends, replies from a scripted target list. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  /** Width Browser.getWindowBounds reports after a resize (engine clamp). */
  static actualWindowWidth = 409;
  sent: Array<{ id: number; method: string; params: any; sessionId?: string }> = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  targets: Array<{ targetId: string; type: string }> = [{ targetId: "tab-1", type: "page" }];
  closed = false;

  constructor(public url: string) {
    FakeSocket.instances.push(this);
    queueMicrotask(() => this.onopen?.());
  }

  send(raw: string) {
    const msg = JSON.parse(raw);
    this.sent.push(msg);
    const reply = (result: any) => queueMicrotask(() =>
      this.onmessage?.({ data: JSON.stringify({ id: msg.id, result }) }));
    if (msg.method === "Target.getTargets") reply({ targetInfos: this.targets });
    else if (msg.method === "Target.attachToTarget") reply({ sessionId: `session-${msg.params.targetId}` });
    else if (msg.method === "Runtime.evaluate") reply({ result: { value: JSON.stringify({ innerWidth: 500, outerWidth: 516, innerHeight: 900, outerHeight: 990, availHeight: 1040 }) } });
    else if (msg.method === "Browser.getWindowForTarget") reply({ windowId: 7 });
    else if (msg.method === "Browser.getWindowBounds") reply({ bounds: { width: FakeSocket.actualWindowWidth, height: 942 } });
    else reply({});
  }

  close() {
    this.closed = true;
    this.onclose?.();
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("applies emulation commands to existing tabs and to new tabs as they appear", async () => {
  FakeSocket.instances = [];
  const preset = devicePresetById("iphone-15-pro")!;
  const watcher = watchMobileEmulation("ws://127.0.0.1:1/devtools", preset, {
    intervalMs: 5,
    fitVerifyDelayMs: 1,
    WebSocket: FakeSocket as any,
  });
  await sleep(30);
  const socket = FakeSocket.instances[0]!;
  const emulation = socket.sent.filter((m) => m.method.startsWith("Emulation."));
  expect(emulation.map((m) => m.method)).toEqual([
    "Emulation.setDefaultBackgroundColorOverride",
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setTouchEmulationEnabled",
    "Emulation.setUserAgentOverride",
  ]);
  expect(emulation[0]!.sessionId).toBe("session-tab-1");
  expect(emulation[1]!.params).toMatchObject({ width: 393, height: 852, deviceScaleFactor: 3, mobile: true });

  // A new tab gets the same treatment on a later poll; tab-1 is not re-applied.
  socket.targets = [...socket.targets, { targetId: "tab-2", type: "page" }, { targetId: "worker", type: "service_worker" }];
  await sleep(30);
  const sessions = socket.sent
    .filter((m) => m.method === "Emulation.setDeviceMetricsOverride")
    .map((m) => m.sessionId);
  expect(sessions).toEqual(["session-tab-1", "session-tab-2"]);

  watcher.stop();
  expect(socket.closed).toBe(true);
});

test("desktop presets produce no emulation commands", async () => {
  FakeSocket.instances = [];
  const watcher = watchMobileEmulation("ws://127.0.0.1:1/devtools", devicePresetById("windows-desktop")!, {
    intervalMs: 5,
    fitVerifyDelayMs: 1,
    WebSocket: FakeSocket as any,
  });
  await sleep(20);
  const socket = FakeSocket.instances[0]!;
  // The watcher still attaches (harmless), but sends no Emulation.* commands;
  // the launcher only starts it for mobile/tablet presets.
  expect(socket.sent.some((m) => m.method.startsWith("Emulation."))).toBe(false);
  watcher.stop();
});

test("window bounds fit the viewport width exactly, no side gap", () => {
  const preset = devicePresetById("android-galaxy-s24")!; // 360x780
  expect(mobileWindowBounds(preset, { innerWidth: 500, outerWidth: 516, innerHeight: 900, outerHeight: 990, availHeight: 1040 }))
    .toEqual({ width: 376, height: 870 });
  // Height caps at the available screen; width still exact.
  expect(mobileWindowBounds(preset, { innerWidth: 360, outerWidth: 360, innerHeight: 780, outerHeight: 870, availHeight: 800 }))
    .toEqual({ width: 360, height: 800 });
});

test("watcher resizes the browser window once to fit the emulated viewport", async () => {
  FakeSocket.instances = [];
  const watcher = watchMobileEmulation("ws://127.0.0.1:1/devtools", devicePresetById("iphone-15-pro")!, {
    intervalMs: 5,
    fitVerifyDelayMs: 1,
    WebSocket: FakeSocket as any,
  });
  await sleep(40);
  const socket = FakeSocket.instances[0]!;
  const bounds = socket.sent.filter((m) => m.method === "Browser.setWindowBounds");
  expect(bounds).toHaveLength(1);
  // 393 viewport + 16 frame; height 852 + 90 chrome, under availHeight.
  expect(bounds[0]!.params).toMatchObject({ windowId: 7, bounds: { width: 409, height: 942, windowState: "normal" } });
  watcher.stop();
});

test("page scale only for an engine minimum clamp, never a huge window", () => {
  const pixel = devicePresetById("android-pixel-8")!; // 412x915 viewport
  expect(emulationScaleForWindow(pixel, 428, 1005, 16, 90)).toBeUndefined(); // fits exactly
  const fit = emulationScaleForWindow(pixel, 500, 1005, 16, 90)!; // ~500px engine minimum
  expect(fit.scale).toBeCloseTo(484 / 412);
  expect(fit.heightOverride).toBe(Math.floor(915 / (484 / 412)));
  expect(emulationScaleForWindow(pixel, 1200, 1005, 16, 90)).toBeUndefined(); // dragged/maximized: leave preset
});

test("watcher scales the true viewport when the window cannot shrink to it", async () => {
  FakeSocket.instances = [];
  FakeSocket.actualWindowWidth = 500; // Chromium minimum window width on Windows
  const watcher = watchMobileEmulation("ws://127.0.0.1:1/devtools", devicePresetById("android-pixel-8")!, {
    intervalMs: 5,
    fitVerifyDelayMs: 1,
    timezone: "Asia/Karachi",
    locale: "ur-PK",
    WebSocket: FakeSocket as any,
  });
  await sleep(60);
  const socket = FakeSocket.instances[0]!;
  const metrics = socket.sent.filter((m) => m.method === "Emulation.setDeviceMetricsOverride");
  // True preset viewport/screen both times; second application adds the
  // page scale that fills the clamped window edge-to-edge.
  expect(metrics.map((m) => m.params.width)).toEqual([412, 412]);
  expect(metrics[1]!.params).toMatchObject({ screenWidth: 412, screenHeight: 915, deviceScaleFactor: 2.625 });
  expect(metrics[1]!.params.scale).toBeCloseTo(484 / 412);
  expect(socket.sent.some((m) => m.method === "Emulation.setTimezoneOverride")).toBe(true);
  expect(socket.sent.some((m) => m.method === "Emulation.setLocaleOverride")).toBe(true);
  // The frame was measured before the override was applied.
  const order = socket.sent.map((m) => m.method);
  expect(order.indexOf("Runtime.evaluate")).toBeLessThan(order.indexOf("Emulation.setDeviceMetricsOverride"));
  watcher.stop();
  FakeSocket.actualWindowWidth = 409;
});

test("auto-attach applies overrides before first navigation and releases the target", async () => {
  FakeSocket.instances = [];
  FakeSocket.actualWindowWidth = 409;
  const watcher = watchMobileEmulation("ws://127.0.0.1:1/devtools", devicePresetById("android-pixel-8")!, {
    intervalMs: 60_000, // no poll help: auto-attach alone must handle the new tab
    fitVerifyDelayMs: 1,
    chromeMajor: 159,
    WebSocket: FakeSocket as any,
  });
  await sleep(30);
  const socket = FakeSocket.instances[0]!;
  const autoAttach = socket.sent.find((m) => m.method === "Target.setAutoAttach");
  expect(autoAttach!.params).toMatchObject({ autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  // Simulate Chromium pausing a brand-new tab before its first navigation.
  socket.onmessage?.({ data: JSON.stringify({
    method: "Target.attachedToTarget",
    params: {
      sessionId: "session-tab-new",
      waitingForDebugger: true,
      targetInfo: { targetId: "tab-new", type: "page", url: "https://x.com/" },
    },
  }) });
  await sleep(30);
  const forNew = socket.sent.filter((m) => m.sessionId === "session-tab-new").map((m) => m.method);
  expect(forNew).toContain("Emulation.setUserAgentOverride");
  // Released only after the overrides, so the first request is already mobile.
  expect(forNew.indexOf("Runtime.runIfWaitingForDebugger")).toBeGreaterThan(forNew.indexOf("Emulation.setUserAgentOverride"));
  const ua = socket.sent.find((m) => m.sessionId === "session-tab-new" && m.method === "Emulation.setUserAgentOverride")!;
  expect(ua.params.userAgent).toContain("Chrome/159.0.0.0");
  watcher.stop();
});
