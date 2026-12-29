import { project, type View, type XY, type NavScene } from "../liveScene";

export const layers = {
  map: ["Costes", "#9bb9d1"],
  scan: ["LiDAR", "#ff785f"],
  plan: ["Plan Nav2", "#44efac"],
  mission: ["Misión", "#50baff"],
  chunk: ["Tramo", "#ffba50"],
  trail: ["Recorrido", "#b393ff"],
  zones: ["Seguridad", "#ff9669"],
  keepouts: ["Prohibidas", "#ff547e"],
  footprint: ["Huella", "#daefff"],
  rings: ["Anillos", "#a7becd"]
};
export type Layer = keyof typeof layers;
export type LayerSet = Set<Layer>;
const size = 1024;
function image(data: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = "data:image/png;base64," + data;
  return img.decode().then(() => img);
}
export type DrawOptions = {
  scene: NavScene;
  global: boolean;
  view: View;
  visible: LayerSet;
  trail: XY[];
  rule: XY[];
  miniature?: boolean;
};

export async function drawScene({ scene, global, view, visible, trail, rule, miniature }: DrawOptions) {
  const map = global ? scene.overview! : scene.local;
  const paths = global ? scene.routes.global! : scene.routes.local;
  const has = (name: Layer) => visible.has(name);
  const [base, mask] = await Promise.all([
    has("map") ? image(map.png) : null,
    !global && has("scan") && scene.local.hits ? image(scene.local.hits) : null
  ]);
  const out = document.createElement("canvas");
  out.width = out.height = miniature ? 256 : size;
  const ctx = out.getContext("2d")!;
  ctx.scale(out.width / size, out.height / size);
  ctx.fillStyle = "#0d151e";
  ctx.fillRect(0, 0, size, size);
  const px = size / view.span;
  const point = (p: XY): XY => {
    const [x, y] = project(view, p);
    return [size * x, size * y];
  };
  function raster(img: HTMLImageElement, [x, y]: XY, w: number, h: number) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(view.angle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, (x - view.center[0]) * px, (view.center[1] - y - h) * px, w * px, h * px);
    ctx.restore();
  }
  if (base) raster(base, map.origin, map.width, map.height);
  if (!miniature && !global) {
    const step = view.span > 18 ? 5 : view.span > 6 ? 2 : 1;
    const [x, y] = view.center;
    ctx.strokeStyle = "#92b7dc20";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -Math.ceil(view.span / step); i <= Math.ceil(view.span / step); i++) {
      const a = (Math.round(x / step) + i) * step,
        b = (Math.round(y / step) + i) * step;
      ctx.moveTo(...point([a, y - view.span]));
      ctx.lineTo(...point([a, y + view.span]));
      ctx.moveTo(...point([x - view.span, b]));
      ctx.lineTo(...point([x + view.span, b]));
    }
    ctx.stroke();
  }
  ctx.lineJoin = ctx.lineCap = "round";
  function trace(points: XY[], closed = false) {
    if (!points.length) return;
    ctx.moveTo(...point(points[0]));
    for (const p of points.slice(1)) ctx.lineTo(...point(p));
    if (closed) ctx.closePath();
  }
  function line(points: XY[], layer: Layer, width: number, dash: number[] = [], closed = false) {
    if (!has(layer) || points.length < 2) return;
    ctx.save();
    ctx.beginPath();
    trace(points, closed);
    if (closed) {
      ctx.fillStyle = layers[layer][1] + "19";
      ctx.fill();
    }
    ctx.setLineDash(dash);
    ctx.lineWidth = miniature ? width * 2 : width;
    if (layer === "plan" || layer === "chunk" || layer === "mission") {
      ctx.strokeStyle = "#06142299";
      const thickness = ctx.lineWidth;
      ctx.lineWidth = thickness + 3;
      ctx.stroke();
      ctx.lineWidth = thickness;
    }
    ctx.strokeStyle = layers[layer][1];
    ctx.stroke();
    ctx.restore();
  }
  if (has("keepouts"))
    for (const polygon of map.keepouts) {
      ctx.beginPath();
      polygon.forEach((ring) => trace(ring, true));
      ctx.fillStyle = "#fe487747";
      ctx.fill("evenodd");
      ctx.strokeStyle = layers.keepouts[1];
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  const pose = map.pose;
  ctx.font = "500 20px system-ui";
  if (pose && !miniature && has("rings") && !global) {
    const [x, y] = point([pose[0], pose[1]]);
    for (const r of [1, 2, 5, 10]) {
      if (r * px < 25 || r * px > size * 0.73) continue;
      ctx.save();
      ctx.setLineDash([5, 8]);
      ctx.strokeStyle = "#bcd6e063";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r * px, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (r * px < 78) continue;
      const label = r + " m";
      // Keep text on the side opposite the vehicle's heading.
      const sign = Math.cos(view.angle - pose[2]) > 0 ? -1 : 1;
      const left = x + sign * 0.83 * r * px - ctx.measureText(label).width / 2;
      const top = y + 0.56 * r * px;
      ctx.fillStyle = "#0b1525d9";
      ctx.fillRect(left - 5, top - 15, ctx.measureText(label).width + 10, 28);
      ctx.fillStyle = "#c7d6e3";
      ctx.fillText(label, left, top + 6);
    }
  }
  if (!global) {
    for (const polygon of scene.local.polygons) line(polygon.points, "zones", 2.8, [10, 7], polygon.closed);
    line(scene.local.stop, "zones", 3, [], true);
  }
  line(trail, "trail", 4, [2, 9]);
  line(paths.mission, "mission", 6, [16, 10]);
  line(paths.chunk, "chunk", 8, [15, 13]);
  line(map.plan, "plan", 4.5, scene.retained ? [6, 6] : []);
  if (mask) {
    const [x, y] = scene.local.pose;
    // One dot per occupied mask pixel. Keep hits legible at every scale.
    const scratch = document.createElement("canvas");
    scratch.width = mask.width;
    scratch.height = mask.height;
    const tmp = scratch.getContext("2d")!;
    tmp.drawImage(mask, 0, 0);
    const data = tmp.getImageData(0, 0, mask.width, mask.height).data;
    ctx.fillStyle = layers.scan[1];
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i]) continue;
      const col = (i / 4) % mask.width,
        row = Math.floor(i / 4 / mask.width);
      const [u, v] = point([
        x + ((col + 0.5) / mask.width - 0.5) * scene.extent,
        y - ((row + 0.5) / mask.height - 0.5) * scene.extent
      ]);
      ctx.beginPath();
      ctx.arc(u, v, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (!global) line(scene.local.footprint, "footprint", 3, [], true);
  if (pose) {
    ctx.save();
    ctx.translate(...point([pose[0], pose[1]]));
    ctx.rotate(view.angle - pose[2]);
    const radius = miniature ? 36 : 13;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#44ccff";
    ctx.fill();
    ctx.strokeStyle = "#081828";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(radius * 2.4, 0);
    ctx.lineTo(0.7 * radius, -radius);
    ctx.lineTo(0.7 * radius, radius);
    ctx.closePath();
    ctx.fillStyle = "#eefaff";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (rule.length) {
    ctx.strokeStyle = ctx.fillStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    trace(rule);
    ctx.stroke();
    for (const p of rule) {
      ctx.beginPath();
      ctx.arc(...point(p), 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (rule.length === 2) {
      const d = Math.hypot(rule[0][0] - rule[1][0], rule[0][1] - rule[1][1]);
      ctx.fillStyle = "#08111f";
      ctx.fillRect(382, 940, 260, 54);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(d.toFixed(2) + " m", 512, 975);
    }
  }
  if (!miniature) {
    const unit = [100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1].find((n) => n * px <= 190) ?? 0.1;
    ctx.textAlign = "left";
    ctx.fillStyle = "#0b1621e6";
    ctx.fillRect(18, 919, unit * px + 36, 84);
    ctx.fillStyle = ctx.strokeStyle = "#eff7ff";
    ctx.fillText(unit + " m", 36, 954);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(36, 970);
    ctx.lineTo(36, 982);
    ctx.lineTo(36 + unit * px, 982);
    ctx.lineTo(36 + unit * px, 970);
    ctx.stroke();
  }
  return out;
}
