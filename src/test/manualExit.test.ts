import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NavigationService } from "../packages/nav2/modules/navigation/service/impl/NavigationService";
import { RobotDispatcher } from "../packages/nav2/modules/navigation/dispatcher/impl/RobotDispatcher";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

function session() {
  const dispatcher = new RobotDispatcher("robot", "ws");
  const wire: Array<{ op: string; client_req_id: string; enabled?: boolean; linear_x?: number }> = [];
  const receive = (message: object) => dispatcher.handleIncoming(message, "ws");
  dispatcher.setRouter({ sendRaw: async (_: string, frame: typeof wire[number]) => {
    wire.push(frame);
    if (frame.op === "set_manual_cmd") receive({ op: "ack", request: frame.op, ok: true, client_req_id: frame.client_req_id });
  }} as never);
  const service = new NavigationService(dispatcher);
  service.stopControlHeartbeat();
  service.applyLocalControlLock(false, "SIM");
  const modes = () => wire.filter(m => m.op === "set_manual_mode");
  const ack = (id = modes().at(-1)?.client_req_id) => receive({
    op: "ack", request: "set_manual_mode", client_req_id: id, ok: true, enabled_after: modes().at(-1)?.enabled
  });
  const state = (manual_enabled: boolean) => receive({ op: "state", manual_enabled, drive_enabled: false, source: "NONE" });
  return { service, modes, wire, ack, state, receive };
}

it("stops immediately, requires matching ack and subsequent ROS confirmation", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await start;
  a.state(true);
  a.service.setManualKeyState("w", true);
  expect(a.wire.at(-1)?.linear_x).toBeGreaterThan(0);
  const exit = a.service.setManualMode(false);
  expect(a.wire.at(-2)).toMatchObject({ op: "set_manual_cmd", linear_x: 0, angular_z: 0 });
  expect(a.wire.at(-1)).toMatchObject({ op: "set_manual_mode", enabled: false });
  a.ack("other");
  await vi.advanceTimersByTimeAsync(100);
  a.state(false);
  expect(a.service.getState().manualDisablePending).toBe(true);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  expect(a.wire.at(-1)?.op).toBe("get_state");
  const count = a.wire.length;
  a.state(true);
  a.service.setManualKeyState("a", true);
  await vi.advanceTimersByTimeAsync(150);
  expect(a.service.getState().manualDisablePending).toBe(true);
  a.state(false);
  await exit;
  expect(a.service.getManualKeysSummary()).not.toContain("A");
  expect(a.wire).toHaveLength(count);
});

it("does not acquire another session's manual loop or replay on reconnect", async () => {
  const a = session(), b = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await start;
  a.state(true);
  b.receive({ op: "nav_telemetry", manual_control: { enabled: true }, manual_enabled: true });
  expect(b.wire).toHaveLength(0);
  const exit = b.service.setManualMode(false);
  b.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.state(false);
  b.state(false);
  await exit;
  expect(a.service.getState().manualMode).toBe(false);
  const pending = a.service.setManualMode(true);
  a.service.applyLocalControlLock(true, "DISCONNECTED");
  a.service.applyLocalControlLock(false, "SIM");
  a.ack();
  await expect(pending).rejects.toThrow();
  a.state(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(a.wire.at(-1)?.op).toBe("set_manual_mode");
  expect(b.modes().map(m => m.enabled)).toEqual([false]);
});

it("keeps remote stop independent and reports missing ROS confirmation", async () => {
  const a = session();
  a.state(true);
  const exit = a.service.setManualMode(false);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.service.setRemoteStopEnabled(true);
  const stop = a.service.activateRemoteStop();
  const frame = a.wire.at(-1)!;
  expect(frame.op).toBe("activate_remote_stop");
  a.receive({ op: "ack", request: frame.op, ok: true, client_req_id: frame.client_req_id });
  await stop;
  expect(a.service.getState().remoteStopStatus).toBe("accepted");
  const failed = expect(exit).rejects.toThrow("Salida sin confirmar");
  await vi.advanceTimersByTimeAsync(5000);
  await failed;
  expect(a.service.getState()).toMatchObject({ manualMode: false, manualExitUnconfirmed: true });
  a.service.setManualKeyState("w", true);
  expect(a.modes()).toHaveLength(1);
  a.state(false);
  expect(a.service.getState().manualExitUnconfirmed).toBe(false);
});

it("disconnect overrides unlock grace and clears held commands before reconnect", async () => {
  const a = session();
  a.receive({ op: "ack", request: "set_control_lock", ok: true, control_locked: false });
  const start = a.service.setManualMode(true);
  a.ack();
  await start;
  a.service.setManualKeyState("w", true);
  a.service.setManualJoystick(1, 1);
  a.service.applyLocalControlLock(true, "DISCONNECTED");
  expect(a.service.getState().controlLocked).toBe(true);
  a.service.applyLocalControlLock(false, "SIM");
  a.state(true);
  const count = a.wire.length;
  await vi.advanceTimersByTimeAsync(200);
  expect(a.wire).toHaveLength(count);
  a.state(false);
  const fresh = a.service.setManualMode(true);
  a.ack();
  await fresh;
  expect(a.wire.at(-1)).toMatchObject({ linear_x: 0, angular_z: 0 });
});
