import { parseScene, type NavScene } from "../../liveScene";
import { parseLocalization, type LocalizationStatus } from "../../localizationStatus";
import { adjustLegacyManualUart } from "../legacyManualUart";
import { accountStorage } from "../../../../../../core/config/accountStorage";
import type { RobotDispatcher } from "../../dispatcher/impl/RobotDispatcher";
import type { Nav2IncomingMessage } from "../../../../protocol/messages";
import { shouldPreserveRouteMissionSnapshot } from "../../routeMissionActivity";

export interface GoalInput {
  localId?: string;
  x: number;
  y: number;
  yawDeg?: number;
  actions?: WaypointAction[];
  role?: WaypointRole;
}

export type WaypointRole = "normal" | "home";

export interface BrakeHoldWaypointAction {
  type: "brake_hold";
  duration_s: number;
  brake_pct?: number;
  label?: string;
}

export interface NavigationProfileWaypointAction {
  type: "set_navigation_profile";
  profile: "urban" | "rural";
  label?: string;
}

export type WaypointAction = BrakeHoldWaypointAction | NavigationProfileWaypointAction;
export type NavigationProfile = "urban" | "rural";

export interface RouteMissionWaypoint extends GoalInput {
  /** Zero-based operator point, or -1 for an intermediate point from the executor. */
  inputIndex?: number;
}

export interface PatrolMissionProfile {
  loopWaypoints: GoalInput[];
  homeWaypoint: GoalInput | null;
  returnWaypoints: GoalInput[];
  departWaypoints: GoalInput[];
  departEntryLoopIndex: number;
}

export type PatrolRouteSegment = "loop" | "return" | "depart";

export interface RouteEditorState {
  activeRouteName: string | null;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  insertionAfterIndex: number | null;
  insertionSegment: PatrolRouteSegment | null;
  insertionSegmentIndex: number | null;
}

export interface PatrolMissionStateData {
  error?: string;
  preparationId?: number;
  preparationStatus?: string;
  preparationRejection?: string;
  active: boolean;
  phase: string;
  lowBatteryActive: boolean;
  returnHomeRequested: boolean;
  returnHomeActive: boolean;
  returnExitLoopIndex: number;
  departEntryLoopIndex: number;
  homeAvailable: boolean;
  missionId: string;
  status: string;
  homeWaypoint: RouteMissionWaypoint | null;
  loopWaypoints: RouteMissionWaypoint[];
  returnWaypoints: RouteMissionWaypoint[];
  departWaypoints: RouteMissionWaypoint[];
  activeChunkWaypoints: RouteMissionWaypoint[];
}

interface PatrolMissionProfileRefs {
  homeWaypointIndex: number;
  loopWaypointIndices: number[];
  returnWaypointIndices: number[];
  departWaypointIndices: number[];
  departEntryWaypointIndex: number;
}

interface StoredRouteRecord {
  waypoints: GoalInput[];
  patrolMissionProfileRefs?: PatrolMissionProfileRefs;
  loopRoute?: boolean;
}

interface PatrolMissionProfileWireRefs {
  home_waypoint_index?: number;
  loop_waypoint_indices?: number[];
  return_waypoint_indices?: number[];
  depart_waypoint_indices?: number[];
  depart_entry_waypoint_index?: number;
}

export type ReturnHomePhase = "idle" | "requested" | "waiting_exit" | "active" | "completed" | "unavailable";

export interface RouteMissionStateData {
  preparationId?: number;
  preparationRejection?: string;
  active: boolean;
  paused: boolean;
  loop: boolean;
  lowBatteryActive: boolean;
  returnHomeRequested: boolean;
  returnHomeActive: boolean;
  returnHomeExitWaypointIndex: number;
  returnHomePhase: ReturnHomePhase;
  homeAvailable: boolean;
  homeWaypoint: RouteMissionWaypoint | null;
  status: string;
  inputWaypointCount: number;
  expandedWaypointCount: number;
  currentStartIndex: number;
  currentTargetIndex: number;
  activeChunkSize: number;
  legSpacingM: number;
  chunkSpanM: number;
  chunkMaxWaypoints: number;
  blockedState: string;
  blockedReasonCode: string;
  blockedReasonText: string;
  blockedRetryAttempt: number;
  blockedRetryMaxAttempts: number;
  blockedWaitRemainingS: number;
  actionActive: boolean;
  actionWaypointIndex: number;
  actionType: string;
  actionRemainingS: number;
  missionWaypoints: RouteMissionWaypoint[];
  activeChunkWaypoints: RouteMissionWaypoint[];
}

export interface ManualCommandInput {
  linearX: number;
  angularZ: number;
  brake: boolean;
}

export interface SnapshotData {
  scene?: NavScene;
  mime: string;
  imageBase64: string;
  stamp: number;
  width: number;
  height: number;
  frameId: string;
  imageSizeBytes: number;
  layers: Record<string, boolean>;
}

export interface CameraStatusData {
  ok: boolean;
  error: string;
  zoomIn: boolean;
  lastCommand: string;
  panDeg: number;
  tiltDeg: number;
  zoomLevel: number;
  activePreset: string;
}

export interface CameraPtzMoveInput {
  relative: boolean;
  panDeg?: number;
  tiltDeg?: number;
  zoomLevel?: number;
}

export interface CameraPtzStateData extends CameraStatusData {}

export interface CameraFeaturesData {
  supported: boolean;
  sweepRunning: boolean;
  sweepPhase: string;
  sweepBounds?: CameraSweepRange;
  fixedLight: number;
  mobileLight: number;
  error: string;
}

export interface CameraSweepRange {
  minimum: number;
  maximum: number;
}

export interface ManualKeysState {
  w: boolean;
  a: boolean;
  s: boolean;
  d: boolean;
}

export interface RecordingState {
  active: boolean;
  count: number;
  lastMessage: string;
}

export interface PatrolLoopState {
  active: boolean;
  currentWaypoint: number;
  totalWaypoints: number;
  label: string;
}

export interface NavigationState {
  localization?: LocalizationStatus;
  waypoints: GoalInput[];
  routeEditor: RouteEditorState;
  patrolMissionProfile: PatrolMissionProfile;
  patrolMission: PatrolMissionStateData;
  selectedWaypointIndexes: number[];
  waypointSelectionMode: boolean;
  navigationStartProfile: NavigationProfile;
  loopRoute: boolean;
  routeMission: RouteMissionStateData;
  routePreparationResult?: { id: number; rejection: string };
  submittedRoutePreparation?: { id: number };
  goalMode: boolean;
  manualMode: boolean;
  robotManualEnabled?: boolean;
  manualDisablePending: boolean;
  manualEnablePending?: boolean;
  manualExitUnconfirmed?: boolean;
  manualLinearSpeed: number;
  manualWaypointDirection: boolean;
  manualSteeringAngleDeg: number;
  manualLinearMin: number;
  manualLinearMax: number;
  manualSteeringAngleMinDeg: number;
  manualSteeringAngleMaxDeg: number;
  manualCommand: {
    linearX: number;
    angularZ: number;
  };
  manualKeys: ManualKeysState;
  manualBrakeHeld: boolean;
  cameraStreamConnected: boolean;
  controlLocked: boolean;
  remoteLinkStatus?: "paused" | "resume_available" | "resuming";
  remoteStopEnabled: boolean;
  remoteStopStatus: "idle" | "pending" | "accepted" | "unconfirmed" | "stopping" | "braking" | "stopped" | "unknown" | "rearm_available" | "cancel_failed" | "rearming";
  controlLockReason: string;
  unlockGraceUntilMs: number;
  recording: RecordingState;
  patrolLoop: PatrolLoopState;
  lastStatus: string;
  lastSnapshot: SnapshotData | null;
  savedRouteNames: string[];
  routeLibrary: { connected: boolean; busy: boolean; error: string; conflict: boolean };
}

type NavigationListener = (state: NavigationState) => void;

const WAYPOINT_STORAGE_KEY = "cockpit.navigation.waypoints.v1";
const SAVED_ROUTES_STORAGE_KEY = "cockpit.navigation.routes.v1";
const MAX_WAYPOINTS = 200;
const DEFAULT_MANUAL_LINEAR_MIN = 1.0;
const DEFAULT_MANUAL_LINEAR_MAX = 4.0;
const DEFAULT_MANUAL_LINEAR_SPEED = 1.2;
const DEFAULT_MANUAL_STEERING_ANGLE_MIN_DEG = 1.0;
const DEFAULT_MANUAL_STEERING_ANGLE_MAX_DEG = 30.0;
const DEFAULT_MANUAL_STEERING_ANGLE_DEG = 18.0;
const MANUAL_ACKERMANN_WHEELBASE_M = 0.94;
const MANUAL_STEERING_FALLBACK_SPEED_MPS = 0.5;
const MANUAL_LOOP_INTERVAL_MS = 50;
const navigationMemoryStorage = new Map<string, string>();
let waypointLocalIdCounter = 0;

function operatorLinearSpeed(value: number): number {
  if (value > 1.65 && value < 1.75) return 1.65;
  return Math.max(1.2, value);
}

export interface NavigationManualDefaults {
  linearSpeed: number;
  steeringAngleDeg: number;
  loopIntervalMs: number;
  linearMin: number;
  linearMax: number;
  steeringAngleMinDeg: number;
  steeringAngleMaxDeg: number;
}

function ackermannYawRateFromSteering(linearX: number, steerDeg: number): number {
  const requestedSteerDeg = Number.isFinite(steerDeg) ? steerDeg : 0;
  if (Math.abs(requestedSteerDeg) <= 1.0e-6) return 0;
  const steeringRad = (requestedSteerDeg * Math.PI) / 180.0;
  const signedSpeed = Number.isFinite(linearX) ? linearX : 0;
  const referenceSpeed =
    Math.abs(signedSpeed) > 1.0e-3 ? signedSpeed : MANUAL_STEERING_FALLBACK_SPEED_MPS;
  return (referenceSpeed * Math.tan(steeringRad)) / MANUAL_ACKERMANN_WHEELBASE_M;
}

function clampInRange(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function normalizeRange(
  rawMin: unknown,
  rawMax: unknown,
  fallbackMin: number,
  fallbackMax: number
): { min: number; max: number } {
  const minCandidate = Number(rawMin);
  const maxCandidate = Number(rawMax);
  const min = Number.isFinite(minCandidate) ? minCandidate : fallbackMin;
  const max = Number.isFinite(maxCandidate) ? maxCandidate : fallbackMax;
  if (max > min) return { min, max };
  return { min: fallbackMin, max: fallbackMax };
}

function clampManualLoopIntervalMs(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return MANUAL_LOOP_INTERVAL_MS;
  return Math.max(20, Math.round(parsed));
}

function getStorageAdapter(): {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
} {
  if (
    typeof window !== "undefined" &&
    window.localStorage &&
    typeof window.localStorage.getItem === "function" &&
    typeof window.localStorage.setItem === "function"
  ) {
    return accountStorage();
  }
  return {
    getItem: (key: string) => (navigationMemoryStorage.has(key) ? navigationMemoryStorage.get(key)! : null),
    setItem: (key: string, value: string) => {
      navigationMemoryStorage.set(key, value);
    }
  };
}

function createWaypointLocalId(): string {
  waypointLocalIdCounter += 1;
  return `wp-${Date.now().toString(36)}-${waypointLocalIdCounter.toString(36)}`;
}

function normalizeWaypointLocalId(raw: unknown): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  return text || createWaypointLocalId();
}

function parseGoal(input: GoalInput): GoalInput {
  const yawRaw = input.yawDeg;
  const hasYaw = yawRaw !== undefined && yawRaw !== null;
  const role: WaypointRole = input.role === "home" ? "home" : "normal";
  const actions = parseWaypointActions(input.actions);
  const parsed = {
    x: Number(input.x),
    y: Number(input.y),
    yawDeg: hasYaw ? Number(yawRaw) : undefined
  };
  if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y) || (hasYaw && !Number.isFinite(parsed.yawDeg))) {
    throw new Error("Invalid goal input");
  }
  const base = hasYaw
    ? { localId: normalizeWaypointLocalId(input.localId), x: parsed.x, y: parsed.y, yawDeg: parsed.yawDeg }
    : { localId: normalizeWaypointLocalId(input.localId), x: parsed.x, y: parsed.y };
  const withRole: GoalInput = role === "home" ? { ...base, role: "home" } : base;
  return actions.length > 0 && role !== "home" ? { ...withRole, actions } : withRole;
}

function parseWaypointActions(raw: unknown): WaypointAction[] {
  if (!Array.isArray(raw)) return [];
  const actions: WaypointAction[] = [];
  raw.forEach((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
    const record = entry as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.trim().slice(0, 80) : "";
    if (record.type === "brake_hold") {
      const durationS = Number(record.duration_s ?? record.durationS);
      if (!Number.isFinite(durationS) || durationS <= 0 || durationS > 600) return;
      const brakePctRaw = Number(record.brake_pct ?? record.brakePct ?? 100);
      const brakePct = Number.isFinite(brakePctRaw) ? Math.min(100, Math.max(0, Math.round(brakePctRaw))) : 100;
      actions.push({
        type: "brake_hold",
        duration_s: durationS,
        brake_pct: brakePct,
        ...(label ? { label } : {})
      });
      return;
    }
    if (record.type === "set_navigation_profile") {
      const profile = String(record.profile ?? "").trim().toLowerCase();
      if (profile !== "urban" && profile !== "rural") return;
      actions.push({
        type: "set_navigation_profile",
        profile,
        ...(label ? { label } : {})
      });
    }
  });
  return actions;
}

function cloneGoal(input: GoalInput): GoalInput {
  return parseGoal(input);
}

function stripGoalRole(input: GoalInput): GoalInput {
  const cloned = cloneGoal(input);
  const { role: _role, ...base } = cloned;
  return base;
}

function waypointLocalId(input: GoalInput): string {
  return parseGoal(input).localId!;
}

function uniqueWaypointIds(waypoints: GoalInput[]): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  waypoints.forEach((waypoint) => {
    const id = waypointLocalId(waypoint);
    if (seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  });
  return ids;
}

function sanitizeWaypointIndices(indices: unknown, max: number): number[] {
  if (!Array.isArray(indices)) return [];
  const sanitized = indices
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 0 && value < max);
  return Array.from(new Set(sanitized));
}

function buildPatrolMissionProfileRefs(
  queuedWaypoints: GoalInput[],
  profile: PatrolMissionProfile
): PatrolMissionProfileRefs {
  const normalizedProfile = reconcilePatrolMissionProfile(queuedWaypoints, profile);
  const queued = queuedWaypoints.map((waypoint) => parseGoal(waypoint));
  const queuedIds = queued.map((waypoint) => waypoint.localId!);
  const idToIndex = new Map<string, number>(queuedIds.map((id, index) => [id, index]));
  const homeWaypointIndex =
    normalizedProfile.homeWaypoint ? idToIndex.get(waypointLocalId(normalizedProfile.homeWaypoint)) ?? -1 : -1;
  const loopWaypointIndices = normalizedProfile.loopWaypoints
    .map((waypoint) => idToIndex.get(waypointLocalId(waypoint)))
    .filter((value): value is number => value !== undefined);
  const returnWaypointIndices = normalizedProfile.returnWaypoints
    .map((waypoint) => idToIndex.get(waypointLocalId(waypoint)))
    .filter((value): value is number => value !== undefined);
  const departWaypointIndices = normalizedProfile.departWaypoints
    .map((waypoint) => idToIndex.get(waypointLocalId(waypoint)))
    .filter((value): value is number => value !== undefined);
  const departEntryWaypointIndex =
    normalizedProfile.departEntryLoopIndex >= 0 &&
    normalizedProfile.departEntryLoopIndex < normalizedProfile.loopWaypoints.length
      ? idToIndex.get(waypointLocalId(normalizedProfile.loopWaypoints[normalizedProfile.departEntryLoopIndex]!)) ?? -1
      : -1;
  return {
    homeWaypointIndex,
    loopWaypointIndices,
    returnWaypointIndices,
    departWaypointIndices,
    departEntryWaypointIndex
  };
}

function patrolMissionProfileRefsToWire(refs: PatrolMissionProfileRefs): PatrolMissionProfileWireRefs {
  return {
    home_waypoint_index: refs.homeWaypointIndex,
    loop_waypoint_indices: [...refs.loopWaypointIndices],
    return_waypoint_indices: [...refs.returnWaypointIndices],
    depart_waypoint_indices: [...refs.departWaypointIndices],
    depart_entry_waypoint_index: refs.departEntryWaypointIndex
  };
}

function patrolMissionProfileRefsFromUnknown(raw: unknown): PatrolMissionProfileRefs | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  return {
    homeWaypointIndex: Number.isInteger(record.homeWaypointIndex)
      ? Number(record.homeWaypointIndex)
      : Number.isInteger(record.home_waypoint_index)
        ? Number(record.home_waypoint_index)
        : -1,
    loopWaypointIndices: Array.isArray(record.loopWaypointIndices)
      ? sanitizeWaypointIndices(record.loopWaypointIndices, Number.MAX_SAFE_INTEGER)
      : Array.isArray(record.loop_waypoint_indices)
        ? sanitizeWaypointIndices(record.loop_waypoint_indices, Number.MAX_SAFE_INTEGER)
        : [],
    returnWaypointIndices: Array.isArray(record.returnWaypointIndices)
      ? sanitizeWaypointIndices(record.returnWaypointIndices, Number.MAX_SAFE_INTEGER)
      : Array.isArray(record.return_waypoint_indices)
        ? sanitizeWaypointIndices(record.return_waypoint_indices, Number.MAX_SAFE_INTEGER)
        : [],
    departWaypointIndices: Array.isArray(record.departWaypointIndices)
      ? sanitizeWaypointIndices(record.departWaypointIndices, Number.MAX_SAFE_INTEGER)
      : Array.isArray(record.depart_waypoint_indices)
        ? sanitizeWaypointIndices(record.depart_waypoint_indices, Number.MAX_SAFE_INTEGER)
        : [],
    departEntryWaypointIndex: Number.isInteger(record.departEntryWaypointIndex)
      ? Number(record.departEntryWaypointIndex)
      : Number.isInteger(record.depart_entry_waypoint_index)
        ? Number(record.depart_entry_waypoint_index)
        : -1
  };
}

function createPatrolMissionProfileFromRefs(
  queuedWaypoints: GoalInput[],
  refs?: PatrolMissionProfileRefs | null
): PatrolMissionProfile {
  if (!refs) {
    return reconcilePatrolMissionProfile(queuedWaypoints, createDefaultPatrolMissionProfile());
  }
  const queued = queuedWaypoints.map((waypoint) => parseGoal(waypoint));
  const max = queued.length;
  const homeWaypointIndex = Number.isInteger(refs.homeWaypointIndex) ? refs.homeWaypointIndex : -1;
  const returnWaypointIndices = sanitizeWaypointIndices(refs.returnWaypointIndices, max);
  const returnIndexSet = new Set(returnWaypointIndices.filter((index) => index !== homeWaypointIndex));
  const departWaypointIndices = sanitizeWaypointIndices(refs.departWaypointIndices, max).filter(
    (index) => index !== homeWaypointIndex && !returnIndexSet.has(index)
  );
  const departIndexSet = new Set(departWaypointIndices);
  const loopWaypointIndices = sanitizeWaypointIndices(refs.loopWaypointIndices, max).filter(
    (index) => index !== homeWaypointIndex && !returnIndexSet.has(index) && !departIndexSet.has(index)
  );
  const departEntryWaypointIndex = Number.isInteger(refs.departEntryWaypointIndex)
    ? refs.departEntryWaypointIndex
    : -1;
  return reconcilePatrolMissionProfile(queued, {
    loopWaypoints: loopWaypointIndices.map((index) => stripGoalRole(queued[index]!)),
    homeWaypoint:
      homeWaypointIndex >= 0 && homeWaypointIndex < queued.length
        ? { ...stripGoalRole(queued[homeWaypointIndex]!), role: "home" as const }
        : null,
    returnWaypoints: returnWaypointIndices.map((index) => stripGoalRole(queued[index]!)),
    departWaypoints: departWaypointIndices.map((index) => stripGoalRole(queued[index]!)),
    departEntryLoopIndex: loopWaypointIndices.indexOf(departEntryWaypointIndex)
  });
}

