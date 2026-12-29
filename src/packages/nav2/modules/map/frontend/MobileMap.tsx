import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { TelemetrySnapshot } from "../../telemetry/service/impl/TelemetryService";
import type { MapRoute } from "./mapRoute";
import { RouteSummary, useRouteLayer } from "./RouteLayer";

export function MobileMap({ center, zoom, pose, route, compact }: {
  center: L.LatLngTuple;
  zoom: number;
  pose: TelemetrySnapshot["robotPose"];
  route: MapRoute | null;
  compact: boolean;
}): JSX.Element {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const position = useRef<L.CircleMarker | null>(null);
  const followedFirstFix = useRef(false);

  useEffect(() => {
    const instance = L.map(element.current!, {
      zoomControl: false, dragging: !compact, touchZoom: !compact,
      scrollWheelZoom: !compact, doubleClickZoom: !compact, keyboard: !compact,
      attributionControl: true, maxZoom: 22, zoomSnap: 0.25
    }).setView(center, zoom);
    if (!compact) L.control.zoom({ position: "bottomright" }).addTo(instance);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 22, maxNativeZoom: 19, attribution: "Tiles © Esri"
    }).addTo(instance);
    instance.createPane("robot").style.zIndex = "610";
    map.current = instance;
    followedFirstFix.current = false;
    const resize = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    resize.observe(element.current!);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = position.current = null;
    };
  }, [center, compact, zoom]);

  useRouteLayer(map, route, compact ? "minimap" : "mobile");
  const hasRoute = !!route?.segments.length;
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!pose) {
      position.current?.remove();
      position.current = null;
      return;
    }
    const point: L.LatLngTuple = [pose.lat, pose.lon];
    if (!position.current) {
      position.current = L.circleMarker(point, {
        pane: "robot", interactive: false, radius: compact ? 5 : 7, color: "#fff", weight: 2, fillColor: "#1677ff", fillOpacity: 1
      }).addTo(instance);
    }
    position.current.setLatLng(point).bringToFront();
    if ((compact && (!hasRoute || !instance.getBounds().pad(-0.12).contains(point))) || (!hasRoute && !followedFirstFix.current)) {
      instance.panTo(point, { animate: false });
      followedFirstFix.current = true;
    }
  }, [center, compact, pose, hasRoute, zoom]);

  return <>
    <div className="mobile-map" ref={element} aria-label={compact ? "Minimapa de ruta" : "Mapa de ruta"} />
    {!compact && route && <RouteSummary route={route} mapRef={map} mobile />}
  </>;
}
