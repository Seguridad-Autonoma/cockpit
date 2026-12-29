export type XY = [number, number];
export interface LiveMap {
  frame: string;
  origin: XY;
  width: number;
  height: number;
  png: string;
  pose: [number, number, number] | null;
  plan: XY[];
  keepouts: XY[][][];
}
export interface Paths {
  mission: XY[];
  chunk: XY[];
}
export interface NavScene {
  version: 1;
  stamp_ms: number;
  revision: string;
  extent: number;
  local: LiveMap & {
    pose: [number, number, number];
    hits: string;
    footprint: XY[];
    stop: XY[];
    polygons: Array<{ points: XY[]; closed: boolean }>;
  };
  overview: LiveMap | null;
  routes: { local: Paths; global?: Paths };
  diagnostic: {
    mode?: string;
    stop?: boolean;
    command?: number | null;
    failure?: string;
    monitor?: number;
    zone?: string;
  };
  route?: { current_target_index: number; expanded_waypoint_count: number; blocked_reason_code?: string };
  ages: Record<string, number>;
  retained: boolean;
}

function tuple(v: unknown, length: number) {
  return Array.isArray(v) && v.length === length && v.every(Number.isFinite);
}
function line(v: unknown) {
  return Array.isArray(v) && v.every((p) => tuple(p, 2));
}
function validMap(m: LiveMap, paths?: Paths) {
  return (
    m &&
    typeof m.frame === "string" &&
    tuple(m.origin, 2) &&
    (m.pose === null || tuple(m.pose, 3)) &&
    [m.width, m.height].every((v) => Number.isFinite(v) && v > 0) &&
    typeof m.png === "string" &&
    m.png.length &&
    line(m.plan) &&
    Array.isArray(m.keepouts) &&
    m.keepouts.every((zone) => Array.isArray(zone) && zone.every(line)) &&
    line(paths?.mission) &&
    line(paths?.chunk)
  );
}
export function parseScene(data: unknown, previous?: NavScene | null): NavScene {
  const s = data as NavScene;
  const routes = s?.routes ?? (previous && previous.revision === s?.revision ? previous.routes : undefined);
  if (
    !s ||
    s.version !== 1 ||
    !routes ||
    typeof s.revision !== "string" ||
    !Number.isFinite(s.stamp_ms) ||
    !Number.isFinite(s.extent) ||
    s.extent <= 0 ||
    !validMap(s.local, routes.local) ||
    !s.local.pose ||
    !line(s.local.footprint) ||
    !line(s.local.stop) ||
    typeof s.local.hits !== "string" ||
    !Array.isArray(s.local.polygons) ||
    !s.local.polygons.every((p) => p && line(p.points)) ||
    (s.overview !== null && !validMap(s.overview, routes.global)) ||
    !s.diagnostic ||
    (s.diagnostic.command != null && !Number.isFinite(s.diagnostic.command)) ||
    !s.ages ||
    !Object.values(s.ages).every(Number.isFinite)
  ) {
    throw new Error("Escena incompleta. Solicitando una captura completa.");
  }
  return { ...s, routes };
}

export interface View {
  span: number;
  center: XY;
  angle: number;
}

// Inverse transforms for both dragging and measurements. ROS Y points up.
export function project(view: View, [x, y]: XY): XY {
  const u = (x - view.center[0]) / view.span,
    v = (view.center[1] - y) / view.span;
  const c = Math.cos(view.angle),
    s = Math.sin(view.angle);
  return [0.5 + u * c - v * s, 0.5 + u * s + v * c];
}
export function unproject(view: View, [x, y]: XY): XY {
  const u = (x - 0.5) * view.span,
    v = (y - 0.5) * view.span;
  const c = Math.cos(view.angle),
    s = Math.sin(view.angle);
  return [view.center[0] + u * c + v * s, view.center[1] + u * s - v * c];
}
