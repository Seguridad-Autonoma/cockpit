import { useEffect } from "react";
import { act, fireEvent, render, screen, cleanup, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bootstrapApp } from "../core/bootstrap/bootstrapApp";
import type { ConnectionService } from "../packages/nav2/modules/navigation/service/impl/ConnectionService";
import type { CameraStreamStatus } from "../packages/nav2/shared/CameraStreamSurface";
import { SecondaryCameraTile } from "../packages/nav2/modules/camera/frontend/SecondaryCameraTile";
vi.mock("../packages/nav2/shared/CameraStreamSurface", () => ({
  CameraStreamSurface: ({ config, onStatusChange }: {
    config: { webrtcUrl: string };
    onStatusChange?: (status: CameraStreamStatus) => void;
  }) => {
    useEffect(() => {
      onStatusChange?.({ connected: true, connecting: false, error: "", lastFrameMs: Date.now(), transport: "webrtc" });
    }, [onStatusChange]);
    return <div data-testid="feed">{config.webrtcUrl}</div>;
  }
}));
afterEach(cleanup);
const config = { transport: "webrtc" as const, mjpegUrl: "", webrtcUrl: "primary", ptzRotationDeg: 0 as const, probeTimeoutMs: 3000, loadTimeoutMs: 7000 };
describe("secondary camera feeds", () => {
  it("does not open a missing reverse camera", () => {
    render(<SecondaryCameraTile title="Reversa" description="Trasera" config={config} url="" />);
    expect(screen.queryByTestId("feed")).toBeNull();
    expect(screen.getByText("Cámara pendiente de conectar")).toBeTruthy();
  });
  it("opens only the mobile URL when requested and releases it on stop", () => {
    render(<SecondaryCameraTile title="Móvil" description="Secundaria" config={config} url="mobile" />);
    expect(screen.queryByTestId("feed")).toBeNull();
    fireEvent.click(screen.getByText("Ver video"));
    expect(screen.getByTestId("feed").textContent).toBe("mobile");
    fireEvent.click(screen.getByText("Detener"));
    expect(screen.queryByTestId("feed")).toBeNull();
  });
  it("keeps reverse paused until requested and releases it on stop", () => {
    render(<SecondaryCameraTile title="Reversa" description="Trasera" config={config} url="rear" />);
    expect(screen.queryByTestId("feed")).toBeNull();
    fireEvent.click(screen.getByText("Ver video"));
    expect(screen.getByTestId("feed").textContent).toBe("rear");
    fireEvent.click(screen.getByText("Detener"));
    expect(screen.queryByTestId("feed")).toBeNull();
  });
  it("keeps paused feeds paused across quality changes and updates an active feed", () => {
    const view = render(<SecondaryCameraTile title="Móvil" description="Secundaria" config={config} url="mobile-saving" />);
    view.rerender(<SecondaryCameraTile title="Móvil" description="Secundaria" config={config} url="mobile-normal" />);
    expect(screen.queryByTestId("feed")).toBeNull();
    fireEvent.click(screen.getByText("Ver video"));
    expect(screen.getByTestId("feed").textContent).toBe("mobile-normal");
    view.rerender(<SecondaryCameraTile title="Móvil" description="Secundaria" config={config} url="mobile-saving" />);
    expect(screen.getByTestId("feed").textContent).toBe("mobile-saving");
  });

});

describe("live video requires a robot connection", () => {
  it.each([false, true])("gates the Cameras and Map feeds with operatorUser=%s", async (operatorUser) => {
    const runtime = await bootstrapApp({ operatorUser });
    const connection = runtime.getService<ConnectionService>("service.connection");
    connection.setPreset("real");
    const openTransport = vi.spyOn(runtime.transportManager, "connectTransport").mockResolvedValue(undefined);
    const closeTransport = vi.spyOn(runtime.transportManager, "disconnectTransport").mockResolvedValue(undefined);
    const cameras = runtime.contributions.get("nav2.workspace.camera");
    const map = runtime.contributions.get("nav2.workspace.map");
    if (cameras?.slot !== "workspace" || map?.slot !== "workspace") throw new Error("Missing camera or map workspace");
    render(<><div data-testid="cameras">{cameras.render()}</div><div data-testid="map">{map.render()}</div></>);
    const cameraPanel = within(screen.getByTestId("cameras"));
    const mapPanel = within(screen.getByTestId("map"));
    expect(cameraPanel.queryByRole("button", { name: "Ver video" })).toBeNull();
    expect(mapPanel.queryByRole("button", { name: "Start video" })).toBeNull();
    expect(screen.queryByTestId("feed")).toBeNull();

    openTransport.mockRejectedValueOnce(new Error("Conexión fallida"));
    await act(async () => { await expect(connection.connect()).rejects.toThrow("Conexión fallida"); });
    expect(cameraPanel.queryByRole("button", { name: "Ver video" })).toBeNull();
    expect(mapPanel.queryByRole("button", { name: "Start video" })).toBeNull();

    if (!operatorUser) {
      act(() => connection.setPreset("sim"));
      await act(async () => { await connection.connect(); });
      act(() => connection.setPreset("real"));
      expect(cameraPanel.queryByRole("button", { name: "Ver video" })).toBeNull();
      expect(mapPanel.queryByRole("button", { name: "Start video" })).toBeNull();
      await act(async () => { await connection.disconnect(); });
    }

    await act(async () => { await connection.connect(); });
    const playButtons = cameraPanel.getAllByRole("button", { name: "Ver video" });
    expect(playButtons).toHaveLength(3);
    playButtons.forEach((button) => fireEvent.click(button));
    fireEvent.click(mapPanel.getByRole("button", { name: "Start video" }));
    expect(screen.getAllByTestId("feed")).toHaveLength(4);

    const primary = within(cameraPanel.getByText("Panorámica").closest(".cv-camera-primary") as HTMLElement);
    expect(primary.getByText(/WEBRTC/)).toBeInTheDocument();
    fireEvent.click(primary.getByRole("button", { name: "Detener" }));
    expect(primary.queryByTestId("feed")).toBeNull();
    expect(screen.getAllByTestId("feed")).toHaveLength(3);
    fireEvent.click(primary.getByRole("button", { name: "Ver video" }));
    expect(primary.getByTestId("feed")).toBeInTheDocument();

    await act(async () => { await connection.disconnect(); });
    expect(screen.queryByTestId("feed")).toBeNull();
    expect(cameraPanel.queryByRole("button", { name: "Ver video" })).toBeNull();
    expect(mapPanel.queryByRole("button", { name: "Start video" })).toBeNull();
    openTransport.mockRestore();
    closeTransport.mockRestore();
  });
});
