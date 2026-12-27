import type { RobotStatus } from "../../../navigation/dispatcher/impl/RobotDispatcher";
import type { RobotDispatcher } from "../../../navigation/dispatcher/impl/RobotDispatcher";
import type { EventBus } from "../../../../../../core/events/eventBus";

// Match the default battery_telemetry_stale_timeout_s in salus_control.
const MAX_BATTERY_AGE_S = 3;
const UNRELIABLE_BATTERY_STATES = new Set(["UNAVAILABLE", "STALE", "LINK_STALE", "SUSPECT"]);

function batterySnapshot(status: RobotStatus): RobotStatus {
  const result = { ...status };
  const { batteryUpdatedAgeS: age, batteryPct: pct } = status;
  if (age !== null && (age < 0 || age > MAX_BATTERY_AGE_S)) result.batteryState = "STALE";
  if (!status.connected || status.batteryPresent === false ||
      UNRELIABLE_BATTERY_STATES.has(result.batteryState.trim().toUpperCase())) {
    result.batteryPct = null;
    result.batteryVoltageV = null;
  } else if (pct === null || !Number.isFinite(pct) || pct < 0 || pct > 100) {
    result.batteryPct = null;
  }
  return result;
}

export interface TelemetryEvent {
  level: string;
  code?: string;
  text: string;
  timestamp: number;
}

export interface TelemetrySnapshot {
  robotStatus: RobotStatus;
  robotPose: {
    lat: number;
    lon: number;
    headingDeg: number;
    visualCourseDeg?: number;
    headingLabel?: string;
    headingConfirmed?: boolean;
    receivedAtMs?: number;
  } | null;
  cmdVelSafe: string;
  goalActive: boolean;
  currentWaypoint: number;
  totalWaypoints: number;
  loopTotalWaypoints: number;
  navResultStatus: number;
  navResultText: string;
  navResultEventId: number;
  controlLocked: boolean;
  controlLockReason: string;
  recentEvents: TelemetryEvent[];
  alerts: TelemetryEvent[];
  rtkSourceState: Record<string, unknown> | null;
  rtkSources: RtkSourceOption[];
  datum: Record<string, unknown> | null;
  gpsStatus: Record<string, unknown> | null;
}

export interface RtkSourceOption {
  id: string;
  label: string;
  host?: string;
  port?: number;
  mountpoint?: string;
}

export interface RtkSourceDraft {
  id: string;
  label: string;
  host: string;
  port: number;
  mountpoint: string;
  username: string;
  password: string;
  activate: boolean;
}

function normalizeRtkSources(raw: unknown): RtkSourceOption[] {
  if (!Array.isArray(raw)) return [];
  const sources: RtkSourceOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = String(record.id ?? record.source_id ?? "").trim();
    if (!id) continue;
    const label = String(record.label ?? record.name ?? id).trim() || id;
    const port = Number(record.port);
    sources.push({
      id,
      label,
      host: String(record.host ?? "").trim() || undefined,
      port: Number.isFinite(port) ? port : undefined,
      mountpoint: String(record.mountpoint ?? "").trim() || undefined
    });
  }
  return sources;
}

function normalizeEventLevel(raw: unknown): string {
  const text = String(raw ?? "").trim().toLowerCase();
  if (text === "0" || text === "ok" || text === "info") return "info";
  if (text === "1" || text === "warn" || text === "warning") return "warn";
  if (text === "2" || text === "error" || text === "err") return "error";
  if (!text) return "info";
  return text;
}

function eventDetails(raw: Record<string, unknown>): Record<string, string> {
  const details = asRecord(raw.details);
  if (!details) return {};
  return Object.fromEntries(Object.entries(details).map(([key, value]) => [key, String(value)]));
}

