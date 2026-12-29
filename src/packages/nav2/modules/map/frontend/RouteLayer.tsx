import { useEffect, useMemo, useRef, type RefObject } from "react";
import L from "leaflet";
import type { MapRoute } from "./mapRoute";
import "./routeLayer.css";

const colors = { route: "#49f5cd", previous: "#ced9e3", depart: "#ffe398", return: "#9ddfff" };
const gold = "#ffcb4b";

function fit(map: L.Map, route: MapRoute, compact: boolean, mobile: boolean) {
  const bounds = L.latLngBounds(route.segments.flatMap(segment => segment.path));
  if (!bounds.isValid() || !map.getSize().x || !map.getSize().y) return;
  const { x, y } = map.getSize();
  const right = !mobile && !compact && x > 700 ? 290 : 20;
  map.fitBounds(bounds, {
    animate: false, maxZoom: compact ? 19 : 21,
    paddingTopLeft: compact ? [10, 10] : mobile ? [x * 0.37 + 16, 50] : [42, Math.min(92, y * 0.25)],
    paddingBottomRight: compact ? [10, 20] : [mobile ? 48 : right, Math.min(66, y * 0.2)]
  });
}

function draw(map: L.Map, layer: L.LayerGroup, route: MapRoute, compact: boolean, mobile: boolean) {
  layer.clearLayers();
  for (const { path, kind } of route.segments) {
    if (path.length < 2) continue;
    const weight = compact ? 2.5 : 4;
    const dashArray = kind === "previous" ? "5 6" : undefined;
    L.polyline(path, { interactive: false, color: "#102533", weight: weight + 3, opacity: 0.76, dashArray }).addTo(layer);
    L.polyline(path, { interactive: false, color: colors[kind], weight, opacity: 1, dashArray }).addTo(layer);
  }
  if (!mobile && !compact && !route.live) return; // The desktop editor supplies draggable markers.
  const occupied = new Set<string>();
  const size = compact ? 15 : mobile ? 21 : 24;
  // Reserve space for the target first. Crowded points stay visible as dots.
  for (const marker of [...route.markers].sort((a, b) => Number(b.target) - Number(a.target))) {
    const { point, target, previous, label } = marker;
    const pixel = map.project(point);
    const col = Math.floor(pixel.x / size), row = Math.floor(pixel.y / size);
    const cells = [col, col + 1].flatMap(x => [row, row + 1].map(y => x + "/" + y));
    if (!target && (compact || cells.some(key => occupied.has(key)))) {
      L.circleMarker(point, { radius: compact ? 3 : 4, color: "#102533", weight: 1.5,
        fillColor: previous ? colors.previous : colors.route, fillOpacity: 1, interactive: false }).addTo(layer);
      continue;
    }
    cells.forEach(key => occupied.add(key));
    const diameter = size + (target ? 4 : 0) + Math.max(0, label.length - 2) * 6;
    L.marker(point, {
      interactive: false, keyboard: false, zIndexOffset: target ? 500 : 0,
      icon: L.divIcon({
        className: "route-pin" + (target ? " target" : previous ? " previous" : "") + (compact ? " small" : ""),
        iconSize: [diameter, diameter], html: label
      })
    }).addTo(layer);
  }
  if (route.intermediateTarget) {
    L.circleMarker(route.intermediateTarget, { radius: compact ? 4 : 6, color: "#132a36", weight: 2,
      fillColor: gold, fillOpacity: 1, interactive: false }).addTo(layer);
  }
}

export function useRouteLayer(mapRef: RefObject<L.Map>, route: MapRoute | null,
  mode: "desktop" | "mobile" | "minimap" | "follow") {
  const compact = mode === "minimap" || mode === "follow";
  const mobile = mode === "mobile" || mode === "minimap";
  const key = useMemo(() => JSON.stringify(route), [route]);
  const last = useRef<{ map: L.Map; key: string; geometry: string; layer: L.LayerGroup; redraw: () => void }>();
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const old = last.current;
    if (old?.map === map && old.key === key) return;
    if (old) {
      old.map.off("zoomend", old.redraw);
      old.layer.remove();
      last.current = undefined;
    }
    if (!route) return;
    const geometry = JSON.stringify([route.live, route.markers.map(marker => marker.point)]);
    if (mode !== "follow" && (mobile || route.live) && (old?.map !== map || old.geometry !== geometry)) {
      fit(map, route, compact, mobile);
    }
    const layer = L.layerGroup().addTo(map);
    const redraw = () => draw(map, layer, route, compact, mobile);
    redraw();
    map.on("zoomend", redraw);
    last.current = { map, key, geometry, layer, redraw };
  });
}

export function RouteSummary({ route, mapRef, mobile, onFit }: {
  route: MapRoute; mapRef: RefObject<L.Map>; mobile: boolean; onFit?: () => void;
}) {
  const next = route.markers.find(marker => marker.target);
  return <button className="route-summary" type="button" disabled={!route.segments.length} title="Ver recorrido completo"
    onClick={() => {
      onFit?.();
      if (mapRef.current) fit(mapRef.current, route, false, mobile);
    }}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/>
    </svg>
    {route.title}
    {next && <span>Hacia {next.label} de {route.markers.length}</span>}
  </button>;
}