function reconcilePatrolMissionProfile(
  queuedWaypoints: GoalInput[],
  profile: PatrolMissionProfile
): PatrolMissionProfile {
  const queueMap = new Map<string, GoalInput>();
  queuedWaypoints.forEach((waypoint) => {
    const parsed = parseGoal(waypoint);
    queueMap.set(parsed.localId!, parsed);
  });

  const queueHome = queuedWaypoints
    .map((waypoint) => parseGoal(waypoint))
    .find((waypoint) => waypoint.role === "home") ?? null;
  const homeId = queueHome?.localId ?? (profile.homeWaypoint ? waypointLocalId(profile.homeWaypoint) : "");
  const homeSource = homeId ? queueMap.get(homeId) ?? queueHome : queueHome;
  const homeWaypoint =
    homeSource
      ? ({ ...stripGoalRole(homeSource), role: "home" as const } satisfies GoalInput)
      : null;

  const returnIds = uniqueWaypointIds(profile.returnWaypoints).filter((id) => id !== homeId && queueMap.has(id));
  const returnIdSet = new Set(returnIds);

  const departIds = uniqueWaypointIds(profile.departWaypoints).filter(
    (id) => id !== homeId && !returnIdSet.has(id) && queueMap.has(id)
  );
  const departIdSet = new Set(departIds);

  const loopIds = uniqueWaypointIds(profile.loopWaypoints).filter(
    (id) => id !== homeId && !returnIdSet.has(id) && !departIdSet.has(id) && queueMap.has(id)
  );

  const entryLoopId =
    profile.departEntryLoopIndex >= 0 && profile.departEntryLoopIndex < profile.loopWaypoints.length
      ? waypointLocalId(profile.loopWaypoints[profile.departEntryLoopIndex]!)
      : "";
  const departEntryLoopIndex = entryLoopId ? loopIds.indexOf(entryLoopId) : -1;

  return {
    loopWaypoints: loopIds.map((id) => stripGoalRole(queueMap.get(id)!)),
    homeWaypoint,
    returnWaypoints: returnIds.map((id) => stripGoalRole(queueMap.get(id)!)),
    departWaypoints: departIds.map((id) => stripGoalRole(queueMap.get(id)!)),
    departEntryLoopIndex
  };
}

function parseStoredWaypoints(raw: string): {
  waypoints: GoalInput[];
  patrolMissionProfile: PatrolMissionProfile;
  loopRoute: boolean;
} {
  const parsed = JSON.parse(raw) as GoalInput[] | StoredRouteRecord;
  if (Array.isArray(parsed)) {
    const waypoints = parsed.map((entry) => parseGoal(entry)).slice(0, MAX_WAYPOINTS);
    return {
      waypoints,
      patrolMissionProfile: createPatrolMissionProfileFromRefs(waypoints),
      loopRoute: true
    };
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.waypoints)) {
    throw new Error("Invalid waypoint payload");
  }
  const waypoints = parsed.waypoints.map((entry) => parseGoal(entry)).slice(0, MAX_WAYPOINTS);
  return {
    waypoints,
    patrolMissionProfile: createPatrolMissionProfileFromRefs(
      waypoints,
      patrolMissionProfileRefsFromUnknown(parsed.patrolMissionProfileRefs)
    ),
    loopRoute: parsed.loopRoute !== false
  };
}

function readSavedRoutesMap(): Record<string, StoredRouteRecord> {
  const raw = getStorageAdapter().getItem(SAVED_ROUTES_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const routes: Record<string, StoredRouteRecord> = Object.create(null);
    for (const [name, value] of Object.entries(parsed)) {
      if (!name.trim()) continue;
      try {
        if (Array.isArray(value)) {
          routes[name] = {
            waypoints: value.map((entry) => parseGoal(entry as GoalInput)).slice(0, MAX_WAYPOINTS),
            loopRoute: true
          };
          continue;
        }
        if (!value || typeof value !== "object") continue;
        const record = value as StoredRouteRecord;
        if (!Array.isArray(record.waypoints)) continue;
        routes[name] = {
          waypoints: record.waypoints.map((entry) => parseGoal(entry)).slice(0, MAX_WAYPOINTS),
          loopRoute: record.loopRoute !== false,
          ...(record.patrolMissionProfileRefs
            ? { patrolMissionProfileRefs: patrolMissionProfileRefsFromUnknown(record.patrolMissionProfileRefs) }
            : {})
        };
      } catch {
        // Skip routes with corrupt waypoint payloads instead of failing the whole read.
      }
    }
    return routes;
  } catch {
    return {};
  }
}


function sortedRouteNames(routes: Record<string, StoredRouteRecord>): string[] {
  return Object.keys(routes).sort((a, b) => a.localeCompare(b));
}

function clonePatrolMissionProfile(profile: PatrolMissionProfile): PatrolMissionProfile {
  return {
    loopWaypoints: profile.loopWaypoints.map((waypoint) => cloneGoal(waypoint)),
    homeWaypoint: profile.homeWaypoint ? cloneGoal(profile.homeWaypoint) : null,
    returnWaypoints: profile.returnWaypoints.map((waypoint) => cloneGoal(waypoint)),
    departWaypoints: profile.departWaypoints.map((waypoint) => cloneGoal(waypoint)),
    departEntryLoopIndex: profile.departEntryLoopIndex
  };
}

interface RouteEditorSnapshot {
  waypoints: GoalInput[];
  patrolMissionProfile: PatrolMissionProfile;
  loopRoute: boolean;
}

function cloneRouteEditorSnapshot(snapshot: RouteEditorSnapshot): RouteEditorSnapshot {
  return {
    waypoints: snapshot.waypoints.map((waypoint) => cloneGoal(waypoint)),
    patrolMissionProfile: clonePatrolMissionProfile(snapshot.patrolMissionProfile),
    loopRoute: snapshot.loopRoute
  };
}

function routeEditorSnapshotKey(snapshot: RouteEditorSnapshot): string {
  return JSON.stringify({
    waypoints: snapshot.waypoints,
    patrolMissionProfileRefs: buildPatrolMissionProfileRefs(
      snapshot.waypoints,
      snapshot.patrolMissionProfile
    ),
    loopRoute: snapshot.loopRoute
  });
}

function sanitizeSelection(selection: number[], max: number): number[] {
  const next = selection
    .map((index) => Number(index))
    .filter((index) => Number.isInteger(index) && index >= 0 && index < max);
  return Array.from(new Set(next)).sort((a, b) => a - b);
}

function parseSnapshotStamp(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && Number.isFinite(Number(raw))) return Number(raw);
  if (typeof raw === "object" && raw !== null) {
    const sec = Number((raw as { sec?: unknown }).sec ?? 0);
    const nanosec = Number((raw as { nanosec?: unknown }).nanosec ?? 0);
    if (Number.isFinite(sec) && Number.isFinite(nanosec)) {
      return sec * 1000 + Math.floor(nanosec / 1_000_000);
    }
  }
  return Date.now();
}

function parseSnapshotLayers(raw: unknown): Record<string, boolean> {
  const record = asRecord(raw);
  if (!record) return {};
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, value === true])
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function extractMessageText(message: Record<string, unknown>): string {
  const direct = typeof message.message === "string" ? message.message.trim() : "";
  if (direct) return direct;
  const payload = asRecord(message.payload);
  const nested = payload && typeof payload.message === "string" ? payload.message.trim() : "";
  return nested || "";
}

function extractGoalActiveHint(message: Record<string, unknown>): boolean | undefined {
  for (const candidate of messageCandidates(message)) {
    if (candidate.goal_active === true) return true;
    if (candidate.goal_active === false) return false;
  }
  return undefined;
}

function normalizeRecordingError(response: Nav2IncomingMessage, fallback: string): string {
  const raw = String(response.error ?? (extractMessageText(response as Record<string, unknown>) || fallback)).trim();
  if (/unknown\s+op/i.test(raw)) {
    return "El backend conectado no soporta la operación de grabación de waypoints. Actualizá o levantá map_tools web_zone_server con soporte start_recording.";
  }
  return raw || fallback;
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

function createDefaultRouteMission(): RouteMissionStateData {
  return {
    active: false,
    paused: false,
    loop: false,
    lowBatteryActive: false,
    returnHomeRequested: false,
    returnHomeActive: false,
    returnHomeExitWaypointIndex: -1,
    returnHomePhase: "idle",
    homeAvailable: false,
    homeWaypoint: null,
    status: "idle",
    inputWaypointCount: 0,
    expandedWaypointCount: 0,
    currentStartIndex: 0,
    currentTargetIndex: 0,
    activeChunkSize: 0,
    legSpacingM: 0,
    chunkSpanM: 0,
    chunkMaxWaypoints: 0,
    blockedState: "",
    blockedReasonCode: "",
    blockedReasonText: "",
    blockedRetryAttempt: 0,
    blockedRetryMaxAttempts: 0,
    blockedWaitRemainingS: 0,
    actionActive: false,
    actionWaypointIndex: 0,
    actionType: "",
    actionRemainingS: 0,
    missionWaypoints: [],
    activeChunkWaypoints: []
  };
}

function createDefaultPatrolMissionProfile(): PatrolMissionProfile {
  return {
    loopWaypoints: [],
    homeWaypoint: null,
    returnWaypoints: [],
    departWaypoints: [],
    departEntryLoopIndex: -1
  };
}

function createDefaultPatrolMissionState(): PatrolMissionStateData {
  return {
    active: false,
    phase: "idle",
    lowBatteryActive: false,
    returnHomeRequested: false,
    returnHomeActive: false,
    returnExitLoopIndex: -1,
    departEntryLoopIndex: -1,
    homeAvailable: false,
    missionId: "",
    status: "idle",
    homeWaypoint: null,
    loopWaypoints: [],
    returnWaypoints: [],
    departWaypoints: [],
    activeChunkWaypoints: []
  };
}

function parseRouteWaypoint(input: unknown): RouteMissionWaypoint | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const lat = Number(value.lat ?? value.x);
  const lon = Number(value.lon ?? value.y);
  const yawDeg = Number(value.yaw_deg ?? value.yawDeg ?? 0);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(yawDeg)) {
    return null;
  }
  return {
    x: lat,
    y: lon,
    yawDeg,
    ...(value.role === "home" ? { role: "home" as const } : {}),
    ...(() => {
      const actions = parseWaypointActions(value.actions);
      return actions.length > 0 ? { actions } : {};
    })()
  };
}

// GetRouteMissionState and GetPatrolMissionState send parallel arrays.
// Reject a malformed segment as a unit so a missing coordinate cannot shift the target.
function missionPoints(source: Record<string, unknown>, prefix: string): RouteMissionWaypoint[] {
  const lats = source[prefix + "_lats"];
  const lons = source[prefix + "_lons"];
  const yaws = source[prefix + "_yaws_deg"];
  const flags = source.mission_key_flags;
  const indices = source.mission_input_indices;
  const roles = source.mission_waypoint_roles;
  const objects = source[prefix === "active" ? "active_chunk_waypoints" : prefix + "_waypoints"];
  const parallel = Array.isArray(lats) && Array.isArray(lons);
  if (parallel && lats.length !== lons.length) return [];
  const entries = parallel ? lats : Array.isArray(objects) ? objects : [];
  const points: RouteMissionWaypoint[] = [];
  for (let i = 0; i < entries.length; i++) {
    if (parallel && (!Number.isFinite(lats[i]) || !Number.isFinite(lons[i]))) return [];
    const point = parseRouteWaypoint(parallel ? {
      lat: lats[i], lon: lons[i], yaw_deg: Array.isArray(yaws) ? yaws[i] : undefined,
      role: prefix === "mission" && Array.isArray(roles) ? roles[i] : undefined
    } : entries[i]);
    if (!point || Math.abs(point.x) > 90 || Math.abs(point.y) > 180) return [];
    if (prefix === "mission") {
      if (Array.isArray(flags) && (flags[i] === false || flags[i] === 0)) point.inputIndex = -1;
      else if (Array.isArray(indices) && Number.isSafeInteger(indices[i])) point.inputIndex = indices[i];
    }
    points.push(point);
  }
  return points;
}

function hasExplicitYaw(input: GoalInput): input is GoalInput & { yawDeg: number } {
  return input.yawDeg !== undefined && input.yawDeg !== null && Number.isFinite(Number(input.yawDeg));
}

function goalToWireWaypoint(input: GoalInput): { lat: number; lon: number; yaw_deg?: number; actions?: WaypointAction[]; role?: WaypointRole } {
  const parsed = parseGoal(input);
  const waypoint: { lat: number; lon: number; yaw_deg?: number; actions?: WaypointAction[]; role?: WaypointRole } = {
    lat: parsed.x,
    lon: parsed.y
  };
  if (hasExplicitYaw(parsed)) {
    waypoint.yaw_deg = Number(parsed.yawDeg);
  }
  if (parsed.role === "home") {
    waypoint.role = "home";
    return waypoint;
  }
  if (parsed.actions && parsed.actions.length > 0) {
    waypoint.actions = parsed.actions.map((action) => ({ ...action }));
  }
  return waypoint;
}

function bearingYawDeg(from: GoalInput, to: GoalInput): number {
  const meanLatitudeRad = ((Number(from.x) + Number(to.x)) / 2) * Math.PI / 180;
  const east = (Number(to.y) - Number(from.y)) * Math.cos(meanLatitudeRad);
  const north = Number(to.x) - Number(from.x);
  if (Math.abs(east) < 1e-12 && Math.abs(north) < 1e-12) return 0;
  return Math.atan2(north, east) * 180 / Math.PI;
}

function missionWaypointsToWire(inputs: GoalInput[], _loop: boolean): ReturnType<typeof goalToWireWaypoint>[] {
  // Omit an automatic yaw. The route executor resolves it after converting
  // the entire mission to map coordinates and can distinguish it from an
  // orientation explicitly chosen by the operator at a finite chunk boundary.
  return inputs.map((input) => goalToWireWaypoint(input));
}

function goalToWireNavGoal(input: GoalInput): { lat: number; lon: number; yaw_deg?: number } {
  const waypoint = goalToWireWaypoint(input);
  const { actions: _actions, role: _role, ...withoutActions } = waypoint;
  return withoutActions;
}

function normalizeReturnHomePhase(raw: unknown): ReturnHomePhase | null {
  const text = String(raw ?? "").trim().toLowerCase();
  if (
    text === "idle" ||
    text === "requested" ||
    text === "waiting_exit" ||
    text === "active" ||
    text === "completed" ||
    text === "unavailable"
  ) {
    return text;
  }
  return null;
}

function inferReturnHomePhase(
  candidate: Record<string, unknown>,
  status: string,
  returnHomeRequested: boolean,
  returnHomeActive: boolean
): ReturnHomePhase {
  const explicit = normalizeReturnHomePhase(candidate.return_home_phase ?? candidate.returnHomePhase);
  if (explicit) return explicit;
  const normalizedStatus = status.trim().toLowerCase();
  if (returnHomeActive) return "active";
  if (returnHomeRequested) {
    if (normalizedStatus.includes("waiting for exit waypoint")) return "waiting_exit";
    return "requested";
  }
  if (normalizedStatus.includes("return home completed")) return "completed";
  if (normalizedStatus.includes("return home unavailable")) return "unavailable";
  return "idle";
}

function parseRouteMissionState(message: Record<string, unknown>): RouteMissionStateData | null {
  const candidate = messageCandidates(message)
    .map((entry) => asRecord(entry.route_mission))
    .find((entry): entry is Record<string, unknown> => entry !== null);
  if (!candidate) return null;

  const missionWaypoints = missionPoints(candidate, "mission");
  const activeChunkWaypoints = missionPoints(candidate, "active");
  const status = String(candidate.status ?? "idle");
  const returnHomeRequested =
    candidate.return_home_requested === true || candidate.returnHomeRequested === true;
  const returnHomeActive =
    candidate.return_home_active === true || candidate.returnHomeActive === true;
  const returnHomeExitWaypointIndexRaw = Number(
    candidate.return_home_exit_waypoint_index ?? candidate.returnHomeExitWaypointIndex ?? -1
  );
  const returnHomeExitWaypointIndex = Number.isFinite(returnHomeExitWaypointIndexRaw)
    ? Math.trunc(returnHomeExitWaypointIndexRaw)
    : -1;

  const blockedState = String(candidate.blocked_state ?? candidate.blockedState ?? "");

  return {
    preparationId: Number(candidate.preparation_id) || undefined,
    preparationRejection: typeof candidate.preparation_rejection === "string" ? candidate.preparation_rejection : undefined,
    active: candidate.active === true,
    paused: candidate.paused === true,
    loop: candidate.loop === true,
    lowBatteryActive: candidate.low_battery_active === true || candidate.lowBatteryActive === true,
    returnHomeRequested,
    returnHomeActive,
    returnHomeExitWaypointIndex,
    returnHomePhase: inferReturnHomePhase(
      candidate,
      status,
      returnHomeRequested,
      returnHomeActive
    ),
    homeAvailable: candidate.home_available === true || candidate.homeAvailable === true,
    homeWaypoint: parseRouteWaypoint(candidate.home_waypoint ?? {
      lat: candidate.home_lat,
      lon: candidate.home_lon,
      yaw_deg: candidate.home_yaw_deg,
      role: candidate.home_available === true || candidate.homeAvailable === true ? "home" : undefined
    }),
    status,
    inputWaypointCount: Number(candidate.input_waypoint_count ?? 0) || 0,
    expandedWaypointCount: Number(candidate.expanded_waypoint_count ?? 0) || 0,
    currentStartIndex: Number(candidate.current_start_index ?? 0) || 0,
    currentTargetIndex: Number(candidate.current_target_index ?? candidate.current_start_index ?? 0) || 0,
    activeChunkSize: Number(candidate.active_chunk_size ?? activeChunkWaypoints.length) || 0,
    legSpacingM: Number(candidate.leg_spacing_m ?? 0) || 0,
    chunkSpanM: Number(candidate.chunk_span_m ?? 0) || 0,
    chunkMaxWaypoints: Number(candidate.chunk_max_waypoints ?? 0) || 0,
    blockedState: blockedState === "CLEAR" ? "" : blockedState,
    blockedReasonCode: String(candidate.blocked_reason_code ?? candidate.blockedReasonCode ?? ""),
    blockedReasonText: String(candidate.blocked_reason_text ?? candidate.blockedReasonText ?? ""),
    blockedRetryAttempt: Number(candidate.blocked_retry_attempt ?? candidate.blockedRetryAttempt ?? 0) || 0,
    blockedRetryMaxAttempts:
      Number(candidate.blocked_retry_max_attempts ?? candidate.blockedRetryMaxAttempts ?? 0) || 0,
    blockedWaitRemainingS: Number(candidate.blocked_wait_remaining_s ?? candidate.blockedWaitRemainingS ?? 0) || 0,
    actionActive: candidate.action_active === true || candidate.actionActive === true,
    actionWaypointIndex: Number(candidate.action_waypoint_index ?? candidate.actionWaypointIndex ?? 0) || 0,
    actionType: String(candidate.action_type ?? candidate.actionType ?? ""),
    actionRemainingS: Number(candidate.action_remaining_s ?? candidate.actionRemainingS ?? 0) || 0,
    missionWaypoints,
    activeChunkWaypoints
  };
}

