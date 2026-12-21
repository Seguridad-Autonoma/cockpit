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
  const confirmActivation = async (active = true) => {
    await vi.advanceTimersByTimeAsync(0);
    receive({ op: "nav_telemetry", manual_enabled: true });
    await vi.advanceTimersByTimeAsync(0);
    const query = wire.at(-1)!;
    expect(query.op).toBe("get_state");
    receive({ op: "state", ok: true, client_req_id: query.client_req_id, control_locked: false,
      manual_enabled: active, nav: { available: true, ok: true, manual_enabled: active } });
  };
  return { service, modes, wire, ack, state, receive, confirmActivation };
}

it("stops immediately, requires matching ack and subsequent ROS confirmation", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation();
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
  await a.confirmActivation();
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
  await a.confirmActivation();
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
  await a.confirmActivation();
  await fresh;
  expect(a.wire.at(-1)).toMatchObject({ linear_x: 0, angular_z: 0 });
});

it("one session locks without toggling manual off after a brief maneuver", async () => {
  const a = session();
  const lockAck = (locked: boolean) => a.receive({
    op: "ack", request: "set_control_lock", ok: true, control_locked: locked,
    client_req_id: a.wire.filter(m => m.op === "set_control_lock").at(-1)?.client_req_id
  });
  a.service.applyLocalControlLock(true, "SIM");
  const unlock = a.service.unlockControls();
  lockAck(false);
  await unlock;
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation();
  await start;
  a.state(true);
  a.service.setManualKeyState("s", true);
  a.service.setManualKeyState("a", true);
  await vi.advanceTimersByTimeAsync(50);
  expect(a.wire.at(-1)?.linear_x).toBeLessThan(0);
  a.service.setManualKeyState("s", false);
  a.service.setManualKeyState("w", true);
  expect(a.wire.at(-1)?.linear_x).toBeGreaterThan(0);
  const offset = a.wire.length;
  const locking = a.service.lockControls();
  await vi.advanceTimersByTimeAsync(100);
  lockAck(true);
  await vi.advanceTimersByTimeAsync(100);
  a.state(true);
  expect(a.wire.slice(offset)).toMatchObject([
    { op: "set_manual_cmd", linear_x: 0, angular_z: 0 },
    { op: "set_manual_mode", enabled: false },
    { op: "set_control_lock", locked: true }
  ]);
  expect(a.service.getState()).toMatchObject({ controlLocked: true, manualDisablePending: true });
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.receive({ op: "state", control_locked: true, manual_enabled: false });
  await locking;
  expect(a.service.getState()).toMatchObject({ controlLocked: true, manualMode: false,
    robotManualEnabled: false, manualDisablePending: false });
  const again = a.service.unlockControls();
  lockAck(false);
  await again;
  await vi.advanceTimersByTimeAsync(500);
  expect(a.modes().map(m => m.enabled)).toEqual([true, false]);
  expect(a.wire.slice(offset + 1).some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("locks even if release is rejected after the operator has let go of the keys", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation();
  await start;
  a.state(true);
  a.service.setManualKeyState("w", true);
  a.service.setManualKeyState("w", false);
  const locking = a.service.lockControls();
  const lock = a.wire.at(-1)!;
  expect(lock.op).toBe("set_control_lock");
  a.receive({ op: "ack", request: "set_manual_mode", ok: false, error: "Rechazado",
    client_req_id: a.modes().at(-1)!.client_req_id });
  a.receive({ op: "ack", request: lock.op, ok: true, control_locked: true, client_req_id: lock.client_req_id });
  await expect(locking).rejects.toThrow("Rechazado");
  expect(a.service.getState()).toMatchObject({ controlLocked: true, manualMode: false,
    robotManualEnabled: true, manualExitUnconfirmed: true });
  const count = a.wire.length;
  await vi.advanceTimersByTimeAsync(500);
  expect(a.wire).toHaveLength(count);
});

it("locking supersedes an in-flight activation even if its ack arrives last", async () => {
  const a = session();
  const activation = a.service.setManualMode(true);
  const locking = a.service.lockControls();
  const lock = a.wire.at(-1)!;
  expect(a.modes().map(m => m.enabled)).toEqual([true, false]);
  a.receive({ op: "ack", request: lock.op, ok: true, control_locked: true, client_req_id: lock.client_req_id });
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.state(false);
  await locking;
  a.ack(a.modes()[0].client_req_id);
  await expect(activation).rejects.toThrow("interrumpido");
  expect(a.service.getState()).toMatchObject({ controlLocked: true, manualMode: false });
  expect(a.wire.some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("cuts an established session on inactive telemetry and still releases on lock", async () => {
  const a = session();
  a.state(false);
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation();
  await start;
  a.receive({ op: "nav_telemetry", manual_enabled: false });
  a.receive({ op: "nav_telemetry", manual_enabled: false });
  expect(a.service.getState().manualMode).toBe(false);
  const lock = a.service.lockControls();
  const frame = a.wire.at(-1)!;
  expect(a.modes().map(m => m.enabled)).toEqual([true, false]);
  a.receive({ op: "ack", request: frame.op, client_req_id: frame.client_req_id, ok: true, control_locked: true });
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.state(false);
  await lock;
  expect(a.service.getState()).toMatchObject({ controlLocked: true, robotManualEnabled: false });
});

it("waits through stale telemetry after ack and requires fresh navigation before sending", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.receive({ op: "nav_telemetry", manual_enabled: false });
  a.service.setManualKeyState("w", true);
  await vi.advanceTimersByTimeAsync(250);
  expect(a.service.getState()).toMatchObject({ manualMode: false, manualEnablePending: true });
  expect(a.wire.map(m => m.op)).toEqual(["set_manual_mode"]);
  a.service.setManualKeyState("w", false);
  await a.confirmActivation();
  await start;
  expect(a.service.getState().manualMode).toBe(true);
  expect(a.wire.at(-1)).toMatchObject({ op: "set_manual_cmd", linear_x: 0, angular_z: 0 });
  expect(a.modes()).toHaveLength(1);
});

it("rejects positive telemetry contradicted by the new ROS query", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation(false);
  await expect(start).rejects.toThrow("activación");
  expect(a.wire.some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("never starts from late telemetry after activation timeout", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  const result = expect(start).rejects.toThrow("Activación");
  await vi.advanceTimersByTimeAsync(5001);
  await result;
  a.receive({ op: "nav_telemetry", manual_enabled: true });
  expect(a.service.getState().manualMode).toBe(false);
  expect(a.wire.some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("does not accept a delayed positive state if telemetry switched off during the query", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  a.receive({ op: "nav_telemetry", manual_enabled: true });
  await vi.advanceTimersByTimeAsync(0);
  const query = a.wire.at(-1)!;
  a.receive({ op: "nav_telemetry", manual_enabled: false });
  a.receive({ op: "state", client_req_id: query.client_req_id, ok: true, control_locked: false,
    manual_enabled: true, nav: { available: true, ok: true, manual_enabled: true } });
  await expect(start).rejects.toThrow("activación");
  expect(a.wire.some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("remote stop interrupts pending activation without waiting for telemetry", async () => {
  const a = session();
  a.service.setRemoteStopEnabled(true);
  const start = a.service.setManualMode(true);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  const stop = a.service.activateRemoteStop();
  const frame = a.wire.at(-1)!;
  expect(frame.op).toBe("activate_remote_stop");
  a.receive({ op: "ack", request: frame.op, client_req_id: frame.client_req_id, ok: true });
  await stop;
  await expect(start).rejects.toThrow("interrumpido");
  a.receive({ op: "nav_telemetry", manual_enabled: true });
  expect(a.wire.some(m => m.op === "set_manual_cmd")).toBe(false);
});

it("ignores spectator driving keys and toggles even when the controller unlocks", async () => {
  const a = session();
  a.service.setManualAccess(false);
  a.receive({ op: "state", control_locked: false, manual_enabled: false });
  for (const key of ["w", "a", "s", "d"] as const) a.service.setManualKeyState(key, true);
  a.service.setManualBrakeHeld(true);
  await expect(a.service.setManualMode(true)).rejects.toThrow("control del rover");
  a.state(true);
  await expect(a.service.setManualMode(false)).rejects.toThrow("control del rover");
  a.state(false);
  a.service.setManualAccess(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(a.wire).toEqual([]);
  expect(a.service.getManualKeysSummary()).toBe("-");
  expect(a.service.getState().manualEnablePending).toBeFalsy();
  a.service.setManualKeyState("w", true);
  expect(a.modes().map(m => m.enabled)).toEqual([true]);
  a.service.setManualAccess(false);
  a.ack();
  await vi.advanceTimersByTimeAsync(0);
  expect(a.service.getState().manualMode).toBe(false);
  expect(a.wire).toHaveLength(1);
});

it("drops held intent on displacement without changing the shared mode or disabling stop", async () => {
  const a = session();
  const start = a.service.setManualMode(true);
  a.ack();
  await a.confirmActivation();
  await start;
  a.service.setManualKeyState("w", true);
  a.service.setManualJoystick(1, 1);
  const count = a.wire.length;
  a.service.setManualAccess(false);
  a.state(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(a.wire).toHaveLength(count);
  expect(a.service.getState()).toMatchObject({ manualMode: false, robotManualEnabled: true });
  expect(a.service.getManualKeysSummary()).toBe("-");
  a.service.setRemoteStopEnabled(true);
  const stop = a.service.activateRemoteStop();
  const frame = a.wire.at(-1)!;
  expect(frame.op).toBe("activate_remote_stop");
  a.receive({ op: "ack", request: frame.op, client_req_id: frame.client_req_id, ok: true });
  await stop;
  a.service.setManualAccess(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(a.wire).toHaveLength(count + 1);
});
