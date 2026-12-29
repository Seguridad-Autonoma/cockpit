import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { AppRuntime } from "../../../../../core/types/module";
import { unproject, type View, type XY } from "../liveScene";
import { drawScene, layers, type Layer } from "./navLiveDraw";
import { useNavLive, type Frame } from "./useNavLive";
import "./navLive.css";

export { NAV_LIVE_REFRESH_MS } from "./useNavLive";

const layerKeys = Object.keys(layers) as Layer[];
const ages: Record<string, string> = {
  local: "Mapa local",
  global: "Global",
  scan: "LiDAR",
  plan: "Plan",
  footprint: "Huella",
  stop_zone: "Aproximación",
  slow: "Lenta",
  critical: "Crítica",
  collision: "Polígonos",
  monitor: "Monitor",
  nav_telemetry: "Telemetría"
};
function seconds(ms: number) {
  return (Math.max(0, ms) / 1000).toFixed(1) + " s";
}

function diagnostic(frame: Frame) {
  const scene = frame.snapshot.scene;
  if (!scene) return "Captura PNG · capas integradas";
  const d = scene.diagnostic,
    route = scene.route;
  const mode = d.mode === "idle" ? "Sin objetivo" : d.mode === "manual" ? "Manual" : d.mode;
  const action = d.stop
    ? "Parada por colisión"
    : ["Sin intervención", "Parada", "Reducción", "Aproximación"][d.monitor ?? -1];
  const zone =
    (
      {
        slow_zone: "Zona lenta",
        critical_slow_zone: "Zona crítica",
        stop_zone: "Zona de aproximación"
      } as Record<string, string>
    )[d.zone ?? ""] ?? d.zone;
  return [
    mode || "Sin telemetría",
    route &&
      route.expanded_waypoint_count > 0 &&
      "WP " + (route.current_target_index + 1) + "/" + route.expanded_waypoint_count,
    d.command != null && "Orden " + d.command.toFixed(2) + " m/s",
    action ? [action, zone].filter(Boolean).join(" · ") : "Monitor sin dato",
    route?.blocked_reason_code,
    d.failure
  ]
    .filter(Boolean)
    .join("   ·   ");
}