function parsePatrolMissionState(message: Record<string, unknown>): PatrolMissionStateData | null {
  const candidate = messageCandidates(message)
    .map((entry) => asRecord(entry.patrol_mission))
    .find((entry): entry is Record<string, unknown> => entry !== null);
  if (!candidate || candidate.available === false) return null;

  return {
    preparationId: Number(candidate.preparation_id) || undefined,
    error: String(candidate.error ?? ""),
    preparationStatus: String(candidate.preparation_status ?? ""),
    preparationRejection: String(candidate.preparation_rejection ?? ""),
    active: candidate.active === true,
    phase: String(candidate.phase ?? "idle"),
    lowBatteryActive: candidate.low_battery_active === true || candidate.lowBatteryActive === true,
    returnHomeRequested:
      candidate.return_home_requested === true || candidate.returnHomeRequested === true,
    returnHomeActive:
      candidate.return_home_active === true || candidate.returnHomeActive === true,
    returnExitLoopIndex: Number(candidate.return_exit_loop_index ?? candidate.returnExitLoopIndex ?? -1) || -1,
    departEntryLoopIndex:
      Number(candidate.depart_entry_loop_index ?? candidate.departEntryLoopIndex ?? -1) || -1,
    homeAvailable: candidate.home_available === true || candidate.homeAvailable === true,
    missionId: String(candidate.mission_id ?? candidate.missionId ?? ""),
    status: String(candidate.status ?? "idle"),
    homeWaypoint: parseRouteWaypoint(candidate.home_waypoint),
    loopWaypoints: missionPoints(candidate, "loop"),
    returnWaypoints: missionPoints(candidate, "return"),
    departWaypoints: missionPoints(candidate, "depart"),
    activeChunkWaypoints: missionPoints(candidate, "active")
  };
}

function isLegacyLockAliasMessage(message: Record<string, unknown>): boolean {
  if (String(message.op ?? "") !== "ack") return false;
  const request = String(message.request ?? "").trim();
  return request === "set_control_lock" || request === "control_heartbeat";
}

function extractControlLockData(message: Record<string, unknown>): { locked?: boolean; reason?: string } {
  const allowLegacyAlias = isLegacyLockAliasMessage(message);
  for (const candidate of messageCandidates(message)) {
    const lockedValue =
      typeof candidate.control_locked === "boolean"
        ? candidate.control_locked
        : allowLegacyAlias && typeof candidate.locked === "boolean"
          ? candidate.locked
          : undefined;
    const reasonValue =
      typeof candidate.control_lock_reason === "string"
        ? candidate.control_lock_reason
        : allowLegacyAlias && typeof candidate.lock_reason === "string"
          ? candidate.lock_reason
          : undefined;
    const hasLocked = typeof lockedValue === "boolean";
    const hasReason = typeof reasonValue === "string";
    if (!hasLocked && !hasReason) continue;
    return {
      locked: hasLocked ? lockedValue === true : undefined,
      reason: hasReason ? String(reasonValue ?? "") : undefined
    };
  }
  return {};
}

function extractControlLockFromNavEvent(message: Record<string, unknown>): { locked?: boolean; reason?: string } {
  const event = asRecord(message.event);
  if (!event) return {};
  const code = String(event.code ?? "").trim();
  if (!code) return {};
  const details = asRecord(event.details);
  const detailReason = details && details.reason != null ? String(details.reason ?? "").trim() : "";

  if (code === "CONTROL_LOCK_RELEASED") {
    return {
      locked: false,
      reason: detailReason
    };
  }
  if (code === "CONTROL_LOCK_ENGAGED") {
    return {
      locked: true,
      reason: detailReason || "UI_LOCK_REQUEST"
    };
  }
  if (code === "UI_HEARTBEAT_TIMEOUT") {
    return {
      locked: true,
      reason: detailReason || "UI_HEARTBEAT_TIMEOUT"
    };
  }
  return {};
}

function extractRecordingCount(message: Record<string, unknown>): number | null {
  for (const candidate of messageCandidates(message)) {
    if (!Object.prototype.hasOwnProperty.call(candidate, "recording_count")) continue;
    const count = Number(candidate.recording_count);
    if (Number.isFinite(count)) {
      return Math.max(0, Math.trunc(count));
    }
  }

  const isRecordingCountMessage = String(message.op ?? "").trim() === "recording_count";
  if (!isRecordingCountMessage) return null;
  const payload = asRecord(message.payload);
  const count = Number(message.count ?? payload?.count);
  if (!Number.isFinite(count)) return null;
  return Math.max(0, Math.trunc(count));
}

function parsePatrolLoopUpdate(raw: Record<string, unknown> | null): Partial<PatrolLoopState> | null {
  if (!raw) return null;
  const update: Partial<PatrolLoopState> = {};
  let hasValue = false;

  if (typeof raw.active === "boolean") {
    update.active = raw.active === true;
    hasValue = true;
  }

  if (Object.prototype.hasOwnProperty.call(raw, "current_wp") || Object.prototype.hasOwnProperty.call(raw, "currentWaypoint")) {
    const currentWaypoint = Number(raw.current_wp ?? raw.currentWaypoint);
    if (Number.isFinite(currentWaypoint)) {
      update.currentWaypoint = Math.trunc(currentWaypoint);
      hasValue = true;
    }
  }

  if (Object.prototype.hasOwnProperty.call(raw, "total_wp") || Object.prototype.hasOwnProperty.call(raw, "totalWaypoints")) {
    const totalWaypoints = Number(raw.total_wp ?? raw.totalWaypoints);
    if (Number.isFinite(totalWaypoints)) {
      update.totalWaypoints = Math.max(0, Math.trunc(totalWaypoints));
      hasValue = true;
    }
  }

  if (Object.prototype.hasOwnProperty.call(raw, "label")) {
    update.label = String(raw.label ?? "");
    hasValue = true;
  }

  return hasValue ? update : null;
}

function extractPatrolLoopUpdate(message: Record<string, unknown>): Partial<PatrolLoopState> | null {
  const directPatrolStatus = parsePatrolLoopUpdate(asRecord(message.patrol_status));
  if (directPatrolStatus) return directPatrolStatus;

  for (const candidate of messageCandidates(message)) {
    const nested = parsePatrolLoopUpdate(asRecord(candidate.patrol_status));
    if (nested) return nested;
  }

  if (String(message.op ?? "").trim() !== "patrol_status") return null;
  return parsePatrolLoopUpdate(message) ?? parsePatrolLoopUpdate(asRecord(message.payload));
}

export class NavigationService {
  private readonly listeners = new Set<NavigationListener>();
  private readonly routeUndoStack: RouteEditorSnapshot[] = [];
  private readonly routeRedoStack: RouteEditorSnapshot[] = [];
  private routeCatalog: Array<{ id: string; name: string; revision: number }> = [];
  private loadedRobotRoute: { id: string; name: string; revision: number } | null = null;
  private routeConnectionKey = "";
  private routeEpoch = 0;
  private routeRefreshSequence = 0;
  private routeDraftGeneration = 0;
  private routeRequests = 0;
  private savedRouteSnapshotKey: string | null = null;
  private remoteStopRequestId = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatCount = 0;
  private missionRefreshPending = false;
  private manualJoystick: { throttle: number; steering: number; uartProfile?: "legacy-uart" } | null = null;
  private manualLoopTimer: ReturnType<typeof setInterval> | null = null;
  private manualLoopIntervalMs: number;
  private manualLinearMin = DEFAULT_MANUAL_LINEAR_MIN;
  private manualLinearMax = DEFAULT_MANUAL_LINEAR_MAX;
  private manualSteeringAngleMinDeg = DEFAULT_MANUAL_STEERING_ANGLE_MIN_DEG;
  private manualSteeringAngleMaxDeg = DEFAULT_MANUAL_STEERING_ANGLE_MAX_DEG;
  private state: NavigationState = {
    waypoints: [],
    routeEditor: {
      activeRouteName: null,
      dirty: false,
      canUndo: false,
      canRedo: false,
      insertionAfterIndex: null,
      insertionSegment: null,
      insertionSegmentIndex: null
    },
    patrolMissionProfile: createDefaultPatrolMissionProfile(),
    patrolMission: createDefaultPatrolMissionState(),
    selectedWaypointIndexes: [],
    waypointSelectionMode: false,
    navigationStartProfile: "urban",
    loopRoute: true,
    routeMission: createDefaultRouteMission(),
    goalMode: false,
    manualMode: false,
    manualDisablePending: false,
    manualLinearSpeed: DEFAULT_MANUAL_LINEAR_SPEED,
    manualWaypointDirection: false,
    manualSteeringAngleDeg: DEFAULT_MANUAL_STEERING_ANGLE_DEG,
    manualLinearMin: DEFAULT_MANUAL_LINEAR_MIN,
    manualLinearMax: DEFAULT_MANUAL_LINEAR_MAX,
    manualSteeringAngleMinDeg: DEFAULT_MANUAL_STEERING_ANGLE_MIN_DEG,
    manualSteeringAngleMaxDeg: DEFAULT_MANUAL_STEERING_ANGLE_MAX_DEG,
    manualCommand: {
      linearX: 0,
      angularZ: 0
    },
    manualKeys: {
      w: false,
      a: false,
      s: false,
      d: false
    },
    manualBrakeHeld: false,
    cameraStreamConnected: false,
    controlLocked: true,
    remoteStopEnabled: false,
    remoteStopStatus: "idle",
    controlLockReason: "locked",
    unlockGraceUntilMs: 0,
    recording: {
      active: false,
      count: 0,
      lastMessage: ""
    },
    patrolLoop: {
      active: false,
      currentWaypoint: -1,
      totalWaypoints: 0,
      label: ""
    },
    lastStatus: "No active goal",
    lastSnapshot: null,
    savedRouteNames: [],
    routeLibrary: { connected: false, busy: false, error: "", conflict: false }
  };

  constructor(private readonly robotDispatcher: RobotDispatcher, manualDefaults?: Partial<NavigationManualDefaults>, private readonly operatorUser = false) {
    const linearRange = normalizeRange(
      manualDefaults?.linearMin,
      manualDefaults?.linearMax,
      DEFAULT_MANUAL_LINEAR_MIN,
      DEFAULT_MANUAL_LINEAR_MAX
    );
    const steeringAngleRange = normalizeRange(
      manualDefaults?.steeringAngleMinDeg,
      manualDefaults?.steeringAngleMaxDeg,
      DEFAULT_MANUAL_STEERING_ANGLE_MIN_DEG,
      DEFAULT_MANUAL_STEERING_ANGLE_MAX_DEG
    );
    this.manualLinearMin = linearRange.min;
    this.manualLinearMax = linearRange.max;
    this.manualSteeringAngleMinDeg = steeringAngleRange.min;
    this.manualSteeringAngleMaxDeg = steeringAngleRange.max;
    const safeLinearSpeed = clampInRange(
      manualDefaults?.linearSpeed,
      DEFAULT_MANUAL_LINEAR_SPEED,
      this.manualLinearMin,
      this.manualLinearMax
    );
    const safeSteeringAngleDeg = clampInRange(
      manualDefaults?.steeringAngleDeg,
      DEFAULT_MANUAL_STEERING_ANGLE_DEG,
      this.manualSteeringAngleMinDeg,
      this.manualSteeringAngleMaxDeg
    );
    this.manualLoopIntervalMs = clampManualLoopIntervalMs(manualDefaults?.loopIntervalMs);

    this.state = {
      ...this.state,
      manualLinearSpeed: this.operatorUser ? operatorLinearSpeed(safeLinearSpeed) : safeLinearSpeed,
      manualSteeringAngleDeg: safeSteeringAngleDeg,
      manualLinearMin: this.manualLinearMin,
      manualLinearMax: this.manualLinearMax,
      manualSteeringAngleMinDeg: this.manualSteeringAngleMinDeg,
      manualSteeringAngleMaxDeg: this.manualSteeringAngleMaxDeg,
      savedRouteNames: []
    };
    this.savedRouteSnapshotKey = this.currentRouteSnapshotKey();

    this.robotDispatcher.subscribeRoutesChanged?.(() => {
      void this.refreshSavedRoutes().catch(() => undefined);
    });
    this.startControlHeartbeat();

    const dispatcher = this.robotDispatcher as unknown as {
      subscribeState?: (callback: (message: Record<string, unknown>) => void) => () => void;
      subscribeNavTelemetry?: (callback: (message: Record<string, unknown>) => void) => () => void;
      subscribeAck?: (callback: (message: Record<string, unknown>) => void) => () => void;
      subscribeNavEvent?: (callback: (message: Record<string, unknown>) => void) => () => void;
      subscribeRecordingCount?: (callback: (message: Record<string, unknown>) => void) => () => void;
      subscribePatrolStatus?: (callback: (message: Record<string, unknown>) => void) => () => void;
    };
    dispatcher.subscribeState?.((message) => {
      this.applyLocalization(message.gnss_guard);
      this.setRemoteStopEnabled(message.remote_stop_enabled === true);
      const link = message.remote_link_status;
      const remoteLinkStatus = link === "paused" || link === "resume_available" || link === "resuming"
        ? link : undefined;
      if (remoteLinkStatus !== this.state.remoteLinkStatus) {
        this.state = { ...this.state, remoteLinkStatus };
        this.emit();
      }
      const status = message.remote_stop_status;
      if (this.state.remoteStopEnabled && this.state.remoteStopStatus !== "pending"
          && this.state.remoteStopStatus !== "rearming"
          && (status === "idle" || status === "stopping" || status === "braking" || status === "stopped"
            || status === "unknown" || status === "rearm_available" || status === "cancel_failed")
          && this.state.remoteStopStatus !== status) {
        this.state = { ...this.state, remoteStopStatus: status };
        this.emit();
      }
      this.applyControlLockPayload(message);
      this.applyManualControlPayload(message);
      this.applyRecordingCountPayload(message);
      this.applyPatrolLoopPayload(message);
      this.applyRouteMissionPayload(message);
      this.applyPatrolMissionPayload(message);
    });
    dispatcher.subscribeNavTelemetry?.((message) => {
      if ("gnss_guard" in message) this.applyLocalization(message.gnss_guard);
      this.applyControlLockPayload(message);
      this.applyManualControlPayload(message);
      this.applyRouteMissionPayload(message);
      this.applyPatrolMissionPayload(message);
    });
    dispatcher.subscribeAck?.((message) => {
      const request = String(message.request ?? "").trim();
      const isSetControlLockAck = String(message.op ?? "") === "ack" && request === "set_control_lock";
      this.applyControlLockPayload(message, {
        overrideGrace: isSetControlLockAck,
        startUnlockGrace: isSetControlLockAck
      });
      this.applyManualControlPayload(message);
      this.applyRouteMissionPayload(message);
      this.applyPatrolMissionPayload(message);
    });
    dispatcher.subscribeNavEvent?.((message) => {
      const fromEvent = extractControlLockFromNavEvent(message);
      this.applyControlLockUpdate(fromEvent);
      this.applyRoutePreparationEvent(message);
    });
    dispatcher.subscribeRecordingCount?.((message) => {
      this.applyRecordingCountPayload(message);
    });
    dispatcher.subscribePatrolStatus?.((message) => {
      this.applyPatrolLoopPayload(message);
    });
  }

  private currentRouteSnapshot(): RouteEditorSnapshot {
    return {
      waypoints: this.state.waypoints.map((waypoint) => cloneGoal(waypoint)),
      patrolMissionProfile: clonePatrolMissionProfile(this.state.patrolMissionProfile),
      loopRoute: this.state.loopRoute
    };
  }

  private currentRouteSnapshotKey(): string {
    return routeEditorSnapshotKey(this.currentRouteSnapshot());
  }

  private updateRouteEditorState(): void {
    const dirty = this.savedRouteSnapshotKey !== this.currentRouteSnapshotKey();
    this.state = {
      ...this.state,
      routeEditor: {
        ...this.state.routeEditor,
        dirty,
        canUndo: this.routeUndoStack.length > 0,
        canRedo: this.routeRedoStack.length > 0
      }
    };
  }

  private commitRouteEdit(mutator: () => void): boolean {
    const before = this.currentRouteSnapshot();
    mutator();
    const after = this.currentRouteSnapshot();
    if (routeEditorSnapshotKey(before) === routeEditorSnapshotKey(after)) return false;
    this.routeUndoStack.push(cloneRouteEditorSnapshot(before));
    if (this.routeUndoStack.length > 100) this.routeUndoStack.shift();
    this.routeRedoStack.length = 0;
    this.updateRouteEditorState();
    return true;
  }

  private setRouteBaseline(activeRouteName: string | null): void {
    this.routeDraftGeneration += 1;
    if (activeRouteName === null) this.loadedRobotRoute = null;
    this.savedRouteSnapshotKey = this.currentRouteSnapshotKey();
    this.routeUndoStack.length = 0;
    this.routeRedoStack.length = 0;
    this.state = {
      ...this.state,
      routeEditor: {
        activeRouteName,
        dirty: false,
        canUndo: false,
        canRedo: false,
        insertionAfterIndex: null,
        insertionSegment: null,
        insertionSegmentIndex: null
      }
    };
  }

  private restoreRouteSnapshot(snapshot: RouteEditorSnapshot): void {
    const waypoints = snapshot.waypoints.map((waypoint) => cloneGoal(waypoint));
    this.state = {
      ...this.state,
      waypoints,
      patrolMissionProfile: reconcilePatrolMissionProfile(
        waypoints,
        clonePatrolMissionProfile(snapshot.patrolMissionProfile)
      ),
      loopRoute: snapshot.loopRoute,
      selectedWaypointIndexes: sanitizeSelection(this.state.selectedWaypointIndexes, waypoints.length)
    };
  }

  undoRouteEdit(): boolean {
    const previous = this.routeUndoStack.pop();
    if (!previous) return false;
    this.routeRedoStack.push(cloneRouteEditorSnapshot(this.currentRouteSnapshot()));
    this.restoreRouteSnapshot(previous);
    this.updateRouteEditorState();
    this.state = { ...this.state, lastStatus: "Route edit undone" };
    this.emit();
    return true;
  }

  redoRouteEdit(): boolean {
    const next = this.routeRedoStack.pop();
    if (!next) return false;
    this.routeUndoStack.push(cloneRouteEditorSnapshot(this.currentRouteSnapshot()));
    this.restoreRouteSnapshot(next);
    this.updateRouteEditorState();
    this.state = { ...this.state, lastStatus: "Route edit redone" };
    this.emit();
    return true;
  }

