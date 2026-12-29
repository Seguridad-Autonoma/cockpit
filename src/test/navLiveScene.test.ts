import { expect, it } from "vitest";
import { parseScene, project, unproject, type View } from "../packages/nav2/modules/navigation/liveScene";
import { appendFrame, type Frame } from "../packages/nav2/modules/navigation/frontend/useNavLive";

const scene = {
  version: 1,
  stamp_ms: 1234,
  revision: "route-a",
  extent: 30,
  ages: { scan: 230 },
  diagnostic: {},
  local: {
    frame: "odom",
    origin: [-15, -15],
    width: 30,
    height: 30,
    png: "AAA",
    pose: [3, 4, 0],
    hits: "",
    footprint: [],
    plan: [],
    stop: [],
    polygons: [],
    keepouts: []
  },
  overview: null,
  routes: {
    local: {
      mission: [
        [0, 0],
        [1, 1]
      ],
      chunk: []
    }
  }
};
it("only reuses geometry from an explicitly matching revision", () => {
  const first = parseScene(scene);
  const delta = { ...scene, routes: undefined };
  expect(parseScene(delta, first).routes).toBe(first.routes);
  expect(() => parseScene(delta, null)).toThrow();
  expect(() => parseScene({ ...delta, revision: "route-b" }, first)).toThrow();
  expect(() => parseScene({ ...scene, local: { ...scene.local, pose: null } })).toThrow();
  expect(() => parseScene({ ...scene, extent: Infinity })).toThrow();
});
it("keeps the vehicle heading up and the ruler metric at every zoom", () => {
  for (const span of [12, 30, 300])
    for (const yaw of [-1, 0, 1, Math.PI]) {
      const view: View = { center: [3, 4], span, angle: yaw - Math.PI / 2 };
      const p = project(view, [3 + Math.cos(yaw), 4 + Math.sin(yaw)]);
      expect(p[0]).toBeCloseTo(0.5);
      expect(p[1]).toBeCloseTo(0.5 - 1 / span);
      const [x, y] = unproject(view, p);
      expect(Math.hypot(x - 3, y - 4)).toBeCloseTo(1);
    }
});
it("bounds history by count and elapsed time and isolates clock resets", () => {
  function sample(time: number): Frame {
    return {
      received: time,
      bytes: 1,
      latency: 30,
      snapshot: {
        stamp: time,
        frameId: "odom",
        imageBase64: "A",
        height: 2,
        width: 2,
        mime: "image/png",
        imageSizeBytes: 1,
        layers: {}
      }
    };
  }
  let history: Frame[] = [];
  for (let n = 0; n < 45; n++) history = appendFrame(history, sample(n * 1000));
  expect(history).toHaveLength(31);
  expect(appendFrame(history, sample(80000))).toHaveLength(1);
  expect(appendFrame(history, sample(1000))).toHaveLength(1);
});