function detailBool(details: Record<string, string>, key: string): boolean {
  const value = String(details[key] ?? "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

function detailNumber(details: Record<string, string>, key: string): number {
  const value = Number(details[key]);
  return Number.isFinite(value) ? value : 0;
}

function resultStatusFromText(text: string): string {
  const normalized = text.trim().toLowerCase();
  if (normalized.includes("succeeded")) return "succeeded";
  if (normalized.includes("canceled") || normalized.includes("cancelled")) return "cancelled";
  if (normalized.includes("aborted") || normalized.includes("failed")) return "failed";
  return "";
}

export function formatNavigationEventText(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const value = raw as Record<string, unknown>;
  const text = String(value.text ?? value.message ?? value.msg ?? "").trim();
  if (!text) return "";

  const code = String(value.code ?? "").trim();
  const component = String(value.component ?? "").trim().toLowerCase();
  const details = eventDetails(value);
  const waypoints = detailNumber(details, "waypoints");
  const suppressSuccessBrake = detailBool(details, "suppress_success_brake");
  const loop = detailBool(details, "loop");
  const reason = String(details.reason ?? "").trim();
  const failureReason = String(details.failure_reason ?? "").trim();

  if (code === "GOAL_REQUESTED") {
    if (loop) return "Loop navigation requested";
    return "Navigation requested";
  }

  if (code === "GOAL_ACCEPTED" || text.endsWith("goal accepted")) {
    if (reason === "loop_segment_advance" || loop) return "Loop segment accepted";
    if (text.includes("NavigateThroughPoses") || waypoints > 1 || suppressSuccessBrake) {
      return "Route segment accepted";
    }
    return "Goal accepted";
  }

  if (code === "GOAL_RESULT_SUCCEEDED" || code === "GOAL_CANCELLED" || code === "GOAL_RESULT_ABORTED") {
    const status = resultStatusFromText(text);
    const isRouteSegment = component.includes("navigatethroughposes") || text.includes("NavigateThroughPoses");
    const subject = isRouteSegment ? "Route segment" : "Goal";
    if (status === "succeeded") return isRouteSegment ? "Route segment reached" : "Goal reached";
    if (status === "cancelled") return `${subject} cancelled`;
    if (status === "failed") return failureReason ? `${subject} failed: ${failureReason}` : `${subject} failed`;
  }

  if (code === "BRAKE_APPLIED" || text.toLowerCase().includes("brake sequence")) {
    return "Brake applied";
  }
  if (code === "MANUAL_TAKEOVER") {
    return detailBool(details, "had_goal") ? "Manual takeover: navigation paused" : "Manual control enabled";
  }
  if (code === "MANUAL_WATCHDOG_STOP") {
    return "Manual command timed out; robot stopped";
  }
  if (code === "ACTION_SERVER_UNAVAILABLE") {
    return "Navigation action unavailable";
  }
  if (code === "FROMLL_FAILED") {
    return text.toLowerCase().includes("unavailable")
      ? "GPS conversion service unavailable"
      : "GPS goal conversion failed";
  }
  if (code === "LOOP_RESTART_FAILED") {
    return "Loop restart failed";
  }
  if (text === "Goal cancel requested") return "Cancelling navigation";
  if (text === "Goal cancel failed") return "Cancel failed";
  return text;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function optionalFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function messageCandidates(message: Record<string, unknown>): Record<string, unknown>[] {
  const direct = message;
  const payload = asRecord(message.payload);
  const directState = asRecord(message.state);
  const directTelemetry = asRecord(message.nav_telemetry);
  const payloadState = payload ? asRecord(payload.state) : null;
  const payloadTelemetry = payload ? asRecord(payload.nav_telemetry) : null;
  return [direct, payload, directState, directTelemetry, payloadState, payloadTelemetry].filter(
    (entry): entry is Record<string, unknown> => entry !== null
  );
}

function isLegacyLockAliasMessage(message: Record<string, unknown>): boolean {
  if (String(message.op ?? "") !== "ack") return false;
  const request = String(message.request ?? "").trim();
  return request === "set_control_lock" || request === "control_heartbeat";
}

function resolveNavTelemetryPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const allowLegacyAlias = isLegacyLockAliasMessage(raw);
  const hasTelemetryField = (candidate: Record<string, unknown>): boolean =>
    candidate.mode !== undefined ||
    candidate.battery_pct !== undefined ||
    candidate.batteryPct !== undefined ||
    candidate.battery_voltage_v !== undefined ||
    candidate.batteryVoltageV !== undefined ||
    candidate.cmd_vel_safe !== undefined ||
    candidate.goal_active !== undefined ||
    candidate.control_locked !== undefined ||
    (allowLegacyAlias && candidate.locked !== undefined) ||
    candidate.control_lock_reason !== undefined ||
    (allowLegacyAlias && candidate.lock_reason !== undefined) ||
    candidate.connected !== undefined;

  for (const candidate of messageCandidates(raw)) {
    if (hasTelemetryField(candidate)) return candidate;
  }
  return raw;
}

function resolvePosePayload(raw: Record<string, unknown>): Record<string, unknown> | null {
  for (const candidate of messageCandidates(raw)) {
    const robotPose = asRecord(candidate.robot_pose);
    if (robotPose) return robotPose;
    const pose = asRecord(candidate.pose);
    if (pose) return pose;
  }
  return null;
}

export class TelemetryService {
  private readonly listeners = new Set<(snapshot: TelemetrySnapshot) => void>();
  private snapshot: TelemetrySnapshot = {
    robotStatus: {
      batteryPct: null,
      batteryVoltageV: null,
      batteryState: "",
      batteryMissionState: "",
      batteryReturnHomeRecommended: null,
      batteryRecoveredVoltageV: null,
      batteryLoadedVoltageV: null,
      batteryPresent: null,
      batteryUpdatedAgeS: null,
      mode: "disconnected",
      connected: false
    },
    robotPose: null,
    cmdVelSafe: "n/a",
    goalActive: false,
    currentWaypoint: 0,
    totalWaypoints: 0,
    loopTotalWaypoints: 0,
    navResultStatus: 0,
    navResultText: "idle",
    navResultEventId: 0,
    controlLocked: false,
    controlLockReason: "",
    recentEvents: [],
    alerts: [],
    rtkSourceState: null,
    rtkSources: [],
    datum: null,
    gpsStatus: null
  };

  constructor(private readonly robotDispatcher: RobotDispatcher, eventBus: EventBus) {
    this.robotDispatcher.subscribeRobotStatus((status) => {
      if (!status.connected) this.applyHeading(null);
      this.snapshot = {
        ...this.snapshot,
        robotStatus: status
      };
      this.emit();
    });

    this.robotDispatcher.subscribeState((message) => {
      this.applyNavTelemetryPayload(message);
      this.applyPosePayload(resolvePosePayload(message));
      if (Array.isArray(message.alerts)) {
        this.setAlerts(
          message.alerts
            .map((entry) => this.normalizeTelemetryEvent(entry))
            .filter((entry): entry is TelemetryEvent => entry !== null)
        );
      }
      if (Array.isArray(message.recent_events)) {
        this.setRecentEvents(
          message.recent_events
            .map((entry) => this.normalizeTelemetryEvent(entry))
            .filter((entry): entry is TelemetryEvent => entry !== null)
        );
      }
      if (message.rtk_source_state && typeof message.rtk_source_state === "object") {
        this.snapshot = { ...this.snapshot, rtkSourceState: message.rtk_source_state as Record<string, unknown> };
      }
      if (Array.isArray(message.rtk_sources)) {
        this.snapshot = { ...this.snapshot, rtkSources: normalizeRtkSources(message.rtk_sources) };
      }
      if (message.datum && typeof message.datum === "object") {
        this.snapshot = { ...this.snapshot, datum: message.datum as Record<string, unknown> };
      }
      if (message.gps_status && typeof message.gps_status === "object") {
        this.snapshot = { ...this.snapshot, gpsStatus: message.gps_status as Record<string, unknown> };
      }
      this.emit();
    });

    this.robotDispatcher.subscribeNavTelemetry((message) => {
      this.applyNavTelemetryPayload(message);
      this.applyPosePayload(resolvePosePayload(message));
      this.emit();
    });

    this.robotDispatcher.subscribeNavEvent((message) => {
      const event = this.normalizeTelemetryEvent(message.event);
      if (!event) return;
      this.pushEvent(event);
    });

    this.robotDispatcher.subscribeNavAlerts((message) => {
      if (!Array.isArray(message.alerts)) return;
      this.setAlerts(
        message.alerts
          .map((entry) => this.normalizeTelemetryEvent(entry))
          .filter((entry): entry is TelemetryEvent => entry !== null)
      );
      this.emit();
    });

    this.robotDispatcher.subscribeRobotPose((message) => {
      this.applyPosePayload(resolvePosePayload(message));
      this.emit();
    });

    this.robotDispatcher.subscribeAck((message) => {
      this.applyNavTelemetryPayload(message);
      this.emit();
    });

    this.robotDispatcher.subscribeRtkSourceState((message) => {
      const state = message.rtk_source_state;
      let changed = false;
      if (state && typeof state === "object") {
        this.snapshot = { ...this.snapshot, rtkSourceState: state as Record<string, unknown> };
        changed = true;
      }
      if (Array.isArray(message.rtk_sources)) {
        this.snapshot = { ...this.snapshot, rtkSources: normalizeRtkSources(message.rtk_sources) };
        changed = true;
      }
      if (changed) this.emit();
    });

    eventBus.on<{ level: string; text: string; timestamp: number }>("console.event", (event) => {
      this.pushEvent({
        level: event.level,
        text: event.text,
        timestamp: event.timestamp
      });
    });
  }

  subscribeRobotStatus(callback: (status: RobotStatus) => void): () => void {
    return this.robotDispatcher.subscribeRobotStatus(callback);
  }

  async selectRtkSource(sourceId: string): Promise<void> {
    const response = await this.robotDispatcher.requestSelectRtkSource(sourceId);
    if (response.ok === false) {
      throw new Error(response.error ?? "No se pudo cambiar la fuente RTK");
    }
  }

  async upsertRtkSource(source: RtkSourceDraft): Promise<void> {
    const response = await this.robotDispatcher.requestUpsertRtkSource(source);
    if (response.ok === false) {
      throw new Error(response.error ?? "No se pudo guardar la antena RTK");
    }
  }

  getSnapshot(): TelemetrySnapshot {
    return {
      robotStatus: batterySnapshot(this.snapshot.robotStatus),
      robotPose: this.snapshot.robotPose ? { ...this.snapshot.robotPose } : null,
      cmdVelSafe: this.snapshot.cmdVelSafe,
      goalActive: this.snapshot.goalActive,
      currentWaypoint: this.snapshot.currentWaypoint,
      totalWaypoints: this.snapshot.totalWaypoints,
      loopTotalWaypoints: this.snapshot.loopTotalWaypoints,
      navResultStatus: this.snapshot.navResultStatus,
      navResultText: this.snapshot.navResultText,
      navResultEventId: this.snapshot.navResultEventId,
      controlLocked: this.snapshot.controlLocked,
      controlLockReason: this.snapshot.controlLockReason,
      recentEvents: [...this.snapshot.recentEvents],
      alerts: [...this.snapshot.alerts],
      rtkSourceState: this.snapshot.rtkSourceState ? { ...this.snapshot.rtkSourceState } : null,
      rtkSources: this.snapshot.rtkSources.map((source) => ({ ...source })),
      datum: this.snapshot.datum ? { ...this.snapshot.datum } : null,
      gpsStatus: this.snapshot.gpsStatus ? { ...this.snapshot.gpsStatus } : null
    };
  }

  subscribeTelemetry(callback: (snapshot: TelemetrySnapshot) => void): () => void {
    this.listeners.add(callback);
    callback(this.getSnapshot());
    return () => {
      this.listeners.delete(callback);
    };
  }

  pushEvent(event: TelemetryEvent): void {
    const nextRecent = [event, ...this.snapshot.recentEvents].slice(0, 40);
    const nextAlerts =
      event.level === "error" || event.level === "warn" ? this.mergeAlerts([event], this.snapshot.alerts) : this.snapshot.alerts;

    this.snapshot = {
      ...this.snapshot,
      recentEvents: nextRecent,
      alerts: nextAlerts
    };
    this.emit();
  }

  private setAlerts(alerts: TelemetryEvent[]): void {
    this.snapshot = {
      ...this.snapshot,
      alerts: this.mergeAlerts(alerts, this.snapshot.alerts)
    };
  }

  private setRecentEvents(events: TelemetryEvent[]): void {
    this.snapshot = {
      ...this.snapshot,
      recentEvents: events.slice(0, 80)
    };
  }

  private normalizeTelemetryEvent(raw: unknown): TelemetryEvent | null {
    if (!raw || typeof raw !== "object") return null;
    const value = raw as Record<string, unknown>;
    const text = formatNavigationEventText(value);
    if (!text) return null;
    return {
      level: normalizeEventLevel(value.level ?? value.severity ?? "info"),
      code: value.code != null ? String(value.code) : undefined,
      text,
      timestamp: Number(value.timestamp ?? value.stamp_ms ?? Date.now())
    };
  }

  private visualExpiry?: ReturnType<typeof setTimeout>;
  private heading = { headingConfirmed: false, headingLabel: "Rumbo pendiente · Sin confirmación GNSS", visualCourseDeg: undefined as number | undefined };

  private applyHeading(value: unknown): void {
    const guard = (value ?? {}) as Record<string, unknown>;
    const floating = guard.rtk_float === true;
    const course = guard.visual_course_deg;
    const visualCourseDeg = floating && guard.reverse_pending === false && typeof course === "number" &&
      Number.isFinite(course) && Math.abs(course) <= 180 ? course : undefined;
    const headingConfirmed = !floating && guard.reverse_pending === false &&
      guard.state === "TRACKING" && guard.heading_confirmed === true;
    let headingLabel = "Rumbo pendiente · Sin confirmación GNSS";
    if (guard.reverse_pending) headingLabel = "Rumbo pendiente · Esperando fin de reversa";
    else if (visualCourseDeg !== undefined) headingLabel = guard.visual_propagated === true
      ? "Rumbo estimado · IMU y odometría · Esperando curso FLOAT"
      : "Rumbo estimado · FLOAT · Solo referencia manual";
    else if (floating) headingLabel = "Rumbo pendiente · FLOAT · Falta un tramo recto válido o RTK fijo";
    else if (headingConfirmed) headingLabel = "Rumbo confirmado";
    else if (guard.state === "WAIT_HEADING") headingLabel = "Rumbo pendiente · Faltan 2 m en recta en hasta 2,5 s";
    else if (guard.state === "ALIGNING") headingLabel = "Rumbo pendiente · Verificando alineación";
    else if (guard.state === "FAULT") headingLabel = "Rumbo pendiente · Revisar falla de localización";
    else if (guard.state) headingLabel = "Rumbo pendiente · Esperando posición y rumbo válidos";
    clearTimeout(this.visualExpiry);
    if (visualCourseDeg !== undefined) {
      // A stalled websocket must not leave a provisional arrow on screen.
      this.visualExpiry = setTimeout(() => {
        this.applyHeading(null);
        this.emit();
      }, 1000);
    }
    this.heading = { headingLabel, headingConfirmed, visualCourseDeg };
    if (this.snapshot.robotPose) this.snapshot = {
      ...this.snapshot, robotPose: { ...this.snapshot.robotPose, ...this.heading }
    };
  }

  private applyPosePayload(raw: Record<string, unknown> | null): void {
    if (!raw) return;
    const lat = Number(raw.lat);
    const lon = Number(raw.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    this.snapshot = {
      ...this.snapshot,
      robotPose: {
        lat,
        lon,
        ...this.heading,
        headingDeg: Number(raw.heading_deg ?? raw.headingDeg ?? NaN),
        receivedAtMs: Date.now()
      }
    };
  }

  private applyNavTelemetryPayload(raw: Record<string, unknown>): void {
    const payload = resolveNavTelemetryPayload(raw);
    if ("gnss_guard" in payload || raw.op === "state") this.applyHeading(payload.gnss_guard);
    const allowLegacyAlias = isLegacyLockAliasMessage(raw);
    const mode = String(payload.mode ?? this.snapshot.robotStatus.mode);
    const hasBatteryPct = payload.battery_pct !== undefined || payload.batteryPct !== undefined;
    const batteryPct = hasBatteryPct
      ? optionalFiniteNumber(payload.battery_pct ?? payload.batteryPct)
      : this.snapshot.robotStatus.batteryPct;
    const hasBatteryVoltage = payload.battery_voltage_v !== undefined || payload.batteryVoltageV !== undefined;
    const batteryVoltageV = hasBatteryVoltage
      ? optionalFiniteNumber(payload.battery_voltage_v ?? payload.batteryVoltageV)
      : this.snapshot.robotStatus.batteryVoltageV;
    const batteryUpdatedAgeS = Number(
      payload.battery_updated_age_s ??
        payload.batteryUpdatedAgeS ??
        this.snapshot.robotStatus.batteryUpdatedAgeS
    );
    const batteryRecoveredVoltageV = Number(
      payload.battery_recovered_voltage_v ??
        payload.batteryRecoveredVoltageV ??
        this.snapshot.robotStatus.batteryRecoveredVoltageV
    );
    const batteryLoadedVoltageV = Number(
      payload.battery_loaded_voltage_v ??
        payload.batteryLoadedVoltageV ??
        this.snapshot.robotStatus.batteryLoadedVoltageV
    );
    const connected = payload.connected === true || this.snapshot.robotStatus.connected;
    this.snapshot = {
      ...this.snapshot,
      robotStatus: {
        mode,
        batteryPct,
        batteryVoltageV,
        batteryState: String(payload.battery_state ?? payload.batteryState ?? this.snapshot.robotStatus.batteryState),
        batteryMissionState: String(
          payload.battery_mission_state ?? payload.batteryMissionState ?? this.snapshot.robotStatus.batteryMissionState
        ),
        batteryReturnHomeRecommended:
          payload.battery_return_home_recommended === true
            ? true
            : payload.battery_return_home_recommended === false
              ? false
              : payload.batteryReturnHomeRecommended === true
                ? true
                : payload.batteryReturnHomeRecommended === false
                  ? false
                  : this.snapshot.robotStatus.batteryReturnHomeRecommended,
        batteryRecoveredVoltageV: Number.isFinite(batteryRecoveredVoltageV)
          ? batteryRecoveredVoltageV
          : this.snapshot.robotStatus.batteryRecoveredVoltageV,
        batteryLoadedVoltageV: Number.isFinite(batteryLoadedVoltageV)
          ? batteryLoadedVoltageV
          : this.snapshot.robotStatus.batteryLoadedVoltageV,
        batteryPresent:
          payload.battery_present === true
            ? true
            : payload.battery_present === false
              ? false
              : this.snapshot.robotStatus.batteryPresent,
        batteryUpdatedAgeS: Number.isFinite(batteryUpdatedAgeS)
          ? batteryUpdatedAgeS
          : this.snapshot.robotStatus.batteryUpdatedAgeS,
        connected
      },
      cmdVelSafe: String(payload.cmd_vel_safe ?? this.snapshot.cmdVelSafe),
      goalActive: payload.goal_active === true ? true : payload.goal_active === false ? false : this.snapshot.goalActive,
      currentWaypoint: Number.isFinite(Number(payload.current_waypoint)) ? Number(payload.current_waypoint) : this.snapshot.currentWaypoint,
      totalWaypoints: Number.isFinite(Number(payload.total_waypoints)) ? Number(payload.total_waypoints) : this.snapshot.totalWaypoints,
      loopTotalWaypoints: Number.isFinite(Number(payload.loop_total_waypoints)) ? Number(payload.loop_total_waypoints) : this.snapshot.loopTotalWaypoints,
      navResultStatus: Number.isFinite(Number(payload.nav_result_status))
        ? Number(payload.nav_result_status)
        : this.snapshot.navResultStatus,
      navResultText: String(payload.nav_result_text ?? this.snapshot.navResultText),
      navResultEventId: Number.isFinite(Number(payload.nav_result_event_id))
        ? Number(payload.nav_result_event_id)
        : this.snapshot.navResultEventId,
      controlLocked:
        payload.control_locked === true
          ? true
          : payload.control_locked === false
            ? false
            : allowLegacyAlias && payload.locked === true
              ? true
              : allowLegacyAlias && payload.locked === false
                ? false
                : this.snapshot.controlLocked,
      controlLockReason: String(
        payload.control_lock_reason ?? (allowLegacyAlias ? payload.lock_reason : undefined) ?? this.snapshot.controlLockReason
      )
    };
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private mergeAlerts(incoming: TelemetryEvent[], existing: TelemetryEvent[]): TelemetryEvent[] {
    const keyed = new Map<string, TelemetryEvent>();
    [...incoming, ...existing].forEach((entry) => {
      const level = String(entry.level ?? "info").toLowerCase();
      const code = entry.code ? String(entry.code) : "";
      const text = String(entry.text ?? "");
      const timestamp = Number(entry.timestamp ?? 0);
      const key = `${timestamp}|${level}|${code}|${text}`;
      if (!keyed.has(key)) {
        keyed.set(key, {
          level,
          code: code || undefined,
          text,
          timestamp
        });
      }
    });
    return [...keyed.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, 80);
  }
}
