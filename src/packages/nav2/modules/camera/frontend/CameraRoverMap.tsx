import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ModuleContext } from "../../../../../core/types/module";
import type { TelemetryService, TelemetrySnapshot } from "../../telemetry/service/impl/TelemetryService";
import type { MapRoute } from "../../map/frontend/mapRoute";
import { useRouteLayer } from "../../map/frontend/RouteLayer";
import robotMarkerUrl from "../../map/frontend/robot-marker.png";

type RobotPose = NonNullable<TelemetrySnapshot["robotPose"]>;

function RoverPosition({ pose, route }: { pose: RobotPose; route: MapRoute | null }): JSX.Element {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!element.current) return;
    const view = L.map(element.current, {
      zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
      touchZoom: false, boxZoom: false, keyboard: false, zoomSnap: 0.25
    });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxNativeZoom: 19, attribution: "Tiles © Esri"
    }).addTo(view);
    map.current = view;
    const observer = typeof ResizeObserver === "undefined" ? undefined
      : new ResizeObserver(() => view.invalidateSize({ pan: false }));
    observer?.observe(element.current);
    return () => {
      observer?.disconnect();
      view.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const view = map.current;
    if (!view) return;
    const center = L.latLng(pose.lat, pose.lon);
    // Keep the rover centered even when the route extends mostly to one side.
    const bounds = L.latLngBounds([]);
    for (const segment of route?.segments ?? []) {
      for (const [lat, lon] of segment.path) {
        bounds.extend([lat, lon]).extend([2 * pose.lat - lat, 2 * pose.lon - lon]);
      }
    }
    const zoom = bounds.isValid()
      ? Math.max(15, Math.min(19, view.getBoundsZoom(bounds, false, L.point(32, 46)))) : 17;
    view.setView(center, zoom, { animate: false });
  }, [pose.lat, pose.lon, route]);

  useRouteLayer(map, route, "follow");

  // The non-interactive map follows the rover, so its center is the rover position.
  const rotation = Number.isFinite(pose.headingDeg) ? 90 - pose.headingDeg : 90;
  return <div className="cv-rover-map-position">
    <div ref={element} className="cv-rover-map-canvas" />
    <div className="cv-rover-map-marker">
      <img src={robotMarkerUrl} alt="Posición del rover en el mapa" draggable={false}
        style={{ transform: `rotate(${rotation}deg)` }} />
    </div>
  </div>;
}

export function CameraRoverMap({ runtime, connected, route = null }: { runtime: ModuleContext; connected: boolean; route?: MapRoute | null }): JSX.Element {
  const [pose, setPose] = useState<RobotPose | null>(null);
  useEffect(() => {
    if (!connected || !runtime.services.has?.("service.telemetry")) return;
    const telemetry = runtime.services.getService<TelemetryService>("service.telemetry");
    return telemetry.subscribeTelemetry(({ robotPose }) => {
      const valid = robotPose && Math.abs(robotPose.lat) <= 90 && Math.abs(robotPose.lon) <= 180;
      setPose((previous) => valid
        ? previous?.lat === robotPose.lat && previous?.lon === robotPose.lon &&
          previous?.headingDeg === robotPose.headingDeg ? previous : robotPose
        : null);
    });
  }, [connected, runtime]);

  const next = route?.markers.find(marker => marker.target);
  return <section className="cv-rover-map" aria-label="Minimapa del rover">
    <header className="cv-grid-heading">
      <strong>{connected && route ? route.title : "Posición del rover"}</strong>
      {connected && next && <span>Hacia {next.label} de {route?.markers.length}</span>}
    </header>
    {connected && pose ? <RoverPosition pose={pose} route={route} /> :
      <div className="cv-rover-map-empty">{connected ? "Esperando posición del rover" : "Rover desconectado"}</div>}
  </section>;
}