  getState(): NavigationState {
    return {
      ...this.state,
      waypoints: this.state.waypoints.map((waypoint) => cloneGoal(waypoint)),
      routeEditor: { ...this.state.routeEditor },
      routeLibrary: { ...this.state.routeLibrary },
      patrolMissionProfile: {
        loopWaypoints: this.state.patrolMissionProfile.loopWaypoints.map((waypoint) => cloneGoal(waypoint)),
        homeWaypoint: this.state.patrolMissionProfile.homeWaypoint ? cloneGoal(this.state.patrolMissionProfile.homeWaypoint) : null,
        returnWaypoints: this.state.patrolMissionProfile.returnWaypoints.map((waypoint) => cloneGoal(waypoint)),
        departWaypoints: this.state.patrolMissionProfile.departWaypoints.map((waypoint) => cloneGoal(waypoint)),
        departEntryLoopIndex: this.state.patrolMissionProfile.departEntryLoopIndex
      },
      patrolMission: {
        ...this.state.patrolMission,
        homeWaypoint: this.state.patrolMission.homeWaypoint ? cloneGoal(this.state.patrolMission.homeWaypoint) : null,
        loopWaypoints: this.state.patrolMission.loopWaypoints.map((waypoint) => cloneGoal(waypoint)),
        returnWaypoints: this.state.patrolMission.returnWaypoints.map((waypoint) => cloneGoal(waypoint)),
        departWaypoints: this.state.patrolMission.departWaypoints.map((waypoint) => cloneGoal(waypoint)),
        activeChunkWaypoints: this.state.patrolMission.activeChunkWaypoints.map((waypoint) => cloneGoal(waypoint))
      },
      routeMission: {
        ...this.state.routeMission,
        missionWaypoints: this.state.routeMission.missionWaypoints.map(point => ({
          ...point, actions: point.actions?.map(action => ({ ...action }))
        })),
        activeChunkWaypoints: this.state.routeMission.activeChunkWaypoints.map((waypoint) => cloneGoal(waypoint))
      },
      selectedWaypointIndexes: [...this.state.selectedWaypointIndexes],
      manualCommand: { ...this.state.manualCommand },
      manualKeys: { ...this.state.manualKeys },
      recording: { ...this.state.recording },
      patrolLoop: { ...this.state.patrolLoop },
      lastSnapshot: this.state.lastSnapshot
        ? { ...this.state.lastSnapshot, layers: { ...this.state.lastSnapshot.layers } }
        : null,
      savedRouteNames: [...this.state.savedRouteNames]
    };
  }

  subscribe(listener: NavigationListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  setLoopRoute(enabled: boolean): void {
    this.commitRouteEdit(() => {
      this.state = {
        ...this.state,
        loopRoute: Boolean(enabled)
      };
    });
    this.emit();
  }

  async toggleGoalMode(): Promise<boolean> {
    const next = !this.state.goalMode;
    await this.setGoalMode(next, !this.state.routeLibrary.connected);
    return next;
  }

  async setGoalMode(enabled: boolean, offlineDraft = false): Promise<void> {
    const localDraft = offlineDraft && !this.state.routeLibrary.connected;
    if (enabled && this.state.controlLocked && !localDraft) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (enabled && (!localDraft || this.state.manualMode || this.state.manualEnablePending)) {
      await this.releaseManualForMission();
    }
    this.state = {
      ...this.state,
      goalMode: enabled,
      manualMode: enabled ? false : this.state.manualMode,
      manualWaypointDirection: enabled,
      lastStatus: enabled ? "Goal mode ON" : "Goal mode OFF"
    };
    if (enabled) {
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
    }
    this.emit();
  }

  beginWaypointInsertion(
    afterIndex: number,
    segmentOptions?: { segment: PatrolRouteSegment; segmentIndex: number },
    offlineDraft = false
  ): void {
    const target = Math.trunc(Number(afterIndex));
    if (target < -1 || target >= this.state.waypoints.length) {
      throw new Error("Waypoint insertion position is unavailable");
    }
    if (this.state.controlLocked && !(offlineDraft && !this.state.routeLibrary.connected)) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (this.state.manualMode || this.state.manualEnablePending || this.state.manualDisablePending) {
      throw new Error("Desactivá el mando antes de editar la ruta");
    }
    const anchor = target >= 0 ? this.state.waypoints[target] : null;
    const anchorId = anchor ? waypointLocalId(anchor) : "";
    const segmentCandidates: Array<{ segment: PatrolRouteSegment; index: number }> = [
      { segment: "loop", index: this.state.patrolMissionProfile.loopWaypoints.findIndex((waypoint) => waypointLocalId(waypoint) === anchorId) },
      { segment: "return", index: this.state.patrolMissionProfile.returnWaypoints.findIndex((waypoint) => waypointLocalId(waypoint) === anchorId) },
      { segment: "depart", index: this.state.patrolMissionProfile.departWaypoints.findIndex((waypoint) => waypointLocalId(waypoint) === anchorId) }
    ];
    const segmentMatch = segmentOptions
      ? { segment: segmentOptions.segment, index: Math.max(0, Math.min(
        this.state.patrolMissionProfile[`${segmentOptions.segment}Waypoints`].length,
        Math.trunc(Number(segmentOptions.segmentIndex))
      )) - 1 }
      : segmentCandidates.find((candidate) => candidate.index >= 0) ?? null;
    const segmentPoints = segmentMatch
      ? this.state.patrolMissionProfile[`${segmentMatch.segment}Waypoints`]
      : [];
    const segmentBefore = segmentMatch ? segmentPoints[segmentMatch.index] : undefined;
    const segmentAfter = segmentMatch
      ? segmentPoints[segmentMatch.index + 1] ?? (segmentMatch.segment === "loop" ? segmentPoints[0] : undefined)
      : undefined;
    const routeIndexFor = (waypoint: GoalInput | undefined): number =>
      waypoint ? this.state.waypoints.findIndex((entry) => waypointLocalId(entry) === waypointLocalId(waypoint)) : -1;
    const beforeIndex = routeIndexFor(segmentBefore);
    const afterSegmentIndex = routeIndexFor(segmentAfter);
    this.state = {
      ...this.state,
      selectedWaypointIndexes: segmentMatch
        ? [...new Set([beforeIndex, afterSegmentIndex].filter((index) => index >= 0))]
        : target >= 0
          ? [target, ...(target + 1 < this.state.waypoints.length ? [target + 1] : [])]
          : [],
      goalMode: true,
      manualMode: false,
      manualWaypointDirection: true,
      routeEditor: {
        ...this.state.routeEditor,
        insertionAfterIndex: target,
        insertionSegment: segmentMatch?.segment ?? null,
        insertionSegmentIndex: segmentMatch ? segmentMatch.index + 1 : null
      },
      lastStatus: target < 0 ? "Insert waypoint at route start" : `Insert waypoint after ${target + 1}`
    };
    this.emit();
  }

  cancelWaypointInsertion(): void {
    if (this.state.routeEditor.insertionAfterIndex === null) return;
    this.state = {
      ...this.state,
      routeEditor: {
        ...this.state.routeEditor,
        insertionAfterIndex: null,
        insertionSegment: null,
        insertionSegmentIndex: null
      },
      lastStatus: "Waypoint insertion cancelled"
    };
    this.emit();
  }

  queueWaypoint(input: GoalInput): void {
    const parsed = parseGoal(input);
    this.commitRouteEdit(() => {
      const waypoints = [...this.state.waypoints, parsed].slice(-MAX_WAYPOINTS);
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(waypoints, this.state.patrolMissionProfile),
        selectedWaypointIndexes: [],
        lastStatus: "Waypoint added"
      };
    });
    if (this.state.routeEditor.insertionAfterIndex !== null) {
      this.state = {
        ...this.state,
        routeEditor: {
          ...this.state.routeEditor,
          insertionAfterIndex: null,
          insertionSegment: null,
          insertionSegmentIndex: null
        }
      };
    }
    this.emit();
  }

