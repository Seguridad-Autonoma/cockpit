import { robotRouteLibraryFixture } from "./robotRouteLibraryFixture";
import type { RobotDispatcher } from "../packages/nav2/modules/navigation/dispatcher/impl/RobotDispatcher";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bootstrapApp } from "../core/bootstrap/bootstrapApp";
import { NavigationService } from "../packages/nav2/modules/navigation/service/impl/NavigationService";

function installLocalStorageMock(): void {
  const values = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
      key: (index: number) => Array.from(values.keys())[index] ?? null,
      get length() { return values.size; }
    }
  });
}

describe("navigation sidebar and route editor", () => {
  it("keeps the sidebar focused on the current route and mission controls", async () => {
    const runtime = await bootstrapApp();
    const navigationSidebar = runtime.contributions.get("nav2.sidebar.navigation");
    const routeEditor = runtime.contributions.get("nav2.workspace.route-editor");
    expect(navigationSidebar?.slot).toBe("sidebar");
    if (!routeEditor || routeEditor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    expect(routeEditor.label).toBe("Editor de rutas");
    if (!navigationSidebar || navigationSidebar.slot !== "sidebar") {
      throw new Error("Navigation sidebar contribution not registered");
    }

    render(<>{navigationSidebar.render()}</>);

    expect(screen.getByText("CONTROL MANUAL")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PERFIL DE NAVEGACIÓN" })).toBeInTheDocument();
    const automaticRoute = screen.getByRole("button", { name: /^MANEJO AUTOMÁTICO/ });
    expect(automaticRoute).toHaveAttribute("aria-expanded", "true");
    expect(fireEvent.wheel(automaticRoute, { deltaY: 120 })).toBe(true);
    expect(automaticRoute).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(automaticRoute);
    expect(automaticRoute).toHaveAttribute("aria-expanded", "false");
    expect(fireEvent.wheel(automaticRoute, { deltaY: -120 })).toBe(true);
    expect(automaticRoute).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(automaticRoute);
    expect(screen.getByText("Sin ruta seleccionada")).toBeInTheDocument();
    expect(screen.getByText("EDITAR / AÑADIR PUNTOS")).toBeInTheDocument();
    expect(screen.getByText("Añade al menos 2 puntos desde el editor.")).toBeInTheDocument();
    expect(screen.getByText("INICIAR RUTA").closest("button")).toBeDisabled();
    expect(screen.getByText("INICIAR PATRULLA").closest("button")).toBeDisabled();
    expect(screen.queryByText("CANCELAR MISIÓN")).not.toBeInTheDocument();
    expect(screen.queryByText("WAYPOINTS")).not.toBeInTheDocument();
    expect(screen.queryByText("WAYPOINT TOOLS")).not.toBeInTheDocument();
    expect(screen.queryByText("ADD WAYPOINT")).not.toBeInTheDocument();
    expect(screen.queryByText("SELECT ALL")).not.toBeInTheDocument();

    const execute = vi.spyOn(runtime.commands, "execute").mockResolvedValue(undefined);
    fireEvent.click(screen.getByText("EDITAR / AÑADIR PUNTOS").closest("button") as HTMLButtonElement);
    expect(execute).toHaveBeenCalledWith("cockpit.shell.openWorkspace", "workspace.route-editor");

    fireEvent.change(screen.getByLabelText("Velocidad lineal"), { target: { value: "2.4" } });
    fireEvent.change(screen.getByLabelText("Ángulo de giro / radio de giro"), { target: { value: "24" } });
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    expect(navigationService.getState().manualLinearSpeed).toBe(2.4);
    expect(navigationService.getState().manualSteeringAngleDeg).toBe(24);
  });

  it.each([false, true])("keeps one current-route panel and saved-route access with operatorUser=%s", async (operatorUser) => {
    const runtime = await bootstrapApp({ operatorUser });
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!sidebar || sidebar.slot !== "sidebar") throw new Error("Navigation sidebar contribution not registered");
    render(<>{sidebar.render()}</>);

    const automatic = screen.getByRole("button", { name: /^MANEJO AUTOMÁTICO/ }).closest("section");
    expect(automatic).toContainElement(screen.getByRole("combobox", { name: "Abrir ruta guardada" }));
    expect(automatic).toContainElement(screen.getByText("INICIAR RUTA"));
    const startPatrol = screen.queryByRole("button", { name: /INICIAR PATRULLA/ });
    if (operatorUser) expect(startPatrol).not.toBeInTheDocument();
    else expect(automatic).toContainElement(startPatrol);
    expect(screen.getAllByText("EDITAR / AÑADIR PUNTOS")).toHaveLength(1);
    expect(screen.getByRole("combobox", { name: "Abrir ruta guardada" })).toBeDisabled();
    expect(screen.getByText("MANEJO AUTOMÁTICO")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /bloquear controles/i })).not.toBeInTheDocument();
  });

  it("shows the complete saved-route list above the waypoint editor", async () => {
    installLocalStorageMock();
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const library = robotRouteLibraryFixture();
    library.attach(runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher);
    navigationService.setRouteLibraryConnection(true, "robot");
    await navigationService.refreshSavedRoutes();
    const routeNames = ["PatrullaSencillaPolo", "Ruta bien1", "test real polo", "test1", "test2", "test3", "test4"];
    await act(async () => {
      navigationService.queueWaypoint({ x: 10, y: 10 });
      for (const name of routeNames) await navigationService.saveNamedRoute(name);
    });

    await act(async () => { render(<>{editor.render()}</>); });

    const savedRoutes = (await screen.findByText(`Rutas guardadas en el robot (${routeNames.length})`)).closest("details");
    expect(savedRoutes).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText(`Rutas guardadas en el robot (${routeNames.length})`));
    for (const name of routeNames) expect(savedRoutes).toHaveTextContent(name);
    const routePicker = screen.getByRole("combobox", { name: "Abrir ruta guardada" }) as HTMLSelectElement;
    expect(Array.from(routePicker.options).map((option) => option.value).filter(Boolean)).toEqual(routeNames);
  });

  it.each([false, true])("uses the same global control-lock labels with operatorUser=%s", async (operatorUser) => {
    const runtime = await bootstrapApp({ operatorUser });
    const toolbar = runtime.contributions.get("nav2.toolbar.control-lock");
    if (toolbar?.slot !== "toolbar" || !toolbar.renderCenter) throw new Error("Control lock toolbar not registered");
    render(<>{toolbar.renderCenter()}</>);
    expect(screen.getByRole("button", { name: "Desbloquear controles" })).toBeDisabled();

    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const connectionService = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    act(() => connectionService.applyTransportStatus({ connected: true, intentional: false, reason: "" }));

    const unlock = vi.spyOn(navigationService, "unlockControls").mockImplementation(async () => {
      navigationService.applyLocalControlLock(false, "unlocked");
    });
    const lock = vi.spyOn(navigationService, "lockControls").mockImplementation(async () => {
      navigationService.applyLocalControlLock(true, "locked");
    });
    fireEvent.click(screen.getByRole("button", { name: "Desbloquear controles" }));
    await waitFor(() => expect(unlock).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Bloquear controles" }));
    await waitFor(() => expect(lock).toHaveBeenCalledOnce());
  });

  it("offers remote stop with locked controls only when the server advertises it", async () => {
    const runtime = await bootstrapApp({ operatorUser: true });
    const toolbar = runtime.contributions.get("nav2.toolbar.control-lock");
    if (toolbar?.slot !== "toolbar" || !toolbar.renderCenter) throw new Error("Control lock toolbar not registered");

    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
    const connection = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    render(<>{toolbar.renderCenter()}</>);
    act(() => connection.applyTransportStatus({ connected: true, intentional: false, reason: "" }));
    expect(screen.queryByRole("button", { name: "Detener robot" })).not.toBeInTheDocument();
    act(() => dispatcher.handleIncoming({ op: "state", remote_stop_enabled: true }, dispatcher.transportId));

    const stop = screen.getByRole("button", { name: "Detener robot" });
    expect(screen.getByRole("button", { name: "Desbloquear controles" })).toBeEnabled();
    const request = vi.spyOn(dispatcher, "requestRemoteStop")
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce({ op: "ack", request: "activate_remote_stop", ok: true });
    fireEvent.click(stop);
    expect(stop).toBeDisabled();
    expect(await screen.findByText("Parada sin confirmar")).toBeInTheDocument();
    fireEvent.click(stop);
    expect(await screen.findByText("Orden aceptada")).toBeInTheDocument();
    expect(stop).toHaveTextContent(/^Detener robot$/);
    expect(stop).toHaveAttribute("data-engaged", "true");
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Desbloquear controles" })).toBeEnabled();

    act(() => dispatcher.handleIncoming({
      op: "state", remote_stop_enabled: true, remote_stop_status: "rearm_available"
    }, dispatcher.transportId));
    const rearm = screen.getByRole("button", { name: "Rearmar" });
    expect(rearm).toBeDisabled();
    expect(rearm).toHaveTextContent(/^Rearmar$/);
    const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => navigation.applyLocalControlLock(false, "operator"));
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const rearmRequest = vi.spyOn(dispatcher, "requestRemoteRearm")
      .mockResolvedValue({ op: "ack", request: "rearm_remote_stop", ok: true });
    try {
      fireEvent.click(rearm);
      expect(rearmRequest).not.toHaveBeenCalled();
      fireEvent.click(rearm);
      expect(await screen.findByRole("button", { name: "Detener robot" })).toBeEnabled();
      expect(rearmRequest).toHaveBeenCalledOnce();
    } finally {
      confirm.mockRestore();
    }

    act(() => connection.applyTransportStatus({ connected: false, intentional: false, reason: "" }));
    expect(screen.queryByRole("button", { name: "Detener robot" })).not.toBeInTheDocument();
  });

  it("requires recovered link and control before requesting continuation", async () => {
    const runtime = await bootstrapApp({ operatorUser: true });
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (sidebar?.slot !== "sidebar") throw new Error("Navigation sidebar not registered");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
    const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const connection = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    const resume = vi.spyOn(dispatcher, "requestResumeRemoteLink")
      .mockResolvedValue({ op: "ack", request: "resume_remote_link", ok: true });
    render(<>{sidebar.render()}</>);
    act(() => connection.applyTransportStatus({ connected: true, intentional: false, reason: "" }));
    const state = (status: string) =>
      dispatcher.handleIncoming({ op: "state", remote_link_status: status }, dispatcher.transportId);
    act(() => state("paused"));
    const button = screen.getByRole("button", { name: "CONTINUAR" });
    expect(button).toBeDisabled();
    act(() => state("resume_available"));
    expect(button).toBeDisabled();
    act(() => navigation.applyLocalControlLock(false, "operator"));
    fireEvent.click(button);
    await waitFor(() => expect(resume).toHaveBeenCalledOnce());
  });

  it("shows only the simple-route action when a regular route can run", async () => {
    const runtime = await bootstrapApp();
    const navigationSidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!navigationSidebar || navigationSidebar.slot !== "sidebar") throw new Error("Navigation sidebar contribution not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 10 });
      navigationService.queueWaypoint({ x: 20, y: 20 });
    });

    render(<>{navigationSidebar.render()}</>);

    expect(screen.getByText("INICIAR RUTA").closest("button")).toBeEnabled();
    expect(screen.getByText("INICIAR PATRULLA").closest("button")).toBeDisabled();
    expect(screen.queryByText("CANCELAR MISIÓN")).not.toBeInTheDocument();
    expect(screen.queryByText("VOLVER A HOME")).not.toBeInTheDocument();
  });

  it.each(["route", "patrol"] as const)("offers a new %s start while paused", async (kind) => {
    const runtime = await bootstrapApp();
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!sidebar || sidebar.slot !== "sidebar") throw new Error("Navigation sidebar not registered");
    const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const connection = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
    const send = kind === "patrol"
      ? vi.spyOn(navigation, "sendPatrolMission")
          .mockResolvedValueOnce({ inputCount: 2, expandedCount: 2, preparationId: 7 })
          .mockResolvedValueOnce({ inputCount: 2, expandedCount: 2, preparationId: 8 })
      : vi.spyOn(navigation, "sendRouteMission").mockResolvedValue({ inputCount: 2, expandedCount: 2, preparationId: 7, loopRoute: false });
    const cancelRoute = vi.spyOn(navigation, "cancelRouteMission").mockResolvedValue(undefined);
    const cancelPatrol = vi.spyOn(navigation, "cancelPatrolMission").mockResolvedValue(undefined);
    connection.applyTransportStatus({ connected: true, intentional: false, reason: "" });
    navigation.applyLocalControlLock(false, "SIM_BACKEND");
    navigation.queueWaypoint({ x: 10, y: 10 });
    navigation.queueWaypoint({ x: 20, y: 20 });
    if (kind === "patrol") {
      navigation.queueWaypoint({ x: 30, y: 30, role: "home" });
      navigation.useQueuedWaypointsAsPatrolLoop();
      navigation.toggleWaypointSelection(0);
      navigation.setPatrolDepartEntryFromSelected();
    }
    const publish = (paused: boolean, manual = false, preparationStatus = "", preparationId = 6) => act(() => {
      dispatcher.handleIncoming({
        op: "state",
        manual_enabled: manual,
        route_mission: { active: !paused, paused, status: paused ? "PAUSED" : "ACTIVE" },
        ...(kind === "patrol" ? { patrol_mission: {
          active: !paused, phase: paused ? "paused" : "loop_main",
          mission_id: paused ? "old" : "active",
          preparation_id: preparationId, preparation_status: preparationStatus,
          preparation_rejection: "Fallo de preparación"
        } } : {})
      }, dispatcher.transportId);
    });
    render(<>{sidebar.render()}</>);
    publish(false);
    const name = kind === "patrol" ? /INICIAR PATRULLA/ : /INICIAR RUTA/;
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    publish(true, true);
    expect(navigation.getState().manualMode).toBe(false);
    expect(screen.getByText(kind === "patrol" ? "Patrulla pausada" : "Ruta pausada")).toBeVisible();
    const start = screen.getByRole("button", { name });
    expect(start).toBeEnabled();
    fireEvent.click(start);
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(start).toBeDisabled();
    fireEvent.click(start);
    expect(send).toHaveBeenCalledOnce();
    expect(cancelRoute).not.toHaveBeenCalled();
    expect(cancelPatrol).not.toHaveBeenCalled();
    if (kind === "patrol") {
      publish(true, false, "rejected", 6);
      expect(start).toBeDisabled();
      publish(true, false, "rejected", 7);
      expect(screen.getByText("Fallo de preparación")).toBeVisible();
      expect(start).toBeEnabled();
      fireEvent.click(start);
      await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
      publish(false, false, "accepted", 8);
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: /CANCELAR MISIÓN/ }));
    await waitFor(() => expect(kind === "patrol" ? cancelPatrol : cancelRoute).toHaveBeenCalledOnce());
    navigation.stopControlHeartbeat();
  });

  it.each(["nav_event", "state"])("shows preparation and explains a matching rejection via %s", async (op) => {
    const runtime = await bootstrapApp();
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!sidebar || sidebar.slot !== "sidebar") throw new Error("Navigation sidebar not registered");
    const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const connection = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
    const send = vi.spyOn(navigation, "sendRouteMission").mockResolvedValue({
      inputCount: 2, expandedCount: 2, loopRoute: true, preparationId: 7
    });
    connection.applyTransportStatus({ connected: true, intentional: false, reason: "" });
    navigation.applyLocalControlLock(false, "SIM_BACKEND");
    navigation.queueWaypoint({ x: 10, y: 10 });
    navigation.queueWaypoint({ x: 20, y: 20 });

    render(<>{sidebar.render()}</>);
    fireEvent.click(screen.getByRole("button", { name: /INICIAR RUTA/ }));
    expect(screen.getByText("Preparando ruta…")).toBeInTheDocument();
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    const publishRejection = (id: number) => act(() => {
      const message = op === "state" ? {
        op,
        route_mission: { preparation_id: id, preparation_rejection: "no_near_segment" }
      } : {
        op,
        component: "route_executor",
        code: "ROUTE_ANCHOR_REJECTED",
        details: [{ key: "preparation_id", value: String(id) }, { key: "reason", value: "no_near_segment" }]
      };
      dispatcher.handleIncoming(message, dispatcher.transportId);
    });
    publishRejection(6);
    expect(screen.getByText("Preparando ruta…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /INICIAR RUTA/ })).toBeDisabled();
    expect(screen.queryByText(/La ruta en bucle no arrancó/)).not.toBeInTheDocument();

    publishRejection(7);
    expect(await screen.findByText(/desmarca «Repetir la ruta al terminar»/)).toHaveAttribute("role", "alert");
    expect(screen.queryByText("Preparando ruta…")).not.toBeInTheDocument();
    navigation.stopControlHeartbeat();
  });

  it("allows a route restart after cancellation supersedes its preparation", async () => {
    const runtime = await bootstrapApp();
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!sidebar || sidebar.slot !== "sidebar") throw new Error("Navigation sidebar not registered");
    const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const connection = runtime.services.getService<{
      applyTransportStatus: (status: { connected: boolean; intentional: boolean; reason: string }) => void;
    }>("nav2.service.connection");
    const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
    const send = vi.spyOn(navigation, "sendRouteMission")
      .mockResolvedValueOnce({ inputCount: 2, expandedCount: 2, loopRoute: true, preparationId: 7 })
      .mockResolvedValueOnce({ inputCount: 2, expandedCount: 2, loopRoute: true, preparationId: 9 });
    connection.applyTransportStatus({ connected: true, intentional: false, reason: "" });
    navigation.applyLocalControlLock(false, "SIM_BACKEND");
    navigation.queueWaypoint({ x: 10, y: 10 });
    navigation.queueWaypoint({ x: 20, y: 20 });

    render(<>{sidebar.render()}</>);
    fireEvent.click(screen.getByRole("button", { name: /INICIAR RUTA/ }));
    act(() => {
      dispatcher.handleIncoming({
        op: "nav_event",
        component: "route_executor",
        code: "ROUTE_PREPARATION_COMPLETED",
        details: [{ key: "preparation_id", value: "7" }]
      }, dispatcher.transportId);
    });
    expect(await screen.findByText("Ruta iniciada.")).toBeInTheDocument();
    act(() => {
      dispatcher.handleIncoming({
        op: "state",
        route_mission: { preparation_id: 8, status: "CANCELLED", active: false }
      }, dispatcher.transportId);
    });
    const restart = screen.getByRole("button", { name: /INICIAR RUTA/ });
    expect(restart).toBeEnabled();
    expect(screen.queryByText("Ruta iniciada.")).not.toBeInTheDocument();
    fireEvent.click(restart);
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    navigation.stopControlHeartbeat();
  });

  it("shows the empty state and opens the map to place the first point", async () => {
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => navigationService.applyLocalControlLock(false, "SIM_BACKEND"));
    const execute = vi.spyOn(runtime.commands, "execute").mockResolvedValue(undefined);

    await act(async () => { render(<>{editor.render()}</>); });
    expect(screen.getByText("Todavía no hay puntos")).toBeInTheDocument();
    expect(screen.getByText("Para crear una ruta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Añadir primer punto en el mapa" }));

    await waitFor(() => expect(navigationService.getState().routeEditor.insertionAfterIndex).toBe(-1));
    expect(execute).toHaveBeenCalledWith("cockpit.shell.openWorkspace", "workspace.map");
  });

  it("starts a new route draft without deleting or overwriting the saved route", async () => {
    installLocalStorageMock();
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    const library = robotRouteLibraryFixture();
    library.attach(runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher);
    navigationService.setRouteLibraryConnection(true, "robot");
    await navigationService.refreshSavedRoutes();
    await act(async () => {
      navigationService.queueWaypoint({ x: 10, y: 20 });
      await navigationService.saveNamedRoute("Ruta original");
    });
    await act(async () => { render(<>{editor.render()}</>); });

    fireEvent.click(screen.getByRole("button", { name: "Nueva ruta" }));
    await waitFor(() => expect(screen.getByText("Todavía no hay puntos")).toBeInTheDocument());
    expect(navigationService.getState().routeEditor.activeRouteName).toBeNull();
    expect(navigationService.getState().savedRouteNames).toContain("Ruta original");
    expect(navigationService.getState().routeEditor.dirty).toBe(false);
    expect(screen.getByRole("combobox", { name: "Abrir ruta guardada" })).toHaveTextContent("Ruta original");
    await act(async () => {
      navigationService.setRouteLibraryConnection(false, "robot");
      navigationService.setRouteLibraryConnection(true, "robot");
      await navigationService.refreshSavedRoutes();
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Abrir ruta guardada" }), {
      target: { value: "Ruta original" }
    });
    await waitFor(() => expect(navigationService.getState().routeEditor.activeRouteName).toBe("Ruta original"));
    expect(navigationService.getState().waypoints).toHaveLength(1);
  });

  it("keeps point actions beside a compact list and inserts after the selection", async () => {
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 20 });
      navigationService.queueWaypoint({ x: 11, y: 21 });
    });
    const originalIds = navigationService.getState().waypoints.map((waypoint) => waypoint.localId);
    const execute = vi.spyOn(runtime.commands, "execute").mockResolvedValue(undefined);

    await act(async () => { render(<>{editor.render()}</>); });
    expect(screen.queryByText("Opciones del punto 1")).not.toBeInTheDocument();
    expect(document.querySelectorAll(".route-editor-insertion-slot")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /Punto 1.*10\.000000/ }));
    const panel = screen.getByLabelText("Opciones del punto 1");
    expect(panel.parentElement).toHaveClass("route-editor-waypoint-layout");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Ángulo de orientación fija en grados" }), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar orientación fija" }));
    expect(navigationService.getState().waypoints[0].yawDeg).toBe(90);
    fireEvent.click(screen.getByRole("button", { name: "Usar orientación automática" }));
    expect(navigationService.getState().waypoints[0].yawDeg).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Insertar entre 1 y 2 en el mapa" }));
    await waitFor(() => expect(navigationService.getState().routeEditor.insertionAfterIndex).toBe(0));
    expect(execute).toHaveBeenCalledWith("cockpit.shell.openWorkspace", "workspace.map");

    act(() => navigationService.insertWaypoint(1, { x: 10.5, y: 20.5 }));
    const state = navigationService.getState();
    expect(state.waypoints.map((waypoint) => waypoint.localId)).toEqual([
      originalIds[0], state.waypoints[1]?.localId, originalIds[1]
    ]);
    expect(state.selectedWaypointIndexes).toEqual([1]);
    expect(state.routeEditor.dirty).toBe(true);
  });

  it("restores area selection and actions for several selected points", async () => {
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 20 });
      navigationService.queueWaypoint({ x: 11, y: 21 });
      navigationService.queueWaypoint({ x: 12, y: 22 });
    });
    const execute = vi.spyOn(runtime.commands, "execute").mockResolvedValue(undefined);
    await act(async () => { render(<>{editor.render()}</>); });

    fireEvent.click(screen.getByRole("button", { name: "Seleccionar área en el mapa" }));
    await waitFor(() => expect(navigationService.getState().waypointSelectionMode).toBe(true));
    expect(execute).toHaveBeenCalledWith("cockpit.shell.openWorkspace", "workspace.map");

    act(() => navigationService.setWaypointSelection([0, 1], "replace"));
    const panel = screen.getByLabelText("Opciones de puntos");
    expect(panel).toHaveTextContent("2 puntos seleccionados");
    expect(screen.getByRole("button", { name: "Eliminar 2 puntos…" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Usar perfil rural" }));
    expect(navigationService.getState().waypoints[0].actions).toEqual(expect.arrayContaining([expect.objectContaining({ profile: "rural" })]));
    expect(navigationService.getState().waypoints[1].actions).toEqual(expect.arrayContaining([expect.objectContaining({ profile: "rural" })]));
    expect(navigationService.getState().waypoints[2].actions ?? []).toEqual([]);
  });

  it("keeps patrol segment insertion tied to that segment's order", async () => {
    const runtime = await bootstrapApp();
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!editor || editor.slot !== "workspace") throw new Error("Route editor workspace not registered");
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 10 });
      navigationService.queueWaypoint({ x: 20, y: 20 });
      navigationService.queueWaypoint({ x: 30, y: 30 });
      navigationService.useQueuedWaypointsAsPatrolLoop();
      navigationService.reorderPatrolSegment("loop", 1, 0);
    });
    const originalIds = navigationService.getState().waypoints.map((waypoint) => waypoint.localId);
    const execute = vi.spyOn(runtime.commands, "execute").mockResolvedValue(undefined);

    await act(async () => { render(<>{editor.render()}</>); });
    fireEvent.click(screen.getByRole("list", { name: "Puntos de la ruta" }).querySelectorAll("button")[2]);
    fireEvent.click(screen.getByRole("button", { name: "Insertar entre 3 y 2 en Recorrido principal" }));

    await waitFor(() => expect(navigationService.getState().routeEditor.insertionSegmentIndex).toBe(3));
    expect(navigationService.getState().routeEditor.insertionSegment).toBe("loop");
    expect(navigationService.getState().selectedWaypointIndexes).toEqual([2, 1]);
    expect(execute).toHaveBeenCalledWith("cockpit.shell.openWorkspace", "workspace.map");

    act(() => navigationService.insertWaypoint(3, { x: 31, y: 31 }, { segment: "loop", segmentIndex: 3 }));
    const state = navigationService.getState();
    expect(state.waypoints.slice(0, 3).map((waypoint) => waypoint.localId)).toEqual(originalIds);
    expect(state.patrolMissionProfile.loopWaypoints.map((waypoint) => waypoint.localId)).toEqual([
      originalIds[1], originalIds[0], originalIds[2], state.waypoints[3]?.localId
    ]);
    expect(state.selectedWaypointIndexes).toEqual([3]);
  });

  it("moves patrol segment points without losing the selected re-entry waypoint", async () => {
    const runtime = await bootstrapApp();
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 10 });
      navigationService.queueWaypoint({ x: 20, y: 20 });
      navigationService.queueWaypoint({ x: 30, y: 30 });
      navigationService.useQueuedWaypointsAsPatrolLoop();
      navigationService.toggleWaypointSelection(1);
      navigationService.setPatrolDepartEntryFromSelected();
    });
    const before = navigationService.getState().patrolMissionProfile;
    const entryId = before.loopWaypoints[before.departEntryLoopIndex]?.localId;

    act(() => navigationService.reorderPatrolSegment("loop", 0, 2));
    const after = navigationService.getState().patrolMissionProfile;
    expect(after.loopWaypoints[after.departEntryLoopIndex]?.localId).toBe(entryId);
    expect(after.departEntryLoopIndex).toBe(0);
  });

  it("keeps simple route start unavailable when a structured patrol is configured", async () => {
    const runtime = await bootstrapApp();
    const navigationSidebar = runtime.contributions.get("nav2.sidebar.navigation");
    if (!navigationSidebar || navigationSidebar.slot !== "sidebar") throw new Error("Navigation sidebar contribution not registered");
    render(<>{navigationSidebar.render()}</>);
    const navigationService = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      navigationService.applyLocalControlLock(false, "SIM_BACKEND");
      navigationService.queueWaypoint({ x: 10, y: 10 });
      navigationService.queueWaypoint({ x: 20, y: 20 });
      navigationService.queueWaypoint({ x: 30, y: 30 });
      navigationService.toggleWaypointSelection(2);
      navigationService.setPatrolHomeFromSelected();
      navigationService.clearWaypointSelection();
      navigationService.toggleWaypointSelection(0);
      navigationService.toggleWaypointSelection(1);
      navigationService.useQueuedWaypointsAsPatrolLoop();
      navigationService.clearWaypointSelection();
      navigationService.toggleWaypointSelection(1);
      navigationService.setPatrolDepartEntryFromSelected();
    });
    expect(screen.getByText("INICIAR RUTA").closest("button")).toBeDisabled();
    expect(screen.getByText("INICIAR PATRULLA").closest("button")).not.toBeDisabled();
  });

  it("shows missing patrol requirements and lets the selected point lose its re-entry role", async () => {
    const runtime = await bootstrapApp();
    const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
    const editor = runtime.contributions.get("nav2.workspace.route-editor");
    if (!sidebar || sidebar.slot !== "sidebar" || !editor || editor.slot !== "workspace") throw new Error("Navigation UI not registered");
    const service = runtime.services.getService<NavigationService>("nav2.service.navigation");
    act(() => {
      service.applyLocalControlLock(false, "SIM_BACKEND");
      service.queueWaypoint({ x: 10, y: 10 });
      service.queueWaypoint({ x: 20, y: 20 });
      service.queueWaypoint({ x: 30, y: 30 });
      service.toggleWaypointSelection(2);
      service.setPatrolHomeFromSelected();
      service.clearWaypointSelection();
      service.useQueuedWaypointsAsPatrolLoop();
    });
    await act(async () => { render(<>{sidebar.render()}{editor.render()}</>); });
    const patrolOverview = screen.getByText("Patrulla", { selector: "strong" }).closest("details");
    expect(patrolOverview?.closest("section.route-editor-card")).toBe(screen.getByText("Puntos de la ruta").closest("section.route-editor-card"));
    expect(screen.getByText("INICIAR RUTA").closest("button")).toBeDisabled();
    expect(screen.getByText("INICIAR PATRULLA").closest("button")).toBeDisabled();
    expect(screen.getAllByText(/Falta: punto de reingreso/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("list", { name: "Puntos de la ruta" }).querySelectorAll("button")[1]);
    fireEvent.click(screen.getByRole("button", { name: "Marcar como reingreso" }));
    expect(service.getState().patrolMissionProfile.departEntryLoopIndex).toBe(1);
    expect(screen.getByRole("button", { name: "Quitar reingreso" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar reingreso" }));
    expect(service.getState().patrolMissionProfile.departEntryLoopIndex).toBe(-1);
    expect(screen.getByText("INICIAR PATRULLA").closest("button")).toBeDisabled();
  });
});

it("offers release for remote manual mode and waits for the rover after ack", async () => {
  const runtime = await bootstrapApp();
  const sidebar = runtime.contributions.get("nav2.sidebar.navigation");
  if (!sidebar || sidebar.slot !== "sidebar") throw new Error("Navigation sidebar not registered");
  const navigation = runtime.services.getService<NavigationService>("nav2.service.navigation");
  const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher as RobotDispatcher;
  const mode = vi.spyOn(dispatcher, "requestManualMode").mockResolvedValue({ op: "ack", ok: true });
  navigation.applyLocalControlLock(false, "SIM");
  const publish = (manual_enabled: boolean) => act(() => {
    dispatcher.handleIncoming({ op: "nav_telemetry", manual_enabled }, dispatcher.transportId);
  });
  render(<>{sidebar.render()}</>);
  publish(true);
  expect(screen.getByText(/Mando activo en el rover/)).toBeVisible();
  fireEvent.click(screen.getByText("CONTROL MANUAL"));
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /MANUAL Desactivar/i })); });
  expect(mode).toHaveBeenCalledWith(false);
  expect(screen.getByText(/Salida pendiente/)).toBeVisible();
  publish(false);
  await waitFor(() => expect(screen.queryByText(/Salida pendiente/)).toBeNull());
  expect(mode).toHaveBeenCalledTimes(1);
});
