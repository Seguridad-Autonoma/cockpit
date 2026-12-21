import { applyHandoverBrake } from "../auth/handoverBrake.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { WebSocketServer } from "ws";
import { authorizeNavigationFrame } from "../auth/navigationPolicy.mjs";
import { createRoverControl } from "../auth/roverControl.mjs";
import { createSalusLink } from "../auth/salusLink.mjs";

const stopped = { locked: true, stationary: true, missionQuiescent: true };

test("the first operator connects to a free Rover without requesting a stop", () => {
  for (const role of ["admin", "user"]) {
    const control = createRoverControl({ stop: () => assert.fail("A free Rover needs no handover") });
    const first = control.open("first", role);
    assert.equal(first.phase, "owned");
    assert.equal(first.mode, "controller");
  }
});

test("same-account tabs compete and only one takeover succeeds", async () => {
  let confirmStop;
  const control = createRoverControl({ stop: () => new Promise((resolve) => { confirmStop = resolve; }) });
  const first = control.open("session", "user");
  const second = control.open("session", "user");
  const third = control.open("session", "user");
  assert.equal(first.mode, "controller");
  assert.equal(second.mode, "waiting");
  assert.notEqual(first.id, second.id);
  assert.throws(() => control.status(second.id, "other"), { code: "INSTANCE_EXPIRED" });
  const handover = control.take(second.id, "session", second.revision);
  assert.equal(control.permits(first.id, "session", "drive"), false);
  assert.equal(control.permits(second.id, "session", "drive"), false);
  await assert.rejects(control.take(third.id, "session", third.revision), { code: "CONTROL_CHANGED" });
  confirmStop(stopped);
  assert.equal((await handover).mode, "controller");
  assert.equal(control.status(first.id, "session").displaced, true);
  assert.equal(control.acknowledge(first.id, "session").mode, "spectator");
  assert.equal(control.permits(first.id, "session", "unlock"), false);
  assert.equal(control.permits(first.id, "session", "stop"), true);
});

test("user can watch an administrator but cannot take their control", async () => {
  const control = createRoverControl({ stop: async () => stopped });
  control.open("admin", "admin");
  const user = control.open("user", "user");
  assert.equal(user.canTake, false);
  assert.equal(control.spectate(user.id, "user").mode, "spectator");
  await assert.rejects(control.take(user.id, "user", user.revision), { code: "ADMIN_HAS_CONTROL" });
});

test("unconfirmed stop fences commands after controller expiry", async () => {
  let now = 0;
  const control = createRoverControl({ now: () => now, stop: async () => ({ locked: true }) });
  const first = control.open("first", "user");
  now = 6000;
  const observer = control.open("observer", "admin");
  control.spectate(observer.id, "observer");
  now = 8001;
  await assert.rejects(control.sweep(() => true), { code: "STOP_UNCONFIRMED" });
  assert.throws(() => control.status(first.id, "first"), { code: "INSTANCE_EXPIRED" });
  assert.equal(control.status(observer.id, "observer").phase, "fault");
  assert.equal(control.status(observer.id, "observer").occupied, false);
  assert.equal(control.permits(observer.id, "observer", "drive"), false);
  assert.equal(control.permits(observer.id, "observer", "stop"), true);
});

