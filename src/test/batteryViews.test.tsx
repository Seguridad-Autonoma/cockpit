import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { bootstrapApp } from "../core/bootstrap/bootstrapApp";
import type { ConnectionService } from "../packages/nav2/modules/navigation/service/impl/ConnectionService";
import { BatteryAlert } from "../packages/nav2/modules/telemetry/frontend/BatteryAlert";

it("keeps map, sensor info, telemetry and charge alerts consistent through loss and recovery", async () => {
  const runtime = await bootstrapApp();
  const connection = runtime.getService<ConnectionService>("service.connection");
  const connected = { ...connection.getState(), connected: true };
  vi.spyOn(connection, "getState").mockReturnValue(connected);
  vi.spyOn(connection, "subscribe").mockImplementation(listener => {
    listener(connected);
    return () => {};
  });
  const dispatcher = runtime.dispatchers.get("nav2.dispatcher.robot")!.dispatcher;
  const map = runtime.contributions.get("nav2.workspace.map");
  const info = runtime.contributions.get("nav2.modal.info");
  const sidebar = runtime.contributions.get("nav2.sidebar.telemetry");
  if (map?.slot !== "workspace" || info?.slot !== "modal" || sidebar?.slot !== "sidebar") {
    throw new Error("Battery views missing");
  }
  const { container } = render(<>{map.render()}{info.render({ close: vi.fn() })}{sidebar.render()}<BatteryAlert runtime={runtime} /></>);
  const report = (fields: Record<string, unknown>) => act(() => {
    dispatcher.handleIncoming({
      op: "nav_telemetry", connected: true, battery_present: true, battery_pct: 5,
      battery_voltage_v: 47.05, battery_state: "OK", battery_mission_state: "OK",
      battery_return_home_recommended: false, ...fields
    }, dispatcher.transportId);
  });
  const check = (pct: string, badge: string, chip: string) => {
    expect(container.querySelector(".map-battery-subvalue")?.textContent).toBe(pct);
    expect(container.querySelector(".map-battery-pill")?.textContent).toBe(badge);
    expect(screen.getByText("Battery", { selector: ".info-modal-root span" }).nextElementSibling?.textContent).toBe(pct);
    expect(screen.getByText("Batería", { selector: ".telemetry-status-row strong" }).nextElementSibling?.textContent).toBe(chip);
  };

  report({ battery_pct: 35 });
  await screen.findByText("Battery", { selector: ".info-modal-root span" });
  check("35.0%", "Normal", "35 %");
  for (const fields of [
    { battery_state: "STALE" }, { battery_state: "LINK_STALE" }, { battery_present: false },
    { battery_state: "UNAVAILABLE" }, { battery_updated_age_s: 3.01 }, { battery_updated_age_s: 600 }
  ]) {
    report(fields);
    check("n/a", "Telemetry Lost", "Sin datos");
    expect(container.querySelector(".map-battery-value")).toHaveTextContent("Voltage unavailable");
  }
  report({ battery_state: "SUSPECT" });
  check("n/a", "Sensor Check", "Sin datos");
  for (const battery_pct of [null, -1, 101]) {
    report({ battery_pct });
    check("n/a", "Charge unavailable", "Sin datos");
    expect(container.querySelector(".map-battery-value")).toHaveTextContent("47.05 V");
  }
  expect(screen.queryByRole("alert")).toBeNull();
  report({ battery_updated_age_s: 3 });
  check("5.0%", "Critical", "5 %");
  expect(screen.getByRole("alert")).toHaveTextContent("Batería crítica");
  report({ battery_pct: 0 });
  check("0.0%", "Critical", "0 %");
  report({ battery_pct: 100 });
  check("100.0%", "Normal", "100 %");
});
