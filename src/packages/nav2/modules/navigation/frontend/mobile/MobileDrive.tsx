import { needsManualRelease } from "../manualStatus";
import { createPortal } from "react-dom";
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { NavigationService, NavigationState } from "../../service/impl/NavigationService";

const neutral = { x: 0, y: 0 };
const DIRECTION_THRESHOLD = 0.2;

function digitalAxis(value: number): number {
  return Math.abs(value) >= DIRECTION_THRESHOLD ? Math.sign(value) : 0;
}

export function MobileDrive({ service, state, enabled, blockReason, canEnable, onManual, releaseKey, progressiveSteering = false, brakeTarget, showBrake = true }: {
  service: NavigationService;
  state: NavigationState;
  enabled: boolean;
  blockReason: string;
  canEnable: boolean;
  onManual: () => void;
  releaseKey: string;
  progressiveSteering?: boolean;
  brakeTarget?: HTMLElement | null;
  showBrake?: boolean;
}): JSX.Element {
  const stick = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLElement>(null);
  const captured = useRef<{ pointerId: number; surface: HTMLElement; kind: "stick" | "brake" } | null>(null);
  const [position, setPosition] = useState(neutral);
  const [held, setHeld] = useState<"stick" | "brake" | null>(null);

  const release = useCallback(() => {
    const previous = captured.current;
    if (!previous) return;
    captured.current = null;
    service.releaseManualJoystick();
    if (previous.kind === "brake") service.setManualBrakeHeld(false);
    if (previous.surface.hasPointerCapture(previous.pointerId)) previous.surface.releasePointerCapture(previous.pointerId);
    setPosition(neutral);
    setHeld(null);
  }, [service]);

  useLayoutEffect(() => {
    const visibility = () => { if (document.hidden) release(); };
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    window.addEventListener("resize", release);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      release();
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
      window.removeEventListener("resize", release);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [enabled, release, releaseKey]);

  const updateStick = (event: PointerEvent<HTMLDivElement>) => {
    if (captured.current?.pointerId !== event.pointerId || captured.current.surface !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const thumbRadius = progressiveSteering ? (thumb.current?.offsetWidth || 32) / 2 : 16;
    const radius = Math.max(1, rect.width / 2 - thumbRadius);
    const x = (event.clientX - rect.left - rect.width / 2) / radius;
    const y = (event.clientY - rect.top - rect.height / 2) / radius;
    const dx = progressiveSteering
      ? Math.sign(x) * Math.min(1, Math.max(0, (Math.abs(x) - DIRECTION_THRESHOLD) / (1 - DIRECTION_THRESHOLD)))
      : digitalAxis(x);
    const dy = digitalAxis(y);
    if (progressiveSteering) {
      const remainingRadius = Math.sqrt(1 - dx * dx);
      setPosition({ x: dx * radius, y: dy * remainingRadius * radius });
      service.setManualJoystick(-dy, dx === 0 ? 0 : -dx, "legacy-uart");
    } else {
      const visualRadius = radius / Math.max(1, Math.hypot(dx, dy));
      setPosition({ x: dx * visualRadius, y: dy * visualRadius });
      service.setManualJoystick(-dy, -dx);
    }
  };

  const capture = (event: PointerEvent<HTMLElement>, kind: "stick" | "brake") => {
    if (!enabled || !service.getState().manualMode || service.getState().controlLocked || event.button !== 0) return false;
    if (captured.current) {
      if (kind !== "brake" || captured.current.kind === "brake") return false;
      release();
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    captured.current = { pointerId: event.pointerId, surface: event.currentTarget, kind };
    setHeld(kind);
    return true;
  };

  const end = (event: PointerEvent<HTMLElement>) => {
    if (captured.current?.pointerId === event.pointerId) release();
  };

  const angle = Math.sign(position.x) * state.manualSteeringAngleDeg;
  const brakeButton = (
    <button className="mobile-brake" type="button" disabled={!enabled} aria-pressed={held === "brake"}
      onPointerDown={event => { if (capture(event, "brake")) service.setManualBrakeHeld(true); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>Freno</button>
  );
  return <>
    {!progressiveSteering && <h2>Manual</h2>}
    {!progressiveSteering && !needsManualRelease(state) && <button type="button" disabled={!canEnable}
      aria-describedby={blockReason ? "mobile-drive-block" : undefined} onClick={onManual}>Activar mando manual</button>}
    {blockReason && <p id="mobile-drive-block" role="status">{blockReason}</p>}
    <div ref={stick} className="mobile-stick" role="group" aria-label="Joystick de conducción" aria-disabled={!enabled}
      onPointerDown={event => { if (capture(event, "stick")) updateStick(event); }}
      onPointerMove={updateStick} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span aria-hidden="true">↑</span><span aria-hidden="true">←</span>
      <span aria-hidden="true">→</span><span aria-hidden="true">↓</span>
      <i ref={thumb} style={{ transform: `translate(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px))` }} />
    </div>
    {!progressiveSteering && <p className="mobile-angle">Giro · {Math.abs(angle).toLocaleString("es-AR", { maximumFractionDigits: 1 })}°{angle < 0 ? " izq." : angle > 0 ? " der." : ""}</p>}
    {showBrake && (brakeTarget ? createPortal(brakeButton, brakeTarget) : !progressiveSteering && brakeButton)}
    <label className="mobile-speed">Velocidad máx. · {state.manualLinearSpeed.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m/s
      <input type="range" min={state.manualLinearMin} max={state.manualLinearMax} step={0.01} value={state.manualLinearSpeed}
        disabled={!enabled || held !== null} onChange={event => service.setManualLinearSpeed(Number(event.target.value))} />
    </label>
    {!progressiveSteering && <label className="mobile-speed">Giro máx. · {state.manualSteeringAngleDeg.toLocaleString("es-AR", { maximumFractionDigits: 1 })}°
      <input type="range" min={state.manualSteeringAngleMinDeg} max={state.manualSteeringAngleMaxDeg}
        step={0.1} value={state.manualSteeringAngleDeg} disabled={!enabled || held !== null}
        onChange={event => service.setManualSteeringAngleDeg(Number(event.target.value))} />
    </label>}
  </>;
}