test("a lost SALUS socket leaves control fenced until a fresh connection confirms the lock", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const link = createSalusLink(`ws://127.0.0.1:${server.address().port}`);
  const control = createRoverControl({ stop: link.stop });
  const first = control.open("first", "user");
  const state = {
    op: "state", control_locked: true, manual_enabled: false, goal_active: false,
    route_mission: { active: false }, patrol_mission: { active: false }
  };
  try {
    const connected = once(server, "connection");
    let reportLoss;
    const lost = new Promise(resolve => { reportLoss = resolve; });
    const detach = link.attach(first.id, () => {}, reportLoss);
    const [socket] = await connected;
    socket.terminate();
    await lost;
    detach();

    server.once("connection", socket => socket.close(1013));
    await assert.rejects(control.close(first.id, "first"), { code: "SALUS_UNAVAILABLE" });
    const next = control.open("next", "user");
    assert.equal(next.mode, "waiting");
    assert.equal(next.occupied, false);
    assert.equal(control.permits(next.id, "next", "drive"), false);

    server.once("connection", socket => {
      socket.on("message", raw => {
        const request = JSON.parse(raw);
        if (request.op === "get_state") {
          socket.send(JSON.stringify({ ...state, client_req_id: request.client_req_id }));
          return;
        }
        assert.equal(request.op, "set_control_lock");
        assert.equal(request.locked, true);
        socket.send(JSON.stringify({ op: "ack", ok: true, control_locked: true, requestId: request.requestId }));
        socket.send(JSON.stringify(state));
      });
      setTimeout(() => socket.send(JSON.stringify(state)), 2100);
    });
    const result = await control.take(next.id, "next", next.revision);
    assert.equal(result.mode, "controller");
  } finally {
    link.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("preserving the route requires fresh autonomous evidence and does not invoke stop", async () => {
  let autonomous = false;
  let stopCalls = 0;
  const control = createRoverControl({
    stop: async () => { stopCalls++; return stopped; },
    canKeepRoute: () => autonomous
  });
  const first = control.open("first", "user");
  const second = control.open("second", "admin");
  await assert.rejects(control.take(second.id, "second", second.revision, { keepRoute: true }), {
    code: "AUTONOMOUS_ROUTE_UNCONFIRMED"
  });
  assert.equal(control.permits(first.id, "first", "drive"), true);
  autonomous = true;
  assert.equal((await control.take(second.id, "second", second.revision, { keepRoute: true })).mode, "controller");
  assert.equal(stopCalls, 0);
  assert.equal(control.status(first.id, "first").displaced, true);
  assert.equal(control.permits(first.id, "first", "drive"), false);
});

test("spectator frames allow snapshots, locking and a canonical remote stop", () => {
  const control = createRoverControl({ stop: async () => stopped });
  const owner = control.open("same-session", "admin");
  const viewer = control.open("same-session", "admin");
  control.spectate(viewer.id, "same-session");
  const filter = (message) => authorizeNavigationFrame(
    control, viewer.id, "same-session", Buffer.from(JSON.stringify(message)), false
  );
  for (const op of ["set_manual_cmd", "set_route_ll", "set_patrol_ll", "save_route", "delete_route", "control_heartbeat", "rearm_remote_stop"]) {
    assert.equal(filter({ op }), null);
  }
  assert.deepEqual(JSON.parse(filter({
    op: "activate_remote_stop", client_req_id: "remote-stop", payload: { release: true }
  })), { op: "activate_remote_stop", client_req_id: "remote-stop" });
  assert.equal(filter({ op: "set_control_lock", locked: false }), null);
  assert.equal(filter({ op: "set_control_lock", payload: { locked: true } }), null);
  assert.deepEqual(JSON.parse(filter({
    op: "set_control_lock", locked: true, payload: { locked: false }, client_req_id: "stop"
  })), { op: "set_control_lock", locked: true, client_req_id: "stop" });
  assert.deepEqual(JSON.parse(filter({ op: "get_nav_snapshot", payload: { op: "set_route_ll" } })), {
    op: "get_nav_snapshot"
  });
  assert.equal(authorizeNavigationFrame(control, owner.id, "same-session", Buffer.from("{}"), true), null);
});

test("handover braking repeats the spacebar command for one second, then locks", async () => {
  let time = 0;
  const commands = [];
  await applyHandoverBrake({
    now: () => time,
    wait: async (ms) => { time += ms; },
    send: async (command) => { commands.push({ time, command }); return { ok: true }; },
    lock: async () => { commands.push({ time, command: { op: "set_control_lock", locked: true } }); }
  });
  assert.deepEqual(commands.slice(0, -1).map(({ time }) => time), Array.from({ length: 20 }, (_, i) => i * 50));
  for (const { command } of commands.slice(0, -1)) {
    assert.deepEqual(command, { op: "set_manual_cmd", linear_x: 0, angular_z: 0, brake_pct: 100 });
  }
  assert.deepEqual(commands.at(-1), { time: 1000, command: { op: "set_control_lock", locked: true } });
});

test("handover braking attempts the lock even when the brake command is rejected", async () => {
  let locked = false;
  await assert.rejects(applyHandoverBrake({
    send: async () => ({ ok: false }),
    lock: async () => { locked = true; }
  }), /no aceptó/);
  assert.equal(locked, true);
});

test("spectators may ask for a camera evidence window without issuing recording commands", () => {
  const control = { permits: () => false, status: () => ({ mode: "spectator" }) };
  const send = (message) => authorizeNavigationFrame(control, "instance", "session", Buffer.from(JSON.stringify(message)), false);
  const request = { op: "recordings_list", camera: "main", start: "2026-11-20T12:00:00Z", end: "2026-11-20T12:00:10Z" };
  assert.deepEqual(JSON.parse(send({ ...request, unexpected: true })), request);
  assert.equal(send({ ...request, camera: "all" }), null);
  assert.equal(send({ ...request, end: "2026-11-20T12:01:00Z" }), null);
  assert.equal(send({ op: "recordings_start" }), null);
});

test("spectators can read operational history without forwarding extra fields", () => {
  const spectator = { permits: () => false, status: () => ({ mode: "spectator" }) };
  const send = message => authorizeNavigationFrame(spectator, "rover", "session",
    Buffer.from(JSON.stringify(message)), false);
  assert.deepEqual(JSON.parse(send({
    op: "history_list", client_req_id: "q", view: "activity", before: 90, category: "stop",
    enabled: true
  })), { op: "history_list", client_req_id: "q", view: "activity", before: 90, category: "stop" });
  assert.deepEqual(JSON.parse(send({ op: "history_patrol", patrol_id: "id", after: 10, through: 20 })),
    { op: "history_patrol", patrol_id: "id", after: 10, through: 20 });
  const visits = { op: "history_patrol", patrol_id: "id", stream: "visits",
    route_mission_id: "leg", input_index: "4", through: 100 };
  assert.deepEqual(JSON.parse(send({ ...visits, unexpected: true })), visits);
});

test("manual release ack alone cannot transfer control while ROS still reports active", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const link = createSalusLink(`ws://127.0.0.1:${server.address().port}`);
  const state = { op: "state", control_locked: true, manual_enabled: true, goal_active: false,
    route_mission: { active: false }, patrol_mission: { active: false } };
  const requests = [];
  server.on("connection", socket => {
    socket.send(JSON.stringify(state));
    socket.on("message", raw => {
      const request = JSON.parse(raw);
      requests.push(request);
      const response = request.op === "get_state" ? state :
        { op: "ack", request: request.op, ok: true, control_locked: true, enabled_after: false };
      socket.send(JSON.stringify({ ...response, client_req_id: request.client_req_id }));
    });
  });
  try {
    const control = createRoverControl({ stop: link.stop, stopMs: 600 });
    const owner = control.open("one", "user");
    await assert.rejects(control.close(owner.id, "one"), { code: "STOP_TIMEOUT" });
    assert.equal(requests[0].op, "set_control_lock");
    assert.equal(requests[1].op, "set_manual_mode");
    assert.equal(requests[1].enabled, false);
    assert.equal(requests[2].op, "get_state");
    assert.equal(control.open("two", "user").phase, "fault");
  } finally {
    link.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("two tabs with the same manual request ID receive only their own correlated reply", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const link = createSalusLink(`ws://127.0.0.1:${server.address().port}`);
  const received = [];
  const upstream = [];
  const connected = once(server, "connection");
  let ready;
  const opened = new Promise(resolve => { ready = resolve; });
  const answers = new Promise(resolve => {
    for (const id of ["A", "B"]) {
      link.attach(id, message => {
        if (message.op === "state") { ready(); return; }
        received.push([id, message.client_req_id, message.enabled_after]);
        if (received.length === 2) resolve();
      }, () => {});
    }
  });
  try {
    const [socket] = await connected;
    socket.on("message", raw => {
      upstream.push(JSON.parse(raw));
      if (upstream.length === 2) {
        for (const request of [...upstream].reverse()) {
          socket.send(JSON.stringify({ op: "ack", request: request.op, ok: true,
            enabled_after: request.enabled, client_req_id: request.client_req_id }));
        }
      }
    });
    socket.send(JSON.stringify({ op: "state", manual_enabled: false }));
    await opened;
    // Exercise the proxy after authorization, independently of the spectator policy.
    for (const id of ["A", "B"]) {
      link.forward(id, JSON.stringify({ op: "set_manual_mode", enabled: id === "A", client_req_id: "same" }));
    }
    await answers;
    assert.notEqual(upstream[0].client_req_id, upstream[1].client_req_id);
    assert.deepEqual(received, [["B", "same", false], ["A", "same", true]]);
  } finally {
    link.close();
    await new Promise(resolve => server.close(resolve));
  }
});
