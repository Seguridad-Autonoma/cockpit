import type { GoalInput, NavigationState, RouteMissionWaypoint } from "../../navigation/service/impl/NavigationService";
import { isRouteMissionTerminal } from "../../navigation/routeMissionActivity";

type Coordinate = [number, number];
type RouteSource = Pick<NavigationState, "routeMission" | "patrolMission" | "waypoints" | "loopRoute" | "patrolMissionProfile">;
export interface MapRoute {
  live: boolean;
  title: string;
  segments: { path: Coordinate[]; kind: "route" | "previous" | "depart" | "return" }[];
  markers: { point: Coordinate; label: string; previous: boolean; target: boolean }[];
  intermediateTarget?: Coordinate;
}

function coordinate(point: GoalInput): Coordinate {
  return [point.x, point.y];
}

export function mapRoute(nav: RouteSource, connected: boolean): MapRoute | null {
  const { routeMission: route, patrolMission: patrol } = nav;
  const executing = connected && (route.active || route.paused) && !isRouteMissionTerminal(route);
  const patrolling = connected && (patrol.active || patrol.phase === "paused");
  const live = executing || patrolling;
  if (!live && !nav.waypoints.length) return null;
  const paused = live && (route.paused || patrol.phase === "paused");
  const title = !live ? "Vista previa" : paused ? "En pausa" : patrolling ? "Patrulla" : "Ruta activa";
  const result: MapRoute = { live, title, segments: [], markers: [] };
  function line(points: GoalInput[], closed: boolean, kind: MapRoute["segments"][number]["kind"]) {
    if (!points.length) return;
    const path = points.map(coordinate);
    if (closed && path.length > 1) path.push(path[0]);
    result.segments.push({ path, kind });
  }

  const profile = patrolling ? patrol : nav.patrolMissionProfile;
  const full = executing && route.missionWaypoints.length > 0;
  let points: RouteMissionWaypoint[];
  if (full) {
    points = route.missionWaypoints;
    const start = route.currentStartIndex;
    // A loop can wrap, so the beginning is still ahead on the next lap.
    const split = !route.loop && start > 1 && start < points.length ? start - 1 : 0;
    if (split) line(points.slice(0, split + 1), false, "previous");
    line(points.slice(split), route.loop, "route");
  } else if (patrolling && patrol.activeChunkWaypoints.length) {
    points = patrol.activeChunkWaypoints;
    line(points, patrol.phase === "loop_main", "route");
  } else if ((patrolling || !live) && profile.loopWaypoints.length) {
    line(profile.loopWaypoints, true, "route");
    line(profile.departWaypoints, false, "depart");
    line(profile.returnWaypoints, false, "return");
    points = live ? profile.loopWaypoints : nav.waypoints;
  } else if (live) {
    points = executing ? route.activeChunkWaypoints : [];
    line(points, false, "route");
    result.title += points.length ? " · Tramo" : " · Sin trazado";
  } else {
    points = nav.waypoints;
    line(points, nav.loopRoute, "route");
  }

  // Only full route indices refer to the expanded array. The operator sees
  // checkpoint numbers, never a new waypoint number for an interpolation.
  const target = full ? route.currentTargetIndex : -1;
  let next = -1;
  if (points[target]) {
    if (points[target].inputIndex === -1) result.intermediateTarget = coordinate(points[target]);
    next = points.findIndex((point, i) => i >= target && point.inputIndex !== -1);
    if (next === -1 && route.loop) next = points.findIndex(point => point.inputIndex !== -1);
  }
  points.forEach((point, i) => {
    if (point.inputIndex === -1) return;
    const label = point.role === "home" ? "H" : String((point.inputIndex ?? result.markers.length) + 1);
    result.markers.push({ point: coordinate(point), label, target: next === i,
      previous: full && !route.loop && i < route.currentStartIndex && i !== next });
  });
  return result;
}
