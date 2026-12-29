import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import L from "leaflet";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bootstrapApp } from "../core/bootstrap/bootstrapApp";
import type { ConnectionService } from "../packages/nav2/modules/navigation/service/impl/ConnectionService";
import { MobileCockpit } from "../packages/nav2/modules/navigation/frontend/mobile/MobileCockpit";
import { CameraRoverMap } from "../packages/nav2/modules/camera/frontend/CameraRoverMap";
import type { TelemetryService } from "../packages/nav2/modules/telemetry/service/impl/TelemetryService";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function mapWorkspace() {
  const runtime = await bootstrapApp();
  const workspace = runtime.contributions.get("nav2.workspace.map");
  if (!workspace || workspace.slot !== "workspace") throw new Error("Map workspace not registered");
  const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher;
  const setView = vi.spyOn(L.Map.prototype, "setView");
  const pose = (lat: number, lon: number, headingDeg = 0) => act(() => {
    dispatcher.handleIncoming({ op: "robot_pose", robot_pose: { lat, lon, heading_deg: headingDeg } }, dispatcher.transportId);
  });
  const miniMap = () => {
    const maps = setView.mock.contexts as L.Map[];
    const map = maps.filter((item) => item.getContainer().isConnected && item.getContainer().closest(".map-mini-frame")).pop();
    if (!map) throw new Error("Live minimap not found");
    return map;
  };
  return { workspace, pose, miniMap };
}

function expectCenter(map: L.Map, lat: number, lon: number) {
  expect(map.getCenter().lat).toBeCloseTo(lat, 6);
  expect(map.getCenter().lng).toBeCloseTo(lon, 6);
}

describe("camera minimap robot tracking", () => {
  it("shares the robot's current target across Camera, Map and the mobile minimap without an editor route", async () => {
    const runtime = await bootstrapApp();
    const connection = runtime.getService<ConnectionService>("service.connection");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher;
    const camera = runtime.contributions.get("nav2.workspace.camera");
    const map = runtime.contributions.get("nav2.workspace.map");
    if (camera?.slot !== "workspace" || map?.slot !== "workspace") throw new Error("Missing map workspace");
    vi.spyOn(runtime.transportManager, "connectTransport").mockResolvedValue(undefined);
    vi.spyOn(runtime.transportManager, "disconnectTransport").mockResolvedValue(undefined);
    const preset = connection.getState().preset;
    connection.setPreset("sim");
    await connection.connect();
    const publish = (target: number) => act(() => dispatcher.handleIncoming({
      op: "state", robot_pose: { lat: -31.48, lon: -64.24 },
      route_mission: { active: true, status: "ACTIVE", current_target_index: target,
        mission_lats: [-31.48, -31.481, -31.482], mission_lons: [-64.24, -64.241, -64.242] }
    }, dispatcher.transportId));

    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    try {
      publish(1);
      const view = render(<>{camera.render()}{map.render()}<MobileCockpit runtime={runtime} progressiveSteering /></>);
      for (const index of [1, 2]) {
        publish(index);
        for (const selector of [".cv-rover-map", ".map-pane-canvas", ".mobile-inset-right"]) {
          expect(view.container.querySelector(selector + " .route-pin.target")?.textContent).toBe(String(index + 1));
        }
      }
      await act(() => connection.disconnect());
      expect(view.container.querySelector(".route-pin.target")).toBeNull();
      await act(() => connection.connect());
      expect(view.container.querySelector(".route-pin.target")).toBeNull();
      publish(0);
      expect(view.container.querySelector(".cv-rover-map .route-pin.target")?.textContent).toBe("1");
    } finally {
      cleanup();
      connection.setPreset(preset);
      vi.unstubAllGlobals();
    }
  });

  it("shows the centered rover marker over the map in the Cameras panel", async () => {
    const runtime = await bootstrapApp();
    const telemetry = runtime.getService<TelemetryService>("nav2.service.telemetry");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher;
    vi.spyOn(runtime.services, "has").mockReturnValue(true);
    vi.spyOn(runtime.services, "getService").mockReturnValue(telemetry);
    const panel = render(<CameraRoverMap runtime={runtime} connected />);
    const markerName = "Posición del rover en el mapa";
    expect(screen.queryByRole("img", { name: markerName })).toBeNull();
    act(() => dispatcher.handleIncoming({
      op: "robot_pose", robot_pose: { lat: -31.48, lon: -64.24, heading_deg: 45 }
    }, dispatcher.transportId));
    const marker = screen.getByRole("img", { name: markerName });
    expect(marker).toHaveStyle({ transform: "rotate(45deg)" });
    expect(marker.closest(".cv-rover-map-marker")?.previousElementSibling).toHaveClass("cv-rover-map-canvas");
    panel.rerender(<CameraRoverMap runtime={runtime} connected={false} />);
    expect(screen.queryByRole("img", { name: markerName })).toBeNull();
  });

  it("centers on the existing robot pose immediately and follows new poses without changing the main map preference", async () => {
    const { workspace, pose, miniMap } = await mapWorkspace();
    pose(-31.48, -64.24);
    render(<>{workspace.render()}</>);
    expect(screen.getByRole("button", { name: "Seguir al robot" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByTitle("Abrir cámara"));
    expectCenter(miniMap(), -31.48, -64.24);
    const icon = miniMap().getContainer().querySelector<HTMLElement>(".robot-icon");
    expect(icon).toHaveStyle({ transform: "rotate(90deg)" });
    pose(-31.4805, -64.2408, 45);
    expectCenter(miniMap(), -31.4805, -64.2408);
    expect(miniMap().getContainer().querySelector(".robot-icon")).toBe(icon);
    expect(icon).toHaveStyle({ transform: "rotate(45deg)" });

    fireEvent.click(screen.getByRole("button", { name: "Volver al mapa" }));
    expect(screen.getByRole("button", { name: "Seguir al robot" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByTitle("Abrir cámara"));
    expectCenter(miniMap(), -31.4805, -64.2408);
  });

  it("waits for telemetry when expanded before the first robot pose", async () => {
    const { workspace, pose, miniMap } = await mapWorkspace();
    render(<>{workspace.render()}</>);
    fireEvent.click(screen.getByTitle("Abrir cámara"));
    expect(document.querySelector(".map-mini-frame .robot-icon")).toBeNull();
    pose(-31.49, -64.25);
    expectCenter(miniMap(), -31.49, -64.25);
    expect(document.querySelector(".map-mini-frame .robot-icon")).not.toBeNull();
  });
});
