import { test, expect } from "bun:test";
import { watchMobileEmulation } from "./mobile-emulation.ts";
import { devicePresetById } from "./device-presets.ts";

/** Minimal fake CDP socket: records sends, replies from a scripted target list. */
class FakeSocket {
  static instances: FakeSocket[] = [];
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
    WebSocket: FakeSocket as any,
  });
  await sleep(30);
  const socket = FakeSocket.instances[0]!;
  const emulation = socket.sent.filter((m) => m.method.startsWith("Emulation."));
  expect(emulation.map((m) => m.method)).toEqual([
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setTouchEmulationEnabled",
    "Emulation.setUserAgentOverride",
  ]);
  expect(emulation[0]!.sessionId).toBe("session-tab-1");
  expect(emulation[0]!.params).toMatchObject({ width: 393, height: 852, deviceScaleFactor: 3, mobile: true });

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
    WebSocket: FakeSocket as any,
  });
  await sleep(20);
  const socket = FakeSocket.instances[0]!;
  // The watcher still attaches (harmless), but sends no Emulation.* commands;
  // the launcher only starts it for mobile/tablet presets.
  expect(socket.sent.some((m) => m.method.startsWith("Emulation."))).toBe(false);
  watcher.stop();
});
