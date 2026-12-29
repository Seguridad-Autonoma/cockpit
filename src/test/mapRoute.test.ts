import { describe, onTestFinished, expect, it, vi } from "vitest";
import { NavigationService } from "../packages/nav2/modules/navigation/service/impl/NavigationService";
import { mapRoute } from "../packages/nav2/modules/map/frontend/mapRoute";

function scenario() {
  let receive!: (message: Record<string, unknown>) => void;
  const navigation = new NavigationService({
    subscribeState(callback: typeof receive) { receive = callback; return () => {}; },
    requestControlHeartbeat: vi.fn().mockResolvedValue({})
  } as never);
  const view = (connected = true) => mapRoute(navigation.getState(), connected);
  const publish = (route: Record<string, unknown>, patrol?: Record<string, unknown>) =>
    receive({ op: "state", goal_active: route.active === true, route_mission: route, patrol_mission: patrol });
  onTestFinished(() => navigation.stopControlHeartbeat());
  return { navigation, view, publish };
}

const mission = {
  active: true, status: "ACTIVE", current_start_index: 2, current_target_index: 3,
  mission_lats: [10, 11, 12, 13, 14], mission_lons: [20, 21, 22, 23, 24],
  mission_key_flags: [true, false, true, false, true], mission_input_indices: [0, 0, 1, 1, 2]
};

describe("robot route on the maps", () => {
  it("shows the remote state independently of a local draft and preserves operator numbering", () => {
    const { navigation, view, publish } = scenario();
    navigation.queueWaypoint({ x: 30, y: 40 });
    publish(mission);
    expect(view()).toMatchObject({
      live: true, title: "Ruta activa", intermediateTarget: [13, 23],
      markers: [
        { label: "1", previous: true, point: [10, 20] },
        { label: "2", target: false, point: [12, 22] },
        { label: "3", target: true, point: [14, 24] }
      ],
      segments: [
        { kind: "previous", path: [[10, 20], [11, 21]] },
        { kind: "route", path: [[11, 21], [12, 22], [13, 23], [14, 24]] }
      ]
    });
    expect(view(false)).toMatchObject({ live: false, title: "Vista previa", markers: [{ point: [30, 40] }] });
    publish({ ...mission, active: false, status: "CANCELLED" });
    expect(view()).toEqual(view(false));
  });

  it("updates the target on pause, then removes the path on completion", () => {
    const { view, publish } = scenario();
    publish(mission);
    publish({ ...mission, active: false, paused: true, status: "PAUSED", current_target_index: 2 });
    expect(view()?.title).toBe("En pausa");
    expect(view()?.markers.find(marker => marker.target)?.label).toBe("2");
    publish({ ...mission, active: false, status: "COMPLETED" });
    expect(view()).toBeNull();
  });

  it("wraps a synthetic target to the initial checkpoint of a loop", () => {
    const { view, publish } = scenario();
    publish({ ...mission, loop: true, current_target_index: 4, mission_key_flags: [true, false, true, false, false] });
    expect(view()?.segments[0].path.at(-1)).toEqual([10, 20]);
    expect(view()?.markers[0]).toMatchObject({ previous: false, target: true });
  });

  it("uses only the reported segment when full coordinates are inconsistent", () => {
    const { view, publish } = scenario();
    publish({ ...mission, mission_lons: [11], active_lats: [5, 6], active_lons: [7, 8] });
    expect(view()?.segments).toEqual([{ path: [[5, 7], [6, 8]], kind: "route" }]);
    expect(view()?.markers.some(marker => marker.target)).toBe(false);
    publish({ ...mission, mission_lats: [10, 11, 92, 13, 14] });
    expect(view()?.segments).toEqual([]);
  });

  it("keeps patrol connectors separate and uses the executor once it reports its route", () => {
    const { view, publish } = scenario();
    const patrol = { active: true, phase: "loop_main", loop_lats: [0, 1, 2], loop_lons: [4, 5, 6],
      depart_lats: [3, 0], depart_lons: [7, 4], return_lats: [2, 3], return_lons: [6, 7] };
    publish({ active: false }, patrol);
    expect(view()?.segments).toEqual([
      { path: [[0, 4], [1, 5], [2, 6], [0, 4]], kind: "route" },
      { path: [[3, 7], [0, 4]], kind: "depart" },
      { path: [[2, 6], [3, 7]], kind: "return" }
    ]);
    publish(mission, patrol);
    expect(view()?.markers[0].point).toEqual([10, 20]);
    expect(view()?.title).toBe("Patrulla");
  });
});