function Canvas({
  options,
  onReady
}: {
  options: Parameters<typeof drawScene>[0];
  onReady?: (canvas: HTMLCanvasElement | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    onReady?.(null);
    drawScene(options)
      .then((image) => {
        if (!current || !ref.current) return;
        const canvas = ref.current;
        canvas.width = canvas.height = image.width;
        canvas.getContext("2d")!.drawImage(image, 0, 0);
        setFailed(false);
        onReady?.(canvas);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [options, onReady]);
  return (
    <>
      <canvas ref={ref} hidden={failed} aria-label={options.global ? "Mapa global" : "Mapa local"} />
      {failed && <span role="alert">No se pudo dibujar la captura</span>}
    </>
  );
}

function Viewer({ frame, history, label }: { frame: Frame; history: Frame[]; label: string }) {
  const { snapshot } = frame;
  const scene = snapshot.scene;
  const [global, setGlobal] = useState(false);
  const [front, setFront] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<XY>([0, 0]);
  const [measure, setMeasure] = useState(false);
  const [rule, setRule] = useState<XY[]>([]);
  const [corner, setCorner] = useState(0);
  const [visible, setVisible] = useState(() => new Set(layerKeys));
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const drag = useRef<{ start: XY; pan: XY } | null>(null);
  const overview = scene?.overview;
  const wide = !!overview && global;
  const map = wide ? overview : scene?.local;
  const span = wide ? Math.max(overview.width, overview.height) : (scene?.extent ?? 1);
  const view = useMemo<View>(
    () => ({
      center: [
        (wide ? overview!.origin[0] + overview!.width / 2 : (map?.pose?.[0] ?? 0)) + pan[0],
        (wide ? overview!.origin[1] + overview!.height / 2 : (map?.pose?.[1] ?? 0)) + pan[1]
      ],
      span: span / zoom,
      angle: front && map?.pose ? map.pose[2] - Math.PI / 2 : 0
    }),
    [pan, wide, overview, map, span, zoom, front]
  );
  const options = useMemo(() => {
    if (!scene) return null;
    const trail: XY[] = [];
    let last = 0;
    for (const f of history) {
      const grid = wide ? f.snapshot.scene?.overview : f.snapshot.scene?.local;
      if (f.received > frame.received) break;
      if (!grid?.pose || grid.frame !== map?.frame) {
        trail.length = 0;
        continue;
      }
      if (f.received - last > 3500) trail.length = 0;
      trail.push([grid.pose[0], grid.pose[1]]);
      last = f.received;
    }
    return { scene, view, global: wide, visible, rule, trail };
  }, [scene, view, wide, visible, rule, history, frame, map]);
  const mini = useMemo(
    () =>
      overview && scene && corner && !wide
        ? {
            scene,
            global: true,
            miniature: true,
            visible,
            trail: [],
            rule: [],
            view: {
              center: [overview.origin[0] + overview.width / 2, overview.origin[1] + overview.height / 2] as XY,
              span: Math.max(overview.width, overview.height),
              angle: 0
            }
          }
        : null,
    [scene, overview, corner, wide, visible]
  );
  function recenter(next = 1) {
    setPan([0, 0]);
    setZoom(next);
    setRule([]);
    setMeasure(false);
  }
  useEffect(() => {
    if (!overview && global) {
      setGlobal(false);
      recenter();
    }
  }, [overview, global]);
  function selectGlobal(value: boolean) {
    setGlobal(value);
    recenter();
  }
  function coords(event: PointerEvent<HTMLDivElement>): XY {
    const b = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - b.left) / b.width, (event.clientY - b.top) / b.height];
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const start = coords(event);
    if (measure) {
      const p = unproject(view, start);
      setRule((r) => (r.length === 1 ? [r[0], p] : [p]));
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { start, pan };
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const p = unproject(view, drag.current.start),
      next = unproject(view, coords(event));
    setPan([drag.current.pan[0] + p[0] - next[0], drag.current.pan[1] + p[1] - next[1]]);
  }
  function save() {
    const a = document.createElement("a");
    a.download = "salus-q-" + snapshot.stamp + ".png";
    if (scene && canvas) {
      const png = document.createElement("canvas");
      png.width = canvas.width;
      png.height = canvas.height + 88;
      const ctx = png.getContext("2d")!;
      ctx.fillStyle = "#0e1822";
      ctx.fillRect(0, 0, png.width, png.height);
      ctx.drawImage(canvas, 0, 0);
      ctx.fillStyle = "#e0edf8";
      ctx.font = "500 21px system-ui";
      ctx.fillText(
        label + "   ·   " + map?.frame + "   ·   ROS " + snapshot.stamp + " ms",
        24,
        canvas.height + 33,
        png.width - 48
      );
      ctx.font = "19px system-ui";
      ctx.fillStyle = "#9bb9d1";
      ctx.fillText(diagnostic(frame), 24, canvas.height + 65, png.width - 48);
      a.href = png.toDataURL();
    } else if (!scene) a.href = "data:image/png;base64," + snapshot.imageBase64;
    else return;
    a.click();
  }
  return (
    <>
      <div className="q-tools">
        <button
          onClick={() => {
            setGlobal(false);
            recenter();
          }}
          aria-pressed={!wide && zoom === 1}
        >
          {scene ? scene.extent + " m" : "Centrar"}
        </button>
        {scene && (
          <button
            onClick={() => {
              setGlobal(false);
              recenter(scene.extent / 12);
            }}
            aria-pressed={!wide && Math.abs(view.span - 12) < 0.01}
          >
            12 m
          </button>
        )}
        <button disabled={!overview} onClick={() => selectGlobal(!wide)} aria-pressed={wide}>
          Global
        </button>
        <button
          disabled={!overview || wide}
          onClick={() => setCorner((corner + 1) % 5)}
          aria-pressed={!!mini}
          title="Cambiar esquina u ocultar"
        >
          Mini {["", "↗", "↘", "↙", "↖"][corner]}
        </button>
        <button onClick={() => setZoom((z) => Math.max(0.5, z / 1.35))} aria-label="Alejar">
          −
        </button>
        <button onClick={() => setZoom((z) => Math.min(12, z * 1.35))} aria-label="Acercar">
          +
        </button>
        <button
          disabled={!map?.pose}
          aria-pressed={front}
          onClick={() => {
            setFront(!front);
            setPan([0, 0]);
          }}
        >
          Frente ↑
        </button>
        <button
          disabled={!scene}
          aria-pressed={measure}
          onClick={() => {
            setMeasure(!measure);
            setRule([]);
          }}
        >
          Regla
        </button>
        <button disabled={!!scene && !canvas} onClick={save}>
          ↓ PNG
        </button>
      </div>
      <section className="q-stage">
        <div
          className={"q-map" + (measure ? " measuring" : "")}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onLostPointerCapture={() => (drag.current = null)}
          onDoubleClick={() => {
            if (!measure) recenter();
          }}
          onWheel={(e) => setZoom((z) => Math.min(12, Math.max(0.5, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))))}
        >
          {options ? (
            <Canvas options={options} onReady={setCanvas} />
          ) : (
            <img
              alt="Nav2 live snapshot"
              src={"data:" + snapshot.mime + ";base64," + snapshot.imageBase64}
              style={{
                transform:
                  "translate(" + pan[0] * zoom * 100 + "%," + -pan[1] * zoom * 100 + "%) scale(" + zoom + ")"
              }}
              draggable={false}
            />
          )}
        </div>
        {mini && (
          <button
            className={"q-mini corner" + corner}
            onClick={() => selectGlobal(true)}
            aria-label="Ampliar global"
          >
            <Canvas options={mini} />
          </button>
        )}
        {measure && rule.length < 2 && (
          <div className="q-hint">{rule.length ? "Marcá el segundo punto" : "Marcá dos puntos del mapa"}</div>
        )}
      </section>
      {scene ? (
        <div className="q-layers">
          {layerKeys.map((id) => {
            const routes = wide ? scene.routes.global : scene.routes.local;
            const present = {
              map: true,
              scan: !wide && !!scene.local.hits,
              plan: !!map?.plan.length,
              mission: !!routes?.mission.length,
              chunk: !!routes?.chunk.length,
              trail: (options?.trail.length ?? 0) > 1,
              zones: !wide && !!(scene.local.stop.length || scene.local.polygons.length),
              keepouts: !!map?.keepouts.length,
              footprint: !wide && !!scene.local.footprint.length,
              rings: !wide
            }[id];
            return (
              <button
                key={id}
                disabled={!present}
                aria-pressed={visible.has(id)}
                title={!present ? "Sin geometría en esta vista" : layers[id][0]}
                onClick={() =>
                  setVisible((v) => {
                    const n = new Set(v);
                    if (n.has(id)) n.delete(id);
                    else n.add(id);
                    return n;
                  })
                }
              >
                <i style={{ background: layers[id][1] }} />
                {layers[id][0]}
                {id === "plan" && scene.retained ? " · retenido" : ""}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="q-layers">
          {Object.keys(snapshot.layers)
            .filter((k) => snapshot.layers[k])
            .join(" · ")}
        </div>
      )}
    </>
  );
}

export function NavLiveWindow({ runtime }: { runtime: AppRuntime }) {
  const { frames, now, connection, error, slow } = useNavLive(runtime);
  const [paused, setPaused] = useState<{ history: Frame[]; index: number } | null>(null);
  const history = paused?.history ?? frames;
  const index = paused?.index ?? history.length - 1;
  const frame = history[index],
    latest = frames.at(-1);
  const stale = !connection.connected || !!error || (latest && now - latest.received > 3500);
  const source = connection.preset === "sim" ? "SIMULACIÓN" : "REAL";
  const elapsed = frames.length > 1 ? frames.at(-1)!.received - frames[0].received : 0;
  const rate = elapsed ? ((frames.length - 1) * 1000) / elapsed : 0;
  const kb = elapsed ? frames.slice(1).reduce((sum, f) => sum + f.bytes, 0) / elapsed : 0;
  function inspect(i: number) {
    setPaused({ history, index: i });
  }
  const offset = frame ? history.at(-1)!.received - frame.received : 0;
  return (
    <main className="nav-live-root">
      <header>
        <strong>Nav Live</strong>
        <b className={source === "REAL" ? "" : "warn"}>{source}</b>
        <span className="q-target">
          {runtime.env.managed ? "Rover gestionado" : connection.host + ":" + connection.port}
        </span>
        <span className={stale ? "warn" : paused ? "paused" : "ok"}>
          {stale ? "● Sin actualizar" : paused ? "Ⅱ Historial" : latest ? "● En vivo" : "Conectando"}
        </span>
        {frame && <span>Recibida hace {seconds(now - frame.received)}</span>}
      </header>
      {frame ? (
        <>
          <div className={"q-info" + (paused || stale ? " warn" : "")} role="status">
            {paused && <strong>PAUSA · −{seconds(offset)} · </strong>}
            {stale && !paused && <strong>ÚLTIMA CAPTURA · </strong>}
            {diagnostic(frame)}
          </div>
          <Viewer
            key={frame.snapshot.frameId}
            frame={frame}
            history={history}
            label={source + (paused ? " · PAUSA" : stale ? " · SIN ACTUALIZAR" : "")}
          />
          <div className="q-time">
            <button onClick={() => (paused ? setPaused(null) : inspect(index))}>
              {paused ? "Volver al vivo" : "Pausar"}
            </button>
            <button aria-label="Anterior" disabled={index <= 0} onClick={() => inspect(index - 1)}>
              ‹
            </button>
            <input
              aria-label="Historial de capturas"
              type="range"
              min={0}
              max={history.length - 1}
              value={index}
              onChange={(e) => inspect(Number(e.target.value))}
            />
            <button
              aria-label="Siguiente"
              disabled={index >= history.length - 1}
              onClick={() => inspect(index + 1)}
            >
              ›
            </button>
            <span>{paused ? "−" + seconds(offset) : seconds(elapsed)}</span>
          </div>
          <footer>
            <span>{frame.snapshot.frameId}</span>
            {frame.snapshot.scene && (
              <details>
                <summary>Edades al capturar</summary>
                <div>
                  {Object.entries(ages).map(([key, name]) => {
                    const ms = frame.snapshot.scene!.ages[key];
                    return (
                      <span key={key}>
                        {name} · {ms == null ? "—" : ms + " ms"}
                      </span>
                    );
                  })}
                </div>
              </details>
            )}
            <span>{frame.latency} ms de respuesta</span>
            <span>
              {rate ? rate.toFixed(2) + " Hz" : "— Hz"}
              {slow ? " · ahorro" : ""}
            </span>
            <span>
              {kb
                ? kb.toFixed(1) + " KB/s · " + (kb * 3.6).toFixed(1) + " MB/h"
                : Math.round((frame.bytes || frame.snapshot.imageSizeBytes) / 1024) + " KB"}
            </span>
          </footer>
        </>
      ) : (
        <div className="q-empty">Esperando una captura de navegación…</div>
      )}
      {(error || connection.lastError) && (
        <div role="alert" className="q-error">
          {error || connection.lastError} · Reintentando en el mismo destino
        </div>
      )}
    </main>
  );
}