  insertWaypoint(
    index: number,
    input: GoalInput,
    options?: { segment?: PatrolRouteSegment; segmentIndex?: number }
  ): number {
    if (this.state.waypoints.length >= MAX_WAYPOINTS) {
      throw new Error(`Maximum of ${MAX_WAYPOINTS} waypoints reached`);
    }
    const insertionIndex = Math.min(
      this.state.waypoints.length,
      Math.max(0, Math.trunc(Number(index)))
    );
    const parsed = parseGoal(input);
    let insertedIndex = insertionIndex;
    this.commitRouteEdit(() => {
      const waypoints = [
        ...this.state.waypoints.slice(0, insertionIndex),
        parsed,
        ...this.state.waypoints.slice(insertionIndex)
      ];
      let patrolMissionProfile = this.state.patrolMissionProfile;
      if (options?.segment) {
        const segmentWaypoints = [...patrolMissionProfile[`${options.segment}Waypoints`]];
        const segmentIndex = Math.min(
          segmentWaypoints.length,
          Math.max(0, Math.trunc(Number(options.segmentIndex ?? segmentWaypoints.length)))
        );
        segmentWaypoints.splice(segmentIndex, 0, stripGoalRole(parsed));
        patrolMissionProfile = reconcilePatrolMissionProfile(waypoints, {
          ...patrolMissionProfile,
          [`${options.segment}Waypoints`]: segmentWaypoints
        } as PatrolMissionProfile);
      }
      patrolMissionProfile = reconcilePatrolMissionProfile(waypoints, patrolMissionProfile);
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile,
        selectedWaypointIndexes: [insertionIndex],
        lastStatus: `Waypoint inserted at ${insertionIndex + 1}`
      };
      insertedIndex = insertionIndex;
    });
    if (this.state.routeEditor.insertionAfterIndex !== null) {
      this.state = {
        ...this.state,
        routeEditor: {
          ...this.state.routeEditor,
          insertionAfterIndex: null,
          insertionSegment: null,
          insertionSegmentIndex: null
        }
      };
    }
    this.emit();
    return insertedIndex;
  }

  reorderWaypoint(fromIndex: number, toIndex: number): boolean {
    const from = Math.trunc(Number(fromIndex));
    if (from < 0 || from >= this.state.waypoints.length) return false;
    const to = Math.min(this.state.waypoints.length - 1, Math.max(0, Math.trunc(Number(toIndex))));
    if (from === to) return false;
    this.commitRouteEdit(() => {
      const waypoints = this.state.waypoints.map((waypoint) => cloneGoal(waypoint));
      const [moved] = waypoints.splice(from, 1);
      if (!moved) return;
      waypoints.splice(to, 0, moved);
      const selected = this.state.selectedWaypointIndexes.map((index) => {
        if (index === from) return to;
        if (from < to && index > from && index <= to) return index - 1;
        if (to < from && index >= to && index < from) return index + 1;
        return index;
      });
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(waypoints, this.state.patrolMissionProfile),
        selectedWaypointIndexes: sanitizeSelection(selected, waypoints.length),
        lastStatus: `Waypoint moved to ${to + 1}`
      };
    });
    this.emit();
    return true;
  }

  reorderPatrolSegment(segment: PatrolRouteSegment, fromIndex: number, toIndex: number): boolean {
    const key = `${segment}Waypoints` as const;
    const points = [...this.state.patrolMissionProfile[key]];
    const from = Math.trunc(Number(fromIndex));
    const to = Math.trunc(Number(toIndex));
    if (from < 0 || from >= points.length || to < 0 || to >= points.length || from === to) return false;
    const entryId = segment === "loop" && this.state.patrolMissionProfile.departEntryLoopIndex >= 0
      ? waypointLocalId(this.state.patrolMissionProfile.loopWaypoints[this.state.patrolMissionProfile.departEntryLoopIndex]!)
      : null;
    const [moved] = points.splice(from, 1);
    if (!moved) return false;
    points.splice(to, 0, moved);
    this.commitRouteEdit(() => {
      const patrolMissionProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...this.state.patrolMissionProfile,
        [key]: points,
        ...(segment === "loop" && entryId
          ? { departEntryLoopIndex: points.findIndex((waypoint) => waypointLocalId(waypoint) === entryId) }
          : {})
      });
      this.state = {
        ...this.state,
        patrolMissionProfile,
        lastStatus: `Patrol ${segment} waypoint order updated`
      };
    });
    this.emit();
    return true;
  }

  removeWaypoint(index: number): boolean {
    const target = Math.trunc(Number(index));
    if (target < 0 || target >= this.state.waypoints.length) return false;
    this.commitRouteEdit(() => {
      const waypoints = this.state.waypoints.filter((_, entryIndex) => entryIndex !== target);
      const selected = this.state.selectedWaypointIndexes
        .filter((entryIndex) => entryIndex !== target)
        .map((entryIndex) => (entryIndex > target ? entryIndex - 1 : entryIndex));
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(waypoints, this.state.patrolMissionProfile),
        selectedWaypointIndexes: sanitizeSelection(selected, waypoints.length),
        lastStatus: `Waypoint ${target + 1} removed`
      };
    });
    this.emit();
    return true;
  }

  moveWaypoint(index: number, x: number, y: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.waypoints.length) return;
    this.commitRouteEdit(() => {
      const current = this.state.waypoints[index];
      const next = parseGoal({
        localId: current.localId,
        x,
        y,
        ...(hasExplicitYaw(current) ? { yawDeg: current.yawDeg } : {}),
        ...(current.role === "home" ? { role: "home" as const } : {}),
        ...(current.actions && current.actions.length > 0 ? { actions: current.actions } : {})
      });
      const waypoints = this.state.waypoints.map((entry, entryIndex) => (entryIndex === index ? next : entry));
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(waypoints, this.state.patrolMissionProfile),
        lastStatus: `Waypoint ${index + 1} moved`
      };
    });
    this.emit();
  }

  setWaypointOrientation(index: number, yawDeg?: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.waypoints.length) {
      throw new Error("Selecciona un punto válido");
    }
    if (yawDeg !== undefined && !Number.isFinite(yawDeg)) {
      throw new Error("La orientación debe ser un número válido");
    }
    this.commitRouteEdit(() => {
      const current = cloneGoal(this.state.waypoints[index]!);
      const { yawDeg: _previousYaw, ...base } = current;
      const updated = parseGoal(yawDeg === undefined ? base : { ...base, yawDeg });
      const waypoints = this.state.waypoints.map((waypoint, position) => position === index ? updated : waypoint);
      this.state = {
        ...this.state,
        waypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(waypoints, this.state.patrolMissionProfile),
        lastStatus: yawDeg === undefined
          ? `Waypoint ${index + 1} orientation automatic`
          : `Waypoint ${index + 1} orientation ${yawDeg}°`
      };
    });
    this.emit();
  }

  removeLastWaypoint(): void {
    if (this.state.waypoints.length === 0) return;
    this.removeWaypoint(this.state.waypoints.length - 1);
    return;
  }

  clearWaypoints(): void {
    if (this.state.waypoints.length === 0 && this.state.patrolMissionProfile.homeWaypoint === null) return;
    this.commitRouteEdit(() => {
      this.state = {
        ...this.state,
        waypoints: [],
        patrolMissionProfile: createDefaultPatrolMissionProfile(),
        selectedWaypointIndexes: [],
        waypointSelectionMode: false,
        lastStatus: "Waypoints cleared"
      };
    });
    this.emit();
  }

  toggleWaypointSelection(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.waypoints.length) return;
    const selected = new Set(this.state.selectedWaypointIndexes);
    if (selected.has(index)) {
      selected.delete(index);
    } else {
      selected.add(index);
    }
    this.state = {
      ...this.state,
      selectedWaypointIndexes: sanitizeSelection([...selected], this.state.waypoints.length)
    };
    this.emit();
  }

  selectAllWaypoints(): void {
    const selected = this.state.waypoints.map((_, index) => index);
    this.state = {
      ...this.state,
      selectedWaypointIndexes: selected
    };
    this.emit();
  }

  setWaypointSelection(indexes: number[], mode: "replace" | "add" = "replace"): void {
    const next = mode === "add"
      ? [...this.state.selectedWaypointIndexes, ...indexes]
      : indexes;
    this.state = {
      ...this.state,
      selectedWaypointIndexes: sanitizeSelection(next, this.state.waypoints.length)
    };
    this.emit();
  }

  setWaypointSelectionMode(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.state.waypointSelectionMode === next) return;
    this.state = {
      ...this.state,
      waypointSelectionMode: next
    };
    this.emit();
  }

  clearWaypointSelection(): void {
    if (this.state.selectedWaypointIndexes.length === 0) return;
    this.state = {
      ...this.state,
      selectedWaypointIndexes: []
    };
    this.emit();
  }

  async setNavigationStartProfile(profile: NavigationProfile): Promise<void> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (this.isNavigationMissionActive()) {
      throw new Error("Navigation profile cannot be changed while a mission is active");
    }
    await this.applyNavigationProfile(profile, "Navigation profile applied");
  }

  removeSelectedWaypoints(): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size === 0) return 0;
    const removed = selection.size;
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.filter((_, index) => !selection.has(index));
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(nextWaypoints, this.state.patrolMissionProfile),
        selectedWaypointIndexes: [],
        lastStatus: `Removed ${removed} waypoint${removed > 1 ? "s" : ""}`
      };
    });
    this.emit();
    return removed;
  }

  setHomeForSelected(): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size !== 1) {
      throw new Error("Select exactly one waypoint to mark HOME");
    }
    const homeIndex = [...selection][0];
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.map((waypoint, index) => {
        const current = cloneGoal(waypoint);
        if (index === homeIndex) {
          const { actions: _actions, ...base } = current;
          return { ...base, role: "home" as const };
        }
        if (current.role === "home") {
          const { role: _role, ...base } = current;
          return base;
        }
        return current;
      });
      const selectedWaypoint = nextWaypoints[homeIndex];
      const patrolMissionProfile = reconcilePatrolMissionProfile(nextWaypoints, {
        ...this.state.patrolMissionProfile,
        homeWaypoint: selectedWaypoint ? { ...stripGoalRole(selectedWaypoint), role: "home" } : null,
        departEntryLoopIndex:
          this.state.patrolMissionProfile.homeWaypoint &&
          waypointLocalId(this.state.patrolMissionProfile.homeWaypoint) === waypointLocalId(this.state.waypoints[homeIndex]!)
            ? -1
            : this.state.patrolMissionProfile.departEntryLoopIndex
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile,
        lastStatus: `Waypoint ${homeIndex + 1} marked as HOME`
      };
    });
    this.emit();
    return homeIndex;
  }

  clearHomeForSelected(): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size === 0) {
      throw new Error("No waypoint selected");
    }
    let changed = 0;
    this.commitRouteEdit(() => {
      const clearedIds = new Set<string>();
      const nextWaypoints = this.state.waypoints.map((waypoint, index) => {
        if (!selection.has(index) || waypoint.role !== "home") return waypoint;
        changed += 1;
        clearedIds.add(waypointLocalId(waypoint));
        const { role: _role, ...base } = cloneGoal(waypoint);
        return base;
      });
      const patrolMissionProfile = reconcilePatrolMissionProfile(nextWaypoints, {
        ...this.state.patrolMissionProfile,
        homeWaypoint:
          this.state.patrolMissionProfile.homeWaypoint &&
          clearedIds.has(waypointLocalId(this.state.patrolMissionProfile.homeWaypoint))
            ? null
            : this.state.patrolMissionProfile.homeWaypoint,
        departEntryLoopIndex:
          this.state.patrolMissionProfile.homeWaypoint &&
          clearedIds.has(waypointLocalId(this.state.patrolMissionProfile.homeWaypoint))
            ? -1
            : this.state.patrolMissionProfile.departEntryLoopIndex
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile,
        lastStatus: changed > 0 ? "HOME removed from selected waypoint" : this.state.lastStatus
      };
    });
    this.emit();
    return changed;
  }

  setBrakeHoldActionForSelected(enabled: boolean, durationS = 5, brakePct = 100): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size === 0) {
      throw new Error("No waypoint selected");
    }
    const duration = Math.min(600, Math.max(0.1, Number(durationS) || 5));
    const brake = Math.min(100, Math.max(0, Math.round(Number(brakePct) || 100)));
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.map((waypoint, index) => {
        if (!selection.has(index)) return waypoint;
        const current = cloneGoal(waypoint);
        if (current.role === "home") {
          throw new Error("HOME waypoint cannot have route actions");
        }
        const otherActions = (current.actions ?? []).filter((action) => action.type !== "brake_hold");
        if (!enabled) {
          return otherActions.length > 0
            ? { ...current, actions: otherActions }
            : {
                x: current.x,
                y: current.y,
                ...(hasExplicitYaw(current) ? { yawDeg: current.yawDeg } : {})
              };
        }
        return {
          ...current,
          actions: [
            ...otherActions,
            {
              type: "brake_hold" as const,
              duration_s: duration,
              brake_pct: brake
            }
          ]
        };
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(nextWaypoints, this.state.patrolMissionProfile),
        lastStatus: enabled
          ? `Brake hold set on ${selection.size} waypoint${selection.size > 1 ? "s" : ""}`
          : `Brake hold removed from ${selection.size} waypoint${selection.size > 1 ? "s" : ""}`
      };
    });
    this.emit();
    return selection.size;
  }

  setNavigationProfileActionForSelected(profile: "urban" | "rural"): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size === 0) {
      throw new Error("No waypoint selected");
    }
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.map((waypoint, index) => {
        if (!selection.has(index)) return waypoint;
        const current = cloneGoal(waypoint);
        if (current.role === "home") {
          throw new Error("HOME waypoint cannot have route actions");
        }
        const otherActions = (current.actions ?? []).filter(
          (action) => action.type !== "set_navigation_profile"
        );
        return {
          ...current,
          actions: [...otherActions, { type: "set_navigation_profile" as const, profile }]
        };
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(nextWaypoints, this.state.patrolMissionProfile),
        lastStatus: `Navigation profile ${profile} set on ${selection.size} waypoint${selection.size > 1 ? "s" : ""}`
      };
    });
    this.emit();
    return selection.size;
  }

  clearWaypointActionsForSelected(): number {
    const selection = new Set(this.state.selectedWaypointIndexes);
    if (selection.size === 0) {
      throw new Error("No waypoint selected");
    }
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.map((waypoint, index) => {
        if (!selection.has(index)) return waypoint;
        const current = cloneGoal(waypoint);
        const { actions: _actions, ...withoutActions } = current;
        return withoutActions;
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(nextWaypoints, this.state.patrolMissionProfile),
        lastStatus: `Actions removed from ${selection.size} waypoint${selection.size > 1 ? "s" : ""}`
      };
    });
    this.emit();
    return selection.size;
  }

  saveWaypoints(): number {
    getStorageAdapter().setItem(
      WAYPOINT_STORAGE_KEY,
      JSON.stringify({
        waypoints: this.state.waypoints,
        patrolMissionProfileRefs: buildPatrolMissionProfileRefs(this.state.waypoints, this.state.patrolMissionProfile),
        loopRoute: this.state.loopRoute
      } satisfies StoredRouteRecord)
    );
    this.setRouteBaseline(null);
    this.state = {
      ...this.state,
      lastStatus: `Saved ${this.state.waypoints.length} waypoints`
    };
    this.emit();
    return this.state.waypoints.length;
  }

  async saveWaypointsFile(): Promise<number> {
    if (this.state.waypoints.length === 0) {
      throw new Error("No waypoints to save");
    }
    const waypoints = this.state.waypoints.map((entry) => goalToWireWaypoint(entry));
    const response = await this.robotDispatcher.requestSaveWaypointsFile({
      waypoints,
      patrol_profile: patrolMissionProfileRefsToWire(
        buildPatrolMissionProfileRefs(this.state.waypoints, this.state.patrolMissionProfile)
      )
    });
    if (response.ok === false) {
      throw new Error(response.error ?? "Save waypoints failed");
    }
    const count = Number(response.waypoint_count ?? waypoints.length);
    this.state = {
      ...this.state,
      lastStatus: `Waypoints saved (${Number.isFinite(count) ? count : waypoints.length})`
    };
    this.emit();
    return Number.isFinite(count) ? count : waypoints.length;
  }

  loadWaypoints(): number {
    const raw = getStorageAdapter().getItem(WAYPOINT_STORAGE_KEY);
    if (!raw) {
      this.state = {
        ...this.state,
        lastStatus: "No saved waypoints"
      };
      this.emit();
      return 0;
    }
    const loaded = parseStoredWaypoints(raw);
    this.state = {
      ...this.state,
      waypoints: loaded.waypoints,
      patrolMissionProfile: loaded.patrolMissionProfile,
      loopRoute: loaded.loopRoute,
      selectedWaypointIndexes: [],
      lastStatus: `Loaded ${loaded.waypoints.length} waypoints`
    };
    this.setRouteBaseline(null);
    this.state = { ...this.state, lastStatus: `Loaded ${loaded.waypoints.length} waypoints` };
    this.emit();
    return loaded.waypoints.length;
  }

  listSavedRouteNames(): string[] {
    return [...this.state.savedRouteNames];
  }

  createNewRouteDraft(): void {
    if (this.state.routeMission.active || this.state.routeMission.paused || this.state.patrolMission.active) {
      throw new Error("No se puede crear una ruta nueva durante una misión");
    }
    this.loadedRobotRoute = null;
    this.state = {
      ...this.state,
      waypoints: [],
      patrolMissionProfile: createDefaultPatrolMissionProfile(),
      loopRoute: true,
      goalMode: false,
      selectedWaypointIndexes: [],
      waypointSelectionMode: false,
      lastStatus: "Nuevo borrador de ruta"
    };
    this.setRouteBaseline(null);
    this.emit();
  }

  setRouteLibraryConnection(connected: boolean, key: string): void {
    if (connected === this.state.routeLibrary.connected && key === this.routeConnectionKey) return;
    const hasCleanEmptyRoute = this.state.waypoints.length === 0 && !this.state.routeEditor.dirty;
    this.routeEpoch += 1;
    this.routeConnectionKey = key;
    this.routeRequests = 0;
    this.routeCatalog = [];
    this.loadedRobotRoute = null;
    this.state = { ...this.state, savedRouteNames: [],
      routeEditor: { ...this.state.routeEditor, activeRouteName: null },
      localization: undefined,
      routeLibrary: { connected, busy: false, error: "", conflict: false } };
    // A detached draft must be explicitly saved to the newly connected robot.
    this.savedRouteSnapshotKey = hasCleanEmptyRoute ? this.currentRouteSnapshotKey() : null;
    this.updateRouteEditorState();
    this.emit();
    if (connected) void this.refreshSavedRoutes().catch(() => undefined);
  }

  private async routeRequest(op: "list_routes" | "get_route" | "save_route" | "delete_route", payload: unknown = {}): Promise<Nav2IncomingMessage> {
    if (!this.state.routeLibrary.connected) throw new Error("Conectate al robot para acceder a sus rutas");
    const epoch = this.routeEpoch;
    this.routeRequests += 1;
    this.state.routeLibrary = { ...this.state.routeLibrary, busy: true, error: "" };
    this.emit();
    try {
      const response = await this.robotDispatcher.requestRouteLibrary(op, payload);
      if (epoch !== this.routeEpoch) throw new Error("La conexión cambió; consultá las rutas del robot actual");
      if (response.ok !== true) {
        if (response.error_code === "ROUTE_CONFLICT" || response.error_code === "ROUTE_NOT_FOUND") this.state.routeLibrary.conflict = true;
        throw new Error(String(response.error ?? "El robot no pudo completar la operación"));
      }
      return response;
    } catch (error) {
      if (epoch === this.routeEpoch) {
        this.state.routeLibrary = { ...this.state.routeLibrary, error: error instanceof Error ? error.message : String(error) };
      }
      throw error;
    } finally {
      if (epoch === this.routeEpoch) {
        this.routeRequests -= 1;
        this.state.routeLibrary = { ...this.state.routeLibrary, busy: this.routeRequests > 0 };
        this.emit();
      }
    }
  }

  async refreshSavedRoutes(): Promise<void> {
    const sequence = ++this.routeRefreshSequence;
    const epoch = this.routeEpoch;
    const response = await this.routeRequest("list_routes");
    if (sequence !== this.routeRefreshSequence || epoch !== this.routeEpoch) return;
    if (!Array.isArray(response.routes)) throw new Error("Catálogo de rutas inválido");
    this.routeCatalog = response.routes as typeof this.routeCatalog;
    const loaded = this.loadedRobotRoute;
    const current = loaded ? this.routeCatalog.find((route) => route.id === loaded.id) : null;
    const conflict = Boolean(loaded && (!current || current.revision !== loaded.revision));
    this.state = { ...this.state, savedRouteNames: this.routeCatalog.map((route) => route.name),
      routeLibrary: { ...this.state.routeLibrary, conflict } };
    this.emit();
  }

  private routeDocument(): StoredRouteRecord {
    return { waypoints: this.state.waypoints.map(cloneGoal), loopRoute: this.state.loopRoute,
      patrolMissionProfileRefs: buildPatrolMissionProfileRefs(this.state.waypoints, this.state.patrolMissionProfile) };
  }

  async saveNamedRoute(name: string): Promise<number> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("El nombre de la ruta no puede estar vacío");
    if (!this.state.waypoints.length) throw new Error("No hay waypoints para guardar");
    const document = this.routeDocument();
    const snapshotKey = this.currentRouteSnapshotKey();
    const generation = this.routeDraftGeneration;
    const loaded = this.loadedRobotRoute?.name === trimmed ? this.loadedRobotRoute : null;
    const epoch = this.routeEpoch;
    const response = await this.routeRequest("save_route", { name: trimmed, document,
      ...(loaded ? { id: loaded.id, expected_revision: loaded.revision } : {}) });
    if (epoch !== this.routeEpoch) throw new Error("La conexión cambió durante el guardado");
    if (generation === this.routeDraftGeneration) {
      this.loadedRobotRoute = response.route as NonNullable<typeof this.loadedRobotRoute>;
      this.state.routeEditor = { ...this.state.routeEditor, activeRouteName: trimmed };
      this.savedRouteSnapshotKey = snapshotKey;
      this.updateRouteEditorState();
      this.state.lastStatus = `Ruta «${trimmed}» guardada en el robot`;
      this.state.routeLibrary.conflict = false;
    }
    this.emit();
    // A failed catalog refresh must not turn a confirmed save into a failed save.
    await this.refreshSavedRoutes().catch(() => undefined);
    return document.waypoints.length;
  }

  async saveCurrentNamedRoute(): Promise<number> {
    const name = this.state.routeEditor.activeRouteName;
    if (!name) throw new Error("No named route is currently loaded");
    return this.saveNamedRoute(name);
  }

  async loadNamedRoute(name: string): Promise<number> {
    if (this.state.routeMission.active || this.state.routeMission.paused || this.state.patrolMission.active) {
      throw new Error("No se puede cargar una ruta durante una misión");
    }
    const summary = this.routeCatalog.find((route) => route.name === name);
    if (!summary) throw new Error(`No existe la ruta «${name}» en el robot`);
    const snapshotKey = this.currentRouteSnapshotKey();
    const epoch = this.routeEpoch;
    const generation = this.routeDraftGeneration;
    const response = await this.routeRequest("get_route", { id: summary.id });
    if (epoch !== this.routeEpoch) throw new Error("La conexión cambió durante la carga");
    if (generation !== this.routeDraftGeneration || snapshotKey !== this.currentRouteSnapshotKey()) throw new Error("El borrador cambió durante la carga; volvé a abrir la ruta");
    if (this.state.routeMission.active || this.state.routeMission.paused || this.state.patrolMission.active) {
      throw new Error("No se puede cargar una ruta durante una misión");
    }
    const route = response.route as typeof summary & { document: StoredRouteRecord };
    const loaded = parseStoredWaypoints(JSON.stringify(route.document));
    this.state = { ...this.state, waypoints: loaded.waypoints,
      patrolMissionProfile: loaded.patrolMissionProfile, loopRoute: loaded.loopRoute, selectedWaypointIndexes: [] };
    this.loadedRobotRoute = route;
    this.setRouteBaseline(route.name);
    this.state.routeLibrary.conflict = false;
    this.state.lastStatus = `Ruta «${name}» cargada del robot`;
    this.emit();
    return loaded.waypoints.length;
  }

  async deleteNamedRoute(name: string): Promise<void> {
    const route = this.routeCatalog.find((item) => item.name === name);
    if (!route) throw new Error(`No existe la ruta «${name}»`);
    const epoch = this.routeEpoch;
    await this.routeRequest("delete_route", { id: route.id, expected_revision: route.revision });
    if (epoch !== this.routeEpoch) throw new Error("La conexión cambió durante la eliminación");
    if (this.loadedRobotRoute?.id === route.id) {
      this.loadedRobotRoute = null;
      this.state.routeEditor = { ...this.state.routeEditor, activeRouteName: null };
      this.savedRouteSnapshotKey = null;
      this.updateRouteEditorState();
    }
    this.state.lastStatus = `Ruta «${name}» eliminada del robot`;
    this.emit();
    await this.refreshSavedRoutes().catch(() => undefined);
  }

  exportRouteDocument(): string {
    return JSON.stringify(this.routeDocument(), null, 2);
  }

  importRouteDocument(text: string): void {
    if (this.state.routeMission.active || this.state.routeMission.paused || this.state.patrolMission.active) {
      throw new Error("No se puede importar una ruta durante una misión");
    }
    const parsed = JSON.parse(text) as StoredRouteRecord;
    if (!Array.isArray(parsed?.waypoints) || !parsed.waypoints.length || parsed.waypoints.length > MAX_WAYPOINTS) {
      throw new Error("Archivo de ruta inválido: se requieren entre 1 y 200 puntos");
    }
    const loaded = parseStoredWaypoints(text);
    this.loadedRobotRoute = null;
    this.state = { ...this.state, waypoints: loaded.waypoints, patrolMissionProfile: loaded.patrolMissionProfile,
      loopRoute: loaded.loopRoute, selectedWaypointIndexes: [] };
    this.setRouteBaseline(null);
    this.savedRouteSnapshotKey = null;
    this.updateRouteEditorState();
    this.emit();
  }

  listLocalRouteNames(): string[] {
    return sortedRouteNames(readSavedRoutesMap());
  }

  getRouteLibrarySession(): string {
    return `${this.routeEpoch}:${this.routeConnectionKey}`;
  }

  getRouteLibraryTarget(): string {
    return this.routeConnectionKey;
  }

  async importLocalRoute(sourceName: string, targetName: string, session = this.getRouteLibrarySession()): Promise<void> {
    if (session !== this.getRouteLibrarySession()) throw new Error("La conexión cambió; revisá el robot de destino antes de importar");
    const document = readSavedRoutesMap()[sourceName];
    if (!document) throw new Error(`No existe la ruta local «${sourceName}»`);
    // Keep source records untouched. Repeated requests cannot replace existing names.
    await this.routeRequest("save_route", { name: targetName.trim(), document });
    if (session !== this.getRouteLibrarySession()) throw new Error("La conexión cambió durante la importación");
    await this.refreshSavedRoutes().catch(() => undefined);
  }

  async loadWaypointsFile(): Promise<number> {
    const response = await this.robotDispatcher.requestLoadWaypointsFile();
    if (response.ok === false) {
      throw new Error(response.error ?? "Load waypoints failed");
    }
    const raw = Array.isArray(response.waypoints) ? response.waypoints : [];
    const loaded = raw
      .map((entry) => {
        if (!entry || typeof entry !== "object") return null;
        const value = entry as Record<string, unknown>;
        const lat = Number(value.lat);
        const lon = Number(value.lon);
        const yawRaw = value.yaw_deg ?? value.yawDeg;
        const hasYaw = yawRaw !== undefined && yawRaw !== null;
        const yawDeg = hasYaw ? Number(yawRaw) : undefined;
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || (hasYaw && !Number.isFinite(yawDeg))) {
          return null;
        }
        const waypoint: GoalInput = {
          x: lat,
          y: lon
        };
        if (value.role === "home") {
          waypoint.role = "home";
        }
        if (hasYaw) {
          waypoint.yawDeg = yawDeg;
        }
        const actions = parseWaypointActions(value.actions);
        if (actions.length > 0 && waypoint.role !== "home") {
          waypoint.actions = actions;
        }
        return waypoint;
      })
      .filter((entry): entry is GoalInput => entry !== null)
      .slice(0, MAX_WAYPOINTS);

    this.state = {
      ...this.state,
      waypoints: loaded,
      patrolMissionProfile: createPatrolMissionProfileFromRefs(
        loaded,
        patrolMissionProfileRefsFromUnknown(response.patrol_profile)
      ),
      selectedWaypointIndexes: [],
      lastStatus: `Waypoints loaded (${loaded.length})`
    };
    this.emit();
    return loaded.length;
  }

  async startRecording(): Promise<void> {
    const response = await this.robotDispatcher.requestStartRecording();
    if (response.ok === false) {
      throw new Error(normalizeRecordingError(response, "Start recording failed"));
    }
    this.state = {
      ...this.state,
      recording: {
        ...this.state.recording,
        active: true,
        lastMessage: ""
      },
      lastStatus: "Waypoint recording started"
    };
    this.emit();
  }

  async stopRecording(): Promise<void> {
    const response = await this.robotDispatcher.requestStopRecording();
    if (response.ok === false) {
      throw new Error(normalizeRecordingError(response, "Stop recording failed"));
    }
    const message = extractMessageText(response as Record<string, unknown>) || "saved";
    this.state = {
      ...this.state,
      recording: {
        ...this.state.recording,
        active: false,
        lastMessage: message
      },
      lastStatus: "Waypoint recording stopped"
    };
    this.emit();
  }

  async clearRecording(): Promise<void> {
    const response = await this.robotDispatcher.requestClearRecording();
    if (response.ok === false) {
      throw new Error(normalizeRecordingError(response, "Clear recording failed"));
    }
    const message = extractMessageText(response as Record<string, unknown>) || "recording cleared";
    this.state = {
      ...this.state,
      recording: {
        active: false,
        count: 0,
        lastMessage: message
      },
      lastStatus: "Waypoint recording cleared"
    };
    this.emit();
  }

  async startPatrol(): Promise<void> {
    const response = await this.robotDispatcher.requestStartPatrol();
    if (response.ok === false) {
      throw new Error(response.error ?? "Start patrol failed");
    }
    this.state = {
      ...this.state,
      patrolLoop: {
        ...this.state.patrolLoop,
        active: true
      },
      lastStatus: "Loop patrol started"
    };
    this.emit();
  }

  async stopPatrol(): Promise<void> {
    const response = await this.robotDispatcher.requestStopPatrol();
    if (response.ok === false) {
      throw new Error(response.error ?? "Stop patrol failed");
    }
    this.state = {
      ...this.state,
      patrolLoop: {
        ...this.state.patrolLoop,
        active: false
      },
      lastStatus: "Loop patrol stopped"
    };
    this.emit();
  }

  toggleCameraStream(): boolean {
    const next = !this.state.cameraStreamConnected;
    this.state = {
      ...this.state,
      cameraStreamConnected: next
    };
    this.emit();
    return next;
  }

  setCameraStreamConnected(connected: boolean): void {
    const next = connected === true;
    if (this.state.cameraStreamConnected === next) return;
    this.state = {
      ...this.state,
      cameraStreamConnected: next
    };
    this.emit();
  }

  setRemoteStopEnabled(enabled: boolean): void {
    if (this.state.remoteStopEnabled === enabled) return;
    this.remoteStopRequestId += 1;
    this.state = { ...this.state, remoteStopEnabled: enabled, remoteStopStatus: "idle" };
    this.emit();
  }

  async activateRemoteStop(): Promise<void> {
    if (!this.state.remoteStopEnabled || this.state.remoteStopStatus === "pending") return;
    const requestId = ++this.remoteStopRequestId;
    if (this.state.manualEnablePending) {
      this.interruptManualControl();
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
    }
    this.state = { ...this.state, remoteStopStatus: "pending" };
    this.emit();
    let status: NavigationState["remoteStopStatus"] = "unconfirmed";
    try {
      const response = await this.robotDispatcher.requestRemoteStop();
      if (response.op === "ack" && response.ok === true && response.request === "activate_remote_stop") {
        status = "accepted";
      }
    } finally {
      if (requestId === this.remoteStopRequestId) {
        this.state = { ...this.state, remoteStopStatus: status };
        this.emit();
      }
    }
  }

  async resumeRemoteLink(): Promise<void> {
    if (this.state.controlLocked || this.state.remoteLinkStatus !== "resume_available") {
      throw new Error("La continuación requiere el mando y una conexión recuperada.");
    }
    const response = await this.robotDispatcher.requestResumeRemoteLink();
    if (response.op !== "ack" || response.request !== "resume_remote_link" || response.ok !== true) {
      throw new Error(response.error || "El rover todavía no confirmó la continuación.");
    }
  }

  async rearmRemoteStop(): Promise<void> {
    if (!this.state.remoteStopEnabled || this.state.controlLocked
        || this.state.remoteStopStatus !== "rearm_available") return;
    const requestId = ++this.remoteStopRequestId;
    this.state = { ...this.state, remoteStopStatus: "rearming" };
    this.emit();
    let status: NavigationState["remoteStopStatus"] = "unconfirmed";
    try {
      const response = await this.robotDispatcher.requestRemoteRearm();
      if (response.op === "ack" && response.request === "rearm_remote_stop" && response.ok === true) {
        status = "idle";
      }
    } finally {
      if (requestId === this.remoteStopRequestId) {
        this.state = { ...this.state, remoteStopStatus: status };
        this.emit();
      }
    }
  }

  private lockingControls = false;

  async lockControls(releaseManual = true): Promise<void> {
    if (this.lockingControls) throw new Error("Bloqueo en curso");
    this.lockingControls = true;
    try {
      const active = this.state.manualMode || this.state.manualEnablePending ||
        this.state.robotManualEnabled || this.state.manualExitUnconfirmed;
      // Queue zero and release before the lease is locked. Never wait for
      // their acknowledgements to send the lock, even on release failure.
      const release = this.manualAccess && releaseManual && active && !this.state.manualDisablePending
        ? this.setManualMode(false) : undefined;
      const [lockResult, releaseResult] = await Promise.allSettled([this.setControlLock(true), release]);
      if (lockResult.status === "rejected") throw lockResult.reason;
      if (releaseResult.status === "rejected") throw releaseResult.reason;
    } finally {
      this.lockingControls = false;
    }
  }

  async unlockControls(graceMs = 2000): Promise<void> {
    await this.setControlLock(false, graceMs);
  }

  // The next connection may be to a different robot. Keep mission interlocks
  // intact while dropping the old coordinates until a new state arrives.
  clearMissionGeometry(): void {
    const { routeMission, patrolMission } = this.state;
    if (!routeMission.missionWaypoints.length && !routeMission.activeChunkWaypoints.length &&
        !patrolMission.loopWaypoints.length && !patrolMission.departWaypoints.length &&
        !patrolMission.returnWaypoints.length && !patrolMission.activeChunkWaypoints.length) return;
    this.state = {
      ...this.state,
      routeMission: { ...routeMission, missionWaypoints: [], activeChunkWaypoints: [] },
      patrolMission: { ...patrolMission, loopWaypoints: [], departWaypoints: [], returnWaypoints: [], activeChunkWaypoints: [] }
    };
    this.emit();
  }

  applyLocalControlLock(locked: boolean, reason: string): void {
    this.applyControlLockUpdate({
      locked,
      reason
    }, { overrideGrace: reason === "DISCONNECTED" });
  }

  startControlHeartbeat(intervalMs = 1000): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      void this.robotDispatcher.requestControlHeartbeat().catch(() => undefined);
      // Route recovery is only returned by get_state, not the compact
      // telemetry stream. Refresh it so a terminal block reaches Cockpit.
      this.heartbeatCount += 1;
      if (this.heartbeatCount % 3 === 0 && !this.missionRefreshPending) {
        const refresh = this.robotDispatcher.requestState?.();
        if (refresh) {
          this.missionRefreshPending = true;
          void refresh.catch(() => undefined).finally(() => {
            this.missionRefreshPending = false;
          });
        }
      }
    }, Math.max(300, intervalMs));
  }

  stopControlHeartbeat(): void {
    if (!this.heartbeatTimer) return;
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  async sendQueuedGoal(fallback?: GoalInput): Promise<{ sentCount: number; loopRoute: boolean }> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    const queued = this.state.waypoints.length > 0 ? this.state.waypoints : fallback ? [fallback] : [];
    if (queued.length === 0) {
      throw new Error("No waypoint queued");
    }

    await this.releaseManualForMission();
    this.ensureAutomaticMissionStartAllowed();
    const waypoints = queued.map((entry) => goalToWireNavGoal(entry));
    const response = await this.robotDispatcher.requestGoal({
      waypoints,
      loop: this.state.loopRoute
    } as never);
    if (response.ok === false) {
      throw new Error(String(response.error ?? "Goal dispatch failed"));
    }

    const sentCount = waypoints.length;
    this.state = {
      ...this.state,
      lastStatus:
        sentCount > 1 && this.state.loopRoute
          ? `Route sent (${sentCount}) · loop ON`
          : sentCount > 1
            ? `Route sent (${sentCount})`
            : "Goal sent"
    };
    this.emit();
    return {
      sentCount,
      loopRoute: this.state.loopRoute
    };
  }

  async sendRouteMission(options?: {
    legSpacingM?: number;
    chunkSpanM?: number;
    chunkMaxWaypoints?: number;
  }): Promise<{ inputCount: number; expandedCount: number; loopRoute: boolean; preparationId?: number }> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    const queued = this.state.waypoints.map((entry) => parseGoal(entry));
    if (queued.length === 0) {
      throw new Error("No waypoint queued");
    }

    await this.releaseManualForMission();

    // The backend keeps the navigation profile locked while the prior route is paused.
    if (!this.state.routeMission.paused) {
      await this.applyNavigationProfile(
        this.state.navigationStartProfile,
        "Navigation start profile applied"
      );
    }

    const payload: Record<string, unknown> = {
      waypoints: missionWaypointsToWire(queued, this.state.loopRoute),
      loop: this.state.loopRoute
    };
    if (options?.legSpacingM !== undefined) payload.leg_spacing_m = Number(options.legSpacingM);
    if (options?.chunkSpanM !== undefined) payload.chunk_span_m = Number(options.chunkSpanM);
    if (options?.chunkMaxWaypoints !== undefined) payload.chunk_max_waypoints = Number(options.chunkMaxWaypoints);

    this.ensureAutomaticMissionStartAllowed();
    this.state = { ...this.state, routePreparationResult: undefined, submittedRoutePreparation: undefined };
    const response = await this.robotDispatcher.requestRouteMission(payload as never);
    if (response.ok === false) {
      throw new Error(String(response.error ?? "Route mission dispatch failed"));
    }

    const inputCount = Number(response.input_waypoint_count ?? queued.length) || queued.length;
    const expandedCount = Number(response.expanded_waypoint_count ?? queued.length) || queued.length;
    const preparationId = Number(response.preparation_id) || undefined;
    this.state = {
      ...this.state,
      submittedRoutePreparation: preparationId === undefined ? undefined : { id: preparationId },
      lastStatus: `Route mission sent (${inputCount} -> ${expandedCount})`
    };
    this.emit();
    return {
      inputCount,
      expandedCount,
      loopRoute: this.state.loopRoute,
      preparationId
    };
  }

  setPatrolMissionProfile(profile: PatrolMissionProfile): void {
    this.commitRouteEdit(() => {
      const nextProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        loopWaypoints: profile.loopWaypoints.map((waypoint) => cloneGoal(waypoint)),
        homeWaypoint: profile.homeWaypoint ? cloneGoal(profile.homeWaypoint) : null,
        returnWaypoints: profile.returnWaypoints.map((waypoint) => cloneGoal(waypoint)),
        departWaypoints: profile.departWaypoints.map((waypoint) => cloneGoal(waypoint)),
        departEntryLoopIndex: Number.isFinite(Number(profile.departEntryLoopIndex))
          ? Math.trunc(Number(profile.departEntryLoopIndex))
          : -1
      });
      this.state = {
        ...this.state,
        patrolMissionProfile: nextProfile
      };
    });
    this.emit();
  }

  useQueuedWaypointsAsPatrolLoop(): number {
    const blockedIds = new Set([
      ...(this.state.patrolMissionProfile.homeWaypoint
        ? [waypointLocalId(this.state.patrolMissionProfile.homeWaypoint)]
        : []),
      ...this.state.patrolMissionProfile.returnWaypoints.map((waypoint) => waypointLocalId(waypoint)),
      ...this.state.patrolMissionProfile.departWaypoints.map((waypoint) => waypointLocalId(waypoint))
    ]);
    const loopWaypoints = this.state.waypoints
      .filter((waypoint) => waypoint.role !== "home" && !blockedIds.has(waypointLocalId(waypoint)))
      .map((waypoint) => stripGoalRole(waypoint));
    if (loopWaypoints.length < 2) {
      throw new Error("Need at least 2 non-HOME waypoints to define the patrol loop");
    }
    this.commitRouteEdit(() => {
      const patrolMissionProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...this.state.patrolMissionProfile,
        loopWaypoints
      });
      this.state = {
        ...this.state,
        patrolMissionProfile,
        lastStatus: `Patrol loop updated (${loopWaypoints.length} waypoints)`
      };
    });
    this.emit();
    return loopWaypoints.length;
  }

  setPatrolHomeFromSelected(): void {
    const selection = this.state.selectedWaypointIndexes;
    if (selection.length !== 1) {
      throw new Error("Select exactly one waypoint to set patrol HOME");
    }
    const homeIndex = selection[0];
    const waypoint = this.state.waypoints[homeIndex];
    if (!waypoint) {
      throw new Error("Selected waypoint is unavailable");
    }
    this.commitRouteEdit(() => {
      const nextWaypoints = this.state.waypoints.map((entry, index) => {
        const current = cloneGoal(entry);
        if (index === homeIndex) {
          const { actions: _actions, ...base } = current;
          return { ...base, role: "home" as const };
        }
        if (current.role === "home") {
          const { role: _role, ...base } = current;
          return base;
        }
        return current;
      });
      const { actions: _actions, ...base } = cloneGoal(nextWaypoints[homeIndex]!);
      const patrolMissionProfile = reconcilePatrolMissionProfile(nextWaypoints, {
        ...this.state.patrolMissionProfile,
        homeWaypoint: { ...base, role: "home" }
      });
      this.state = {
        ...this.state,
        waypoints: nextWaypoints,
        patrolMissionProfile: reconcilePatrolMissionProfile(nextWaypoints, patrolMissionProfile),
        lastStatus: `Patrol HOME set from waypoint ${selection[0] + 1}`
      };
    });
    this.emit();
  }

  useSelectedWaypointsAsPatrolSegment(segment: "return" | "depart"): number {
    const indexes = [...this.state.selectedWaypointIndexes].sort((a, b) => a - b);
    if (indexes.length === 0) {
      throw new Error(`Select one or more waypoints for patrol ${segment}`);
    }
    const segmentWaypoints = indexes
      .map((index) => this.state.waypoints[index])
      .filter((entry): entry is GoalInput => Boolean(entry))
      .map((waypoint) => stripGoalRole(waypoint));
    const selectedIds = new Set(segmentWaypoints.map((waypoint) => waypointLocalId(waypoint)));
    this.commitRouteEdit(() => {
      const patrolMissionProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...this.state.patrolMissionProfile,
        ...(segment === "return"
          ? {
              returnWaypoints: segmentWaypoints,
              departWaypoints: this.state.patrolMissionProfile.departWaypoints.filter(
                (waypoint) => !selectedIds.has(waypointLocalId(waypoint))
              )
            }
          : {
              departWaypoints: segmentWaypoints,
              returnWaypoints: this.state.patrolMissionProfile.returnWaypoints.filter(
                (waypoint) => !selectedIds.has(waypointLocalId(waypoint))
              )
            })
      });
      this.state = {
        ...this.state,
        patrolMissionProfile,
        lastStatus: `Patrol ${segment} connector updated (${segmentWaypoints.length} waypoints)`
      };
    });
    this.emit();
    return segmentWaypoints.length;
  }

  clearPatrolSegment(segment: "return" | "depart"): void {
    this.commitRouteEdit(() => {
      const patrolMissionProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...this.state.patrolMissionProfile,
        ...(segment === "return" ? { returnWaypoints: [] } : { departWaypoints: [] })
      });
      this.state = {
        ...this.state,
        patrolMissionProfile,
        lastStatus: `Patrol ${segment} connector cleared`
      };
    });
    this.emit();
  }

  setPatrolDepartEntryFromSelected(): number {
    const selection = this.state.selectedWaypointIndexes;
    if (selection.length !== 1) {
      throw new Error("Select exactly one queued waypoint as patrol depart entry");
    }
    const selectedWaypoint = this.state.waypoints[selection[0]];
    if (!selectedWaypoint) {
      throw new Error("Selected waypoint is unavailable");
    }
    if (selectedWaypoint.role === "home") {
      throw new Error("HOME waypoint cannot be the patrol entry");
    }
    const selectedId = waypointLocalId(selectedWaypoint);
    if (
      this.state.patrolMissionProfile.returnWaypoints.some((waypoint) => waypointLocalId(waypoint) === selectedId) ||
      this.state.patrolMissionProfile.departWaypoints.some((waypoint) => waypointLocalId(waypoint) === selectedId)
    ) {
      throw new Error("Connector waypoint cannot be the patrol entry");
    }
    const reconciledProfile = reconcilePatrolMissionProfile(this.state.waypoints, this.state.patrolMissionProfile);
    const loopIndex = reconciledProfile.loopWaypoints.findIndex(
      (waypoint) => waypointLocalId(waypoint) === selectedId
    );
    if (loopIndex < 0) {
      throw new Error("Selected waypoint is not part of the current patrol loop");
    }
    this.commitRouteEdit(() => {
      const patrolMissionProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...reconciledProfile,
        departEntryLoopIndex: loopIndex
      });
      this.state = {
        ...this.state,
        patrolMissionProfile,
        lastStatus: `Patrol depart entry set to loop waypoint ${loopIndex + 1}`
      };
    });
    this.emit();
    return loopIndex;
  }

  clearPatrolDepartEntry(): void {
    if (this.state.patrolMissionProfile.departEntryLoopIndex < 0) return;
    this.commitRouteEdit(() => {
      this.state = {
        ...this.state,
        patrolMissionProfile: {
          ...this.state.patrolMissionProfile,
          departEntryLoopIndex: -1
        },
        lastStatus: "Punto de reingreso quitado"
      };
    });
    this.emit();
  }

  addSelectedWaypointsToPatrolLoop(): number {
    const selected = this.state.selectedWaypointIndexes
      .map((index) => this.state.waypoints[index])
      .filter((waypoint): waypoint is GoalInput => Boolean(waypoint) && waypoint.role !== "home");
    if (selected.length === 0) throw new Error("Selecciona puntos que no sean HOME");
    const selectedIds = new Set(selected.map((waypoint) => waypointLocalId(waypoint)));
    this.commitRouteEdit(() => {
      const profile = this.state.patrolMissionProfile;
      const loopIds = new Set(profile.loopWaypoints.map((waypoint) => waypointLocalId(waypoint)));
      const nextProfile = reconcilePatrolMissionProfile(this.state.waypoints, {
        ...profile,
        loopWaypoints: [...profile.loopWaypoints, ...selected.filter((waypoint) => !loopIds.has(waypointLocalId(waypoint)))],
        departWaypoints: profile.departWaypoints.filter((waypoint) => !selectedIds.has(waypointLocalId(waypoint))),
        returnWaypoints: profile.returnWaypoints.filter((waypoint) => !selectedIds.has(waypointLocalId(waypoint)))
      });
      this.state = { ...this.state, patrolMissionProfile: nextProfile, lastStatus: "Puntos añadidos al recorrido principal" };
    });
    this.emit();
    return selected.length;
  }

  removeSelectedWaypointsFromPatrolSegment(segment: PatrolRouteSegment): number {
    const selectedIds = new Set(this.state.selectedWaypointIndexes
      .map((index) => this.state.waypoints[index])
      .filter((waypoint): waypoint is GoalInput => Boolean(waypoint))
      .map((waypoint) => waypointLocalId(waypoint)));
    if (selectedIds.size === 0) return 0;
    const key = `${segment}Waypoints` as const;
    const profile = this.state.patrolMissionProfile;
    const remaining = profile[key].filter((waypoint) => !selectedIds.has(waypointLocalId(waypoint)));
    const removed = profile[key].length - remaining.length;
    if (removed === 0) return 0;
    const entryId = profile.departEntryLoopIndex >= 0
      ? profile.loopWaypoints[profile.departEntryLoopIndex]?.localId
      : undefined;
    this.commitRouteEdit(() => {
      this.state = {
        ...this.state,
        patrolMissionProfile: reconcilePatrolMissionProfile(this.state.waypoints, {
          ...profile,
          [key]: remaining,
          departEntryLoopIndex: segment === "loop"
            ? remaining.findIndex((waypoint) => waypoint.localId === entryId)
            : profile.departEntryLoopIndex
        }),
        lastStatus: `${removed} punto(s) quitado(s) de ${segment}`
      };
    });
    this.emit();
    return removed;
  }

  clearPatrolMissionProfile(): void {
    this.commitRouteEdit(() => {
      this.state = {
        ...this.state,
        patrolMissionProfile: createDefaultPatrolMissionProfile(),
        lastStatus: "Patrol mission profile cleared"
      };
    });
    this.emit();
  }

  async sendPatrolMission(options?: {
    legSpacingM?: number;
    chunkSpanM?: number;
    chunkMaxWaypoints?: number;
  }): Promise<{ inputCount: number; expandedCount: number; preparationId: number }> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    const profile = this.state.patrolMissionProfile;
    if (profile.loopWaypoints.length === 0) {
      throw new Error("Patrol loop is empty");
    }
    if (!profile.homeWaypoint) {
      throw new Error("Patrol HOME waypoint is missing");
    }
    const reconciledProfile = reconcilePatrolMissionProfile(this.state.waypoints, profile);
    if (!reconciledProfile.homeWaypoint) {
      throw new Error("Patrol HOME waypoint is missing");
    }

    await this.releaseManualForMission();

    // The backend keeps the navigation profile locked while the prior route is paused.
    if (!this.state.routeMission.paused && this.state.patrolMission.phase !== "paused") {
      await this.applyNavigationProfile(
        this.state.navigationStartProfile,
        "Navigation start profile applied"
      );
    }

    const payload: Record<string, unknown> = {
      patrol_mission: {
        loop_waypoints: missionWaypointsToWire(reconciledProfile.loopWaypoints, true),
        home_waypoint: {
          ...goalToWireWaypoint(reconciledProfile.homeWaypoint),
          yaw_deg: hasExplicitYaw(reconciledProfile.homeWaypoint)
            ? Number(reconciledProfile.homeWaypoint.yawDeg)
            : bearingYawDeg(
                reconciledProfile.homeWaypoint,
                reconciledProfile.departWaypoints[0] ??
                  reconciledProfile.loopWaypoints[reconciledProfile.departEntryLoopIndex] ??
                  reconciledProfile.loopWaypoints[0]
              )
        },
        return_waypoints: missionWaypointsToWire(reconciledProfile.returnWaypoints, false),
        depart_waypoints: missionWaypointsToWire(reconciledProfile.departWaypoints, false),
        depart_entry_loop_index: reconciledProfile.departEntryLoopIndex
      }
    };
    if (options?.legSpacingM !== undefined) payload.leg_spacing_m = Number(options.legSpacingM);
    if (options?.chunkSpanM !== undefined) payload.chunk_span_m = Number(options.chunkSpanM);
    if (options?.chunkMaxWaypoints !== undefined) payload.chunk_max_waypoints = Number(options.chunkMaxWaypoints);

    this.ensureAutomaticMissionStartAllowed();
    const response = await this.robotDispatcher.requestPatrolMission(payload as never);
    if (response.ok === false) {
      throw new Error(String(response.error ?? "Patrol mission dispatch failed"));
    }
    const inputCount =
      Number(response.loop_input_waypoint_count ?? reconciledProfile.loopWaypoints.length) ||
      reconciledProfile.loopWaypoints.length;
    const expandedCount =
      Number(response.loop_expanded_waypoint_count ?? reconciledProfile.loopWaypoints.length) ||
      reconciledProfile.loopWaypoints.length;
    const preparationId = Number(response.preparation_id);
    if (!Number.isSafeInteger(preparationId) || preparationId <= 0) {
      throw new Error("El robot no informó el identificador de preparación de la patrulla.");
    }
    this.state = { ...this.state, patrolMissionProfile: reconciledProfile };
    this.emit();
    return { inputCount, expandedCount, preparationId };
  }

  async requestReturnHome(): Promise<void> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    const response = await this.robotDispatcher.requestReturnHome();
    if (response.ok === false) {
      throw new Error(String(response.error ?? "Return home request failed"));
    }
    this.state = {
      ...this.state,
      patrolMission: {
        ...this.state.patrolMission,
        returnHomeRequested: true,
        phase: this.state.patrolMission.returnHomeActive ? "return_connector" : "return_pending",
        status: "RETURN_HOME_REQUESTED"
      },
      lastStatus: "Return HOME requested"
    };
    this.emit();
  }

  async sendGoal(input: GoalInput): Promise<void> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    const validated = parseGoal(input);
    const payload = {
      waypoints: [
        goalToWireNavGoal(validated)
      ],
      loop: this.state.loopRoute
    } as never;

    const response = await this.robotDispatcher.requestGoal(payload);
    if (response.ok === false) {
      throw new Error(response.error ?? "Goal dispatch failed");
    }
  }

  async cancelGoal(): Promise<void> {
    const response = await this.robotDispatcher.requestCancelGoal();
    if (response.ok === false) {
      throw new Error(response.error ?? "Cancel goal failed");
    }
    this.state = {
      ...this.state,
      lastStatus: "Goal cancelled"
    };
    this.emit();
  }

  async cancelRouteMission(): Promise<void> {
    await this.cancelMission("route");
  }

  async cancelPatrolMission(): Promise<void> {
    await this.cancelMission("patrol");
  }

  private async cancelMission(kind: "route" | "patrol"): Promise<void> {
    const response = kind === "patrol"
      ? await this.robotDispatcher.requestCancelPatrolMission()
      : await this.robotDispatcher.requestCancelRouteMission();
    if (response.ok === false) {
      throw new Error(response.error ?? "Cancel route failed");
    }
    this.state = {
      ...this.state,
      lastStatus: "Mission cancelled",
      patrolMission: kind === "patrol" ? createDefaultPatrolMissionState() : this.state.patrolMission,
      submittedRoutePreparation: undefined,
      routeMission: {
        ...this.state.routeMission,
        active: false,
        paused: false,
        status: "route cancelled",
        activeChunkSize: 0,
        activeChunkWaypoints: []
      }
    };
    this.emit();
  }

  private ensureAutomaticMissionStartAllowed(): void {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (this.state.manualMode || this.state.robotManualEnabled || this.state.manualDisablePending || this.state.manualEnablePending || this.state.manualExitUnconfirmed) {
      throw new Error("Manual control is active");
    }
  }

  // Unmanaged connections use the robot lock alone. Managed sessions also
  // need the controller role, which is specific to this browser instance.
  private manualAccess = true;

  hasManualAccess(): boolean {
    return this.manualAccess;
  }

  setManualAccess(allowed: boolean): void {
    if (this.manualAccess === allowed) return;
    this.manualAccess = allowed;
    if (!allowed) {
      this.interruptManualControl();
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
      this.emit();
    }
  }

  private manualGeneration = 0;
  private inactiveManualSamples = 0;
  private manualConfirmation?: { enabled: boolean; finish: (error?: Error) => void };

  private async releaseManualForMission(): Promise<void> {
    if (this.state.manualDisablePending || this.state.manualEnablePending) {
      throw new Error("Cambio de mando pendiente");
    }
    if (this.state.manualMode || this.state.robotManualEnabled || this.state.manualExitUnconfirmed) {
      await this.setManualMode(false);
    }
  }

  private waitForManualTelemetry(enabled: boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        this.manualConfirmation = undefined;
        if (error) reject(error);
        else resolve();
      };
      const timeout = setTimeout(() => finish(new Error(
        enabled ? "Activación sin confirmar. Revisá el estado del mando en el rover."
          : "Salida sin confirmar. Revisá el estado del mando en el rover."
      )), 5000);
      this.manualConfirmation = { enabled, finish };
    });
  }

  async setManualMode(enabled: boolean): Promise<void> {
    if (!this.manualAccess) throw new Error("Tomá el control del rover para usar el mando manual");
    if (this.state.manualDisablePending || (enabled && (this.state.manualEnablePending || this.lockingControls))) {
      throw new Error("Cambio de mando pendiente");
    }
    if (enabled && this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (enabled && this.state.remoteStopStatus !== "idle") {
      throw new Error("Revisá la parada remota antes de activar el mando");
    }
    if (enabled && (this.state.manualExitUnconfirmed || this.state.robotManualEnabled && !this.state.manualMode)) {
      throw new Error("Primero desactivá el mando del rover");
    }
    this.manualConfirmation?.finish(new Error("Cambio de mando interrumpido"));
    const generation = ++this.manualGeneration;
    const local = this.state.manualMode;
    const brakeHeld = this.state.manualBrakeHeld;
    this.state = { ...this.state, manualMode: false, manualEnablePending: enabled,
      manualDisablePending: !enabled, manualExitUnconfirmed: !enabled };
    if (!enabled) {
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
      // Never delay the release request waiting for the neutral command's ack.
      if (local) void this.robotDispatcher.requestManualCommand?.(0, 0, brakeHeld)?.catch(() => undefined);
    }
    this.emit();
    try {
      const response = await this.robotDispatcher.requestManualMode(enabled);
      if (generation !== this.manualGeneration) throw new Error("Cambio de mando interrumpido");
      if (response.ok !== true || (typeof response.enabled_after === "boolean" && response.enabled_after !== enabled)) {
        throw new Error(response.error || "El rover no confirmó el cambio de mando");
      }
      if (enabled) {
        // The ack can overtake an inactive sample cached by the bridge. Wait
        // for its stream to catch up, then check the live ROS service before
        // starting the command loop. Neither source grants control on its own.
        await this.waitForManualTelemetry(true);
        if (generation !== this.manualGeneration) throw new Error("Cambio de mando interrumpido");
        const inactiveBeforeQuery = this.inactiveManualSamples;
        const snapshot = await this.robotDispatcher.requestState();
        const nav = asRecord(snapshot.nav);
        if (generation !== this.manualGeneration || this.state.controlLocked ||
            inactiveBeforeQuery !== this.inactiveManualSamples || this.state.remoteStopStatus !== "idle" ||
            snapshot.op !== "state" || snapshot.ok !== true || snapshot.control_locked !== false ||
            snapshot.manual_enabled !== true ||
            nav?.available !== true || nav.ok !== true || nav.manual_enabled !== true ||
            this.state.robotManualEnabled !== true) {
          throw new Error("El rover no confirmó la activación del mando");
        }
      } else {
        const confirmation = this.waitForManualTelemetry(false);
        // Ask for a fresh sample even when compact telemetry is quiet.
        void this.robotDispatcher.requestState?.().catch(() => undefined);
        await confirmation;
      }
      if (generation !== this.manualGeneration || (!enabled && this.state.robotManualEnabled)) {
        throw new Error("El rover no confirmó la salida del mando");
      }
      this.state = { ...this.state, manualMode: enabled, manualExitUnconfirmed: false,
        lastStatus: enabled ? "Modo manual activado" : "Modo manual desactivado" };
    } catch (error) {
      if (generation === this.manualGeneration) {
        if (enabled) this.state = { ...this.state, manualExitUnconfirmed: true };
        this.clearManualIntent();
      }
      throw error;
    } finally {
      if (generation === this.manualGeneration) {
        this.state = { ...this.state, manualEnablePending: false, manualDisablePending: false };
        this.updateManualLoopLifecycle();
        this.emit();
      }
    }
  }

  async sendManualCommand(input: ManualCommandInput): Promise<void> {
    if (this.state.controlLocked) {
      throw new Error(`Controls are locked (${this.state.controlLockReason || "locked"})`);
    }
    if (!this.state.manualMode || this.state.manualDisablePending) throw new Error("Mando inactivo");
    if (!Number.isFinite(input.linearX) || !Number.isFinite(input.angularZ)) {
      throw new Error("Invalid manual command input");
    }
    const response = await this.robotDispatcher.requestManualCommand(
      Number(input.linearX),
      Number(input.angularZ),
      Boolean(input.brake)
    );
    if (response.ok === false) {
      throw new Error(response.error ?? "Manual command failed");
    }
  }

  async requestSnapshot(previous?: NavScene | null): Promise<SnapshotData> {
    const response = previous === undefined
      ? await this.robotDispatcher.requestSnapshot()
      : await this.robotDispatcher.requestSnapshot(previous?.revision ?? "");
    if (response.ok === false) {
      throw new Error(response.error ?? "Snapshot request failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    if (payload.scene !== undefined) {
      const scene = parseScene(payload.scene, previous);
      return { scene, stamp: scene.stamp_ms, frameId: scene.local.frame, layers: {},
        mime: "image/png", imageBase64: scene.local.png, imageSizeBytes: 0, width: 0, height: 0 };
    }
    const snapshot: SnapshotData = {
      mime: String(payload.mime ?? "image/png"),
      imageBase64: String(payload.image_b64 ?? payload.imageBase64 ?? ""),
      stamp: Number(payload.stamp_ms ?? 0) || parseSnapshotStamp(payload.stamp),
      width: Number(payload.width ?? 0) || 0,
      height: Number(payload.height ?? 0) || 0,
      frameId: String(payload.frame_id ?? payload.frameId ?? ""),
      imageSizeBytes: Number(payload.image_size_bytes ?? payload.imageSizeBytes ?? 0) || 0,
      layers: parseSnapshotLayers(payload.layers)
    };
    this.state = {
      ...this.state,
      lastSnapshot: snapshot
    };
    this.emit();
    return snapshot;
  }

  async panCamera(angleDeg: number): Promise<void> {
    if (!Number.isFinite(angleDeg)) {
      throw new Error("Invalid camera angle");
    }
    const response = await this.robotDispatcher.requestCameraPan(Number(angleDeg));
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera pan failed");
    }
  }

  async toggleCameraZoom(): Promise<void> {
    const response = await this.robotDispatcher.requestCameraZoomToggle();
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera zoom toggle failed");
    }
  }

  async readCameraStatus(): Promise<CameraStatusData> {
    const response = await this.robotDispatcher.requestCameraStatus();
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera status failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    return {
      ok: payload.ok === true || payload.error == null,
      error: String(payload.error ?? ""),
      zoomIn: payload.zoom_in === true || payload.zoomIn === true,
      lastCommand: String(payload.last_command ?? payload.lastCommand ?? "none"),
      panDeg: Number(payload.pan_deg ?? payload.panDeg ?? 0) || 0,
      tiltDeg: Number(payload.tilt_deg ?? payload.tiltDeg ?? 0) || 0,
      zoomLevel: Number(payload.zoom_level ?? payload.zoomLevel ?? 0) || 0,
      activePreset: String(payload.active_preset ?? payload.activePreset ?? "")
    };
  }

  async moveCameraPtz(input: CameraPtzMoveInput): Promise<CameraPtzStateData> {
    const response = await this.robotDispatcher.requestCameraPtzMove(input);
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera PTZ move failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    return {
      ok: payload.ok === true || payload.error == null,
      error: String(payload.error ?? ""),
      zoomIn: payload.zoom_in === true || payload.zoomIn === true,
      lastCommand: String(payload.last_command ?? payload.lastCommand ?? "none"),
      panDeg: Number(payload.pan_deg ?? payload.panDeg ?? 0) || 0,
      tiltDeg: Number(payload.tilt_deg ?? payload.tiltDeg ?? 0) || 0,
      zoomLevel: Number(payload.zoom_level ?? payload.zoomLevel ?? 0) || 0,
      activePreset: String(payload.active_preset ?? payload.activePreset ?? "")
    };
  }

  async goCameraPreset(preset: string): Promise<CameraPtzStateData> {
    const response = await this.robotDispatcher.requestCameraPtzPreset(preset);
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera preset failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    return {
      ok: payload.ok === true || payload.error == null,
      error: String(payload.error ?? ""),
      zoomIn: payload.zoom_in === true || payload.zoomIn === true,
      lastCommand: String(payload.last_command ?? payload.lastCommand ?? "none"),
      panDeg: Number(payload.pan_deg ?? payload.panDeg ?? 0) || 0,
      tiltDeg: Number(payload.tilt_deg ?? payload.tiltDeg ?? 0) || 0,
      zoomLevel: Number(payload.zoom_level ?? payload.zoomLevel ?? 0) || 0,
      activePreset: String(payload.active_preset ?? payload.activePreset ?? "")
    };
  }

  async saveCameraPreset(preset: string, saveZoom: boolean): Promise<CameraPtzStateData> {
    const response = await this.robotDispatcher.requestCameraPtzSetPreset(preset, saveZoom);
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera save preset failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    return {
      ok: payload.ok === true || payload.error == null,
      error: String(payload.error ?? ""),
      zoomIn: payload.zoom_in === true || payload.zoomIn === true,
      lastCommand: String(payload.last_command ?? payload.lastCommand ?? "none"),
      panDeg: Number(payload.pan_deg ?? payload.panDeg ?? 0) || 0,
      tiltDeg: Number(payload.tilt_deg ?? payload.tiltDeg ?? 0) || 0,
      zoomLevel: Number(payload.zoom_level ?? payload.zoomLevel ?? 0) || 0,
      activePreset: String(payload.active_preset ?? payload.activePreset ?? "")
    };
  }

  async readCameraPtzState(): Promise<CameraPtzStateData> {
    const response = await this.robotDispatcher.requestCameraPtzState();
    if (response.ok === false) {
      throw new Error(response.error ?? "Camera PTZ state failed");
    }
    const payload = ((response.payload as Record<string, unknown> | undefined) ?? response) as Record<string, unknown>;
    return {
      ok: payload.ok === true || payload.error == null,
      error: String(payload.error ?? ""),
      zoomIn: payload.zoom_in === true || payload.zoomIn === true,
      lastCommand: String(payload.last_command ?? payload.lastCommand ?? "none"),
      panDeg: Number(payload.pan_deg ?? payload.panDeg ?? 0) || 0,
      tiltDeg: Number(payload.tilt_deg ?? payload.tiltDeg ?? 0) || 0,
      zoomLevel: Number(payload.zoom_level ?? payload.zoomLevel ?? 0) || 0,
      activePreset: String(payload.active_preset ?? payload.activePreset ?? "")
    };
  }

  private async cameraFeaturesRequest(op: string, fields: Record<string, unknown> = {}): Promise<CameraFeaturesData> {
    const response = await this.robotDispatcher.requestCameraFeatures(op, fields);
    if (response.ok === false) throw new Error(response.error ?? "Camera command failed");
    const payload = (response.payload ?? response) as Record<string, unknown>;
    const minimum = payload.sweep_allowed_min_deg;
    const maximum = payload.sweep_allowed_max_deg;
    return {
      supported: payload.supported === true,
      sweepRunning: payload.sweep_running === true,
      sweepPhase: String(payload.sweep_phase ?? "idle"),
      sweepBounds: typeof minimum === "number" && Number.isFinite(minimum)
        && typeof maximum === "number" && Number.isFinite(maximum)
        ? { minimum: Math.ceil(minimum), maximum: Math.floor(maximum) } : undefined,
      fixedLight: Number(payload.fixed_light ?? -1),
      mobileLight: Number(payload.mobile_light ?? -1),
      error: String(payload.error ?? "")
    };
  }

  readCameraFeatures(): Promise<CameraFeaturesData> {
    return this.cameraFeaturesRequest("get_camera_features");
  }

  sweepCamera(enabled: boolean, range?: CameraSweepRange): Promise<CameraFeaturesData> {
    return this.cameraFeaturesRequest("camera_sweep", enabled && range
      ? { enabled, sweep_min_deg: range.minimum, sweep_max_deg: range.maximum }
      : { enabled });
  }

  setCameraLight(lens: "fixed" | "mobile", enabled: boolean): Promise<CameraFeaturesData> {
    return this.cameraFeaturesRequest("camera_light", { lens, enabled });
  }

  setManualLinearSpeed(value: number): void {
    const clamped = clampInRange(value, this.state.manualLinearSpeed, this.manualLinearMin, this.manualLinearMax);
    this.state = {
      ...this.state,
      manualLinearSpeed: this.operatorUser ? operatorLinearSpeed(clamped) : clamped
    };
    this.emit();
  }

  setManualSteeringAngleDeg(value: number): void {
    const clamped = clampInRange(
      value,
      this.state.manualSteeringAngleDeg,
      this.manualSteeringAngleMinDeg,
      this.manualSteeringAngleMaxDeg
    );
    this.state = {
      ...this.state,
      manualSteeringAngleDeg: clamped
    };
    this.emit();
  }

  applyRuntimeDefaults(defaults: Partial<NavigationManualDefaults>): void {
    const nextLinearRange = normalizeRange(
      defaults.linearMin ?? this.manualLinearMin,
      defaults.linearMax ?? this.manualLinearMax,
      DEFAULT_MANUAL_LINEAR_MIN,
      DEFAULT_MANUAL_LINEAR_MAX
    );
    const nextSteeringAngleRange = normalizeRange(
      defaults.steeringAngleMinDeg ?? this.manualSteeringAngleMinDeg,
      defaults.steeringAngleMaxDeg ?? this.manualSteeringAngleMaxDeg,
      DEFAULT_MANUAL_STEERING_ANGLE_MIN_DEG,
      DEFAULT_MANUAL_STEERING_ANGLE_MAX_DEG
    );
    const nextLinear =
      defaults.linearSpeed !== undefined
        ? clampInRange(defaults.linearSpeed, this.state.manualLinearSpeed, nextLinearRange.min, nextLinearRange.max)
        : clampInRange(this.state.manualLinearSpeed, DEFAULT_MANUAL_LINEAR_SPEED, nextLinearRange.min, nextLinearRange.max);
    const nextSteeringAngleDeg =
      defaults.steeringAngleDeg !== undefined
        ? clampInRange(
            defaults.steeringAngleDeg,
            this.state.manualSteeringAngleDeg,
            nextSteeringAngleRange.min,
            nextSteeringAngleRange.max
          )
        : clampInRange(
            this.state.manualSteeringAngleDeg,
            DEFAULT_MANUAL_STEERING_ANGLE_DEG,
            nextSteeringAngleRange.min,
            nextSteeringAngleRange.max
          );
    const nextLoopInterval =
      defaults.loopIntervalMs !== undefined ? clampManualLoopIntervalMs(defaults.loopIntervalMs) : this.manualLoopIntervalMs;

    const rangesChanged =
      nextLinearRange.min !== this.manualLinearMin ||
      nextLinearRange.max !== this.manualLinearMax ||
      nextSteeringAngleRange.min !== this.manualSteeringAngleMinDeg ||
      nextSteeringAngleRange.max !== this.manualSteeringAngleMaxDeg;
    const speedChanged =
      nextLinear !== this.state.manualLinearSpeed || nextSteeringAngleDeg !== this.state.manualSteeringAngleDeg;
    const intervalChanged = nextLoopInterval !== this.manualLoopIntervalMs;
    if (!speedChanged && !intervalChanged && !rangesChanged) return;

    this.manualLoopIntervalMs = nextLoopInterval;
    this.manualLinearMin = nextLinearRange.min;
    this.manualLinearMax = nextLinearRange.max;
    this.manualSteeringAngleMinDeg = nextSteeringAngleRange.min;
    this.manualSteeringAngleMaxDeg = nextSteeringAngleRange.max;
    this.state = {
      ...this.state,
      manualLinearSpeed: this.operatorUser ? operatorLinearSpeed(nextLinear) : nextLinear,
      manualSteeringAngleDeg: nextSteeringAngleDeg,
      manualLinearMin: this.manualLinearMin,
      manualLinearMax: this.manualLinearMax,
      manualSteeringAngleMinDeg: this.manualSteeringAngleMinDeg,
      manualSteeringAngleMaxDeg: this.manualSteeringAngleMaxDeg
    };
    if (intervalChanged && this.manualLoopTimer) {
      clearInterval(this.manualLoopTimer);
      this.manualLoopTimer = null;
      this.updateManualLoopLifecycle();
    }
    this.emit();
  }

  setManualJoystick(throttle: number, steering: number, uartProfile?: "legacy-uart"): void {
    if (this.state.controlLocked || !this.state.manualMode || this.state.manualDisablePending) return;
    if (!Number.isFinite(throttle) || !Number.isFinite(steering)) return;
    this.manualJoystick = {
      throttle: Math.max(-1, Math.min(1, throttle)),
      steering: Math.max(-1, Math.min(1, steering)),
      uartProfile
    };
    // The existing manual loop samples the latest position at its normal rate.
  }

  releaseManualJoystick(): void {
    if (!this.manualJoystick) return;
    this.manualJoystick = null;
    this.updateManualLoopLifecycle();
  }

  setManualKeyState(key: keyof ManualKeysState, pressed: boolean): void {
    if (pressed && (!this.manualAccess || this.lockingControls || this.state.controlLocked || this.state.manualDisablePending ||
      this.state.manualExitUnconfirmed || (!this.state.manualMode && this.state.robotManualEnabled))) return;
    const nextPressed = pressed === true;
    if (this.state.manualKeys[key] === nextPressed) return;
    this.state = {
      ...this.state,
      manualKeys: {
        ...this.state.manualKeys,
        [key]: nextPressed
      }
    };
    this.updateManualLoopLifecycle();
    this.emit();
    if (nextPressed) {
      this.autoEnableManualModeFromTeleop();
    }
  }

  setManualBrakeHeld(pressed: boolean): void {
    if (pressed && (!this.manualAccess || this.lockingControls || this.state.controlLocked || this.state.manualDisablePending ||
      this.state.manualExitUnconfirmed || (!this.state.manualMode && this.state.robotManualEnabled))) return;
    const nextPressed = pressed === true;
    if (this.state.manualBrakeHeld === nextPressed) return;
    this.state = {
      ...this.state,
      manualBrakeHeld: nextPressed
    };
    this.updateManualLoopLifecycle();
    this.emit();
    if (nextPressed) {
      this.autoEnableManualModeFromTeleop();
    }
  }

  getManualKeysSummary(): string {
    const keys: string[] = [];
    if (this.state.manualKeys.w) keys.push("W");
    if (this.state.manualKeys.a) keys.push("A");
    if (this.state.manualKeys.s) keys.push("S");
    if (this.state.manualKeys.d) keys.push("D");
    if (this.state.manualBrakeHeld) keys.push("SPACE");
    return keys.length > 0 ? keys.join("+") : "-";
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private autoEnableManualModeFromTeleop(): void {
    if (this.state.manualMode || this.state.manualEnablePending || this.state.manualDisablePending || this.state.controlLocked) return;
    void this.setManualMode(true).catch((error) => {
      this.state = {
        ...this.state,
        lastStatus: `Manual mode auto-enable failed: ${String(error)}`
      };
      this.emit();
    });
  }

  private async setControlLock(locked: boolean, graceMs = 2000): Promise<void> {
    const response = await this.robotDispatcher.requestControlLock(locked);
    if (response.ok === false) {
      throw new Error(response.error ?? "Set control lock failed");
    }
    const now = Date.now();
    this.state = {
      ...this.state,
      controlLocked: locked,
      controlLockReason: locked ? "locked" : "unlocked",
      unlockGraceUntilMs: locked ? 0 : now + Math.max(0, graceMs),
      lastStatus: locked ? "Controls locked" : "Controls unlocked"
    };
    if (locked) {
      if (!this.state.manualDisablePending) this.interruptManualControl();
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
    }
    this.emit();
  }

  private applyControlLockPayload(
    message: Record<string, unknown>,
    options?: { overrideGrace?: boolean; startUnlockGrace?: boolean; graceMs?: number }
  ): void {
    const controlLock = extractControlLockData(message);
    this.applyControlLockUpdate(controlLock, options);
  }

  private applyControlLockUpdate(
    controlLock: { locked?: boolean; reason?: string },
    options?: { overrideGrace?: boolean; startUnlockGrace?: boolean; graceMs?: number }
  ): void {
    const hasLocked = typeof controlLock.locked === "boolean";
    const hasReason = typeof controlLock.reason === "string";
    if (!hasLocked && !hasReason) return;

    const prevLocked = this.state.controlLocked;
    const nextLocked = hasLocked ? controlLock.locked === true : this.state.controlLocked;
    const nextReason = hasReason ? String(controlLock.reason ?? "") : this.state.controlLockReason;
    const nowMs = Date.now();
    const unlockGraceUntilMs = Number(this.state.unlockGraceUntilMs || 0);
    const ignoreStaleRelock =
      !prevLocked &&
      nextLocked &&
      nowMs < unlockGraceUntilMs &&
      options?.overrideGrace !== true;
    if (ignoreStaleRelock) {
      return;
    }

    let nextUnlockGraceUntilMs = unlockGraceUntilMs;
    if (nextLocked) {
      nextUnlockGraceUntilMs = 0;
    } else if (options?.startUnlockGrace === true) {
      const graceMs = Math.max(0, Math.round(Number(options.graceMs ?? 2000)));
      nextUnlockGraceUntilMs = nowMs + graceMs;
    } else if (unlockGraceUntilMs <= nowMs) {
      nextUnlockGraceUntilMs = 0;
    }

    const changed =
      nextLocked !== this.state.controlLocked ||
      nextReason !== this.state.controlLockReason ||
      nextUnlockGraceUntilMs !== this.state.unlockGraceUntilMs;
    if (!changed) return;

    this.state = {
      ...this.state,
      controlLocked: nextLocked,
      controlLockReason: nextReason,
      unlockGraceUntilMs: nextUnlockGraceUntilMs
    };
    if (nextLocked) {
      if (!this.state.manualDisablePending || nextReason === "DISCONNECTED") this.interruptManualControl();
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
    }
    this.emit();
  }

  private interruptManualControl(): void {
    this.manualGeneration++;
    this.manualConfirmation?.finish(new Error("Cambio de mando interrumpido"));
    this.state = { ...this.state, manualMode: false, manualEnablePending: false,
      manualDisablePending: false };
  }

  private applyManualControlPayload(message: Record<string, unknown>): void {
    if (message.op === "ack" || message.ok === false) return;
    const candidates = messageCandidates(message);
    const telemetry = candidates.find(candidate => typeof candidate.manual_enabled === "boolean");
    const manual = candidates.map(candidate => asRecord(candidate.manual_control))
      .find(candidate => typeof candidate?.enabled === "boolean");
    const active = telemetry?.manual_enabled ?? manual?.enabled;
    if (typeof active !== "boolean") return;
    if (!active) this.inactiveManualSamples++;
    const confirmation = this.manualConfirmation;
    if (confirmation && telemetry?.manual_enabled === confirmation.enabled &&
        (!confirmation.enabled || message.op === "nav_telemetry")) {
      confirmation.finish();
    }
    // Compact telemetry can still contain the sample from before the enable ack.
    // Stop locally on any inactive sample, but keep release armed until a full
    // state confirms it. Never restart the loop from a later active sample.
    const released = message.op === "state" && telemetry?.manual_enabled === false &&
      !this.state.manualDisablePending;
    const dropLocal = !active && this.state.manualMode;
    if (active === this.state.robotManualEnabled && !dropLocal &&
        !(released && this.state.manualExitUnconfirmed)) return;
    this.state = { ...this.state, robotManualEnabled: active,
      manualExitUnconfirmed: released ? false : dropLocal || this.state.manualExitUnconfirmed };
    if (dropLocal) {
      this.state = { ...this.state, manualMode: false };
      this.clearManualIntent();
      this.updateManualLoopLifecycle();
      if (!released) void this.robotDispatcher.requestState().catch(() => undefined);
    }
    this.emit();
  }

  private applyRecordingCountPayload(message: Record<string, unknown>): void {
    const count = extractRecordingCount(message);
    if (count === null || count === this.state.recording.count) return;
    this.state = {
      ...this.state,
      recording: {
        ...this.state.recording,
        count
      }
    };
    this.emit();
  }

  private applyPatrolLoopPayload(message: Record<string, unknown>): void {
    const update = extractPatrolLoopUpdate(message);
    if (!update) return;
    const next = {
      ...this.state.patrolLoop,
      ...update
    };
    const changed =
      next.active !== this.state.patrolLoop.active ||
      next.currentWaypoint !== this.state.patrolLoop.currentWaypoint ||
      next.totalWaypoints !== this.state.patrolLoop.totalWaypoints ||
      next.label !== this.state.patrolLoop.label;
    if (!changed) return;
    this.state = {
      ...this.state,
      patrolLoop: next
    };
    this.emit();
  }

  private applyLocalization(raw: unknown): void {
    const next = parseLocalization(raw);
    const prev = this.state.localization;
    if (prev?.state === next?.state && prev?.ready === next?.ready &&
        prev?.paused === next?.paused && prev?.reversing === next?.reversing) return;
    this.state = { ...this.state, localization: next };
    this.emit();
  }

  private applyRoutePreparationEvent(message: Record<string, unknown>): void {
    const { code, component, details } = message;
    if (component !== "route_executor" || !Array.isArray(details)) return;
    if (code !== "ROUTE_PREPARATION_COMPLETED" &&
        code !== "ROUTE_PREPARATION_REJECTED" && code !== "ROUTE_ANCHOR_REJECTED") return;
    const values = new Map(details.map(asRecord).filter((entry) => entry !== null)
      .map(({ key, value }) => [key, value]));
    const id = Number(values.get("preparation_id"));
    if (!Number.isSafeInteger(id) || id <= 0) return;
    const rejection = code === "ROUTE_PREPARATION_COMPLETED" ? "" : String(values.get("reason") || code);
    this.state = { ...this.state, routePreparationResult: { id, rejection } };
    this.emit();
  }

  private applyRouteMissionPayload(message: Record<string, unknown>): void {
    const routeMission = parseRouteMissionState(message);
    if (!routeMission) return;
    const goalActiveHint = extractGoalActiveHint(message);
    const nextRouteMission = shouldPreserveRouteMissionSnapshot(this.state.routeMission, routeMission, goalActiveHint)
      ? { ...this.state.routeMission,
          preparationId: routeMission.preparationId,
          preparationRejection: routeMission.preparationRejection }
      : routeMission;
    const routeStatus = nextRouteMission.status.trim();
    if (nextRouteMission === this.state.routeMission && routeStatus.length === 0) return;
    this.state = {
      ...this.state,
      routeMission: nextRouteMission,
      lastStatus: routeStatus.length > 0 ? routeStatus : this.state.lastStatus
    };
    this.emit();
  }

  private applyPatrolMissionPayload(message: Record<string, unknown>): void {
    const patrolMission = parsePatrolMissionState(message);
    if (!patrolMission) return;
    this.state = {
      ...this.state,
      patrolMission,
      lastStatus: patrolMission.status.trim() || this.state.lastStatus
    };
    this.emit();
  }

  private isNavigationMissionActive(): boolean {
    return (
      this.state.routeMission.active ||
      this.state.routeMission.paused ||
      this.state.patrolMission.active ||
      this.state.patrolMission.phase === "depart_home" ||
      this.state.patrolMission.phase === "return_connector" ||
      this.state.patrolMission.phase === "return_pending" ||
      this.state.patrolMission.phase === "loop_main"
    );
  }

  private async applyNavigationProfile(profile: NavigationProfile, status: string): Promise<void> {
    const response = await this.robotDispatcher.requestNavigationProfile(profile);
    if (response.ok === false) {
      throw new Error(String(response.error ?? "Navigation profile change failed"));
    }
    const activeProfile = String(response.active_profile ?? profile).trim().toLowerCase();
    const resolvedProfile: NavigationProfile = activeProfile === "rural" ? "rural" : "urban";
    this.state = {
      ...this.state,
      navigationStartProfile: resolvedProfile,
      lastStatus: `${status}: ${resolvedProfile}`
    };
    this.emit();
  }

  private clearManualIntent(): void {
    this.manualJoystick = null;
    this.state = {
      ...this.state,
      manualKeys: {
        w: false,
        a: false,
        s: false,
        d: false
      },
      manualBrakeHeld: false,
      manualCommand: {
        linearX: 0,
        angularZ: 0
      }
    };
  }

  private updateManualLoopLifecycle(): void {
    const hasIntent =
      this.state.manualBrakeHeld ||
      this.state.manualKeys.w ||
      this.state.manualKeys.a ||
      this.state.manualKeys.s ||
      this.state.manualKeys.d;
    const shouldRun = !this.state.manualDisablePending && (this.state.manualMode || hasIntent);
    if (shouldRun) {
      if (!this.manualLoopTimer) {
        this.manualLoopTimer = setInterval(() => {
          void this.manualControlTick();
        }, this.manualLoopIntervalMs);
      }
      void this.manualControlTick();
      return;
    }
    if (this.manualLoopTimer) {
      clearInterval(this.manualLoopTimer);
      this.manualLoopTimer = null;
    }
  }

  private async manualControlTick(): Promise<void> {
    if (this.state.controlLocked || this.state.manualDisablePending) {
      this.state = {
        ...this.state,
        manualCommand: {
          linearX: 0,
          angularZ: 0
        }
      };
      this.emit();
      return;
    }

    const hasIntent =
      this.state.manualBrakeHeld ||
      this.state.manualKeys.w ||
      this.state.manualKeys.a ||
      this.state.manualKeys.s ||
      this.state.manualKeys.d;
    if (!this.state.manualMode && !hasIntent) {
      return;
    }

    let linear = 0;
    let angular = 0;
    let brake = false;

    if (this.state.manualBrakeHeld) {
      brake = true;
    } else {
      const forward = this.state.manualKeys.w ? 1 : 0;
      const reverse = this.state.manualKeys.s ? 1 : 0;
      const left = this.state.manualKeys.a ? 1 : 0;
      const right = this.state.manualKeys.d ? 1 : 0;
      linear = (this.manualJoystick?.throttle ?? (forward - reverse)) * this.state.manualLinearSpeed;
      const steeringAngleDeg = (this.manualJoystick?.steering ?? (left - right)) * this.state.manualSteeringAngleDeg;
      angular = ackermannYawRateFromSteering(linear, steeringAngleDeg);
      if (this.manualJoystick?.uartProfile === "legacy-uart") {
        // The real controller uses a 0.75 m/s steering reference inside its deadband.
        const reference = Math.abs(linear) <= 0.1 ? 0.75 : linear;
        const effectiveSteerDeg = Math.atan(MANUAL_ACKERMANN_WHEELBASE_M * angular / reference) * 180 / Math.PI;
        const command = adjustLegacyManualUart(linear, effectiveSteerDeg);
        linear = command.linear;
        angular = ackermannYawRateFromSteering(command.steeringReferenceMps, command.steeringAngleDeg);
      }
    }

    if (Math.abs(linear) < 1e-3) linear = 0;
    if (Math.abs(angular) < 1e-3) angular = 0;

    this.state = {
      ...this.state,
      manualCommand: {
        linearX: linear,
        angularZ: angular
      }
    };
    this.emit();

    if (!this.state.manualMode) return;
    try {
      await this.robotDispatcher.requestManualCommand(linear, angular, brake);
    } catch (error) {
      this.state = {
        ...this.state,
        lastStatus: `Manual command failed: ${String(error)}`
      };
      this.emit();
    }
  }
}
