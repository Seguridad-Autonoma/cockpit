import { adjustLegacyManualUart } from "../packages/nav2/modules/navigation/service/legacyManualUart";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MobileDrive } from "../packages/nav2/modules/navigation/frontend/mobile/MobileDrive";
import type { NavigationService, NavigationState } from "../packages/nav2/modules/navigation/service/impl/NavigationService";

afterEach(cleanup);

it.each([false, true])("uses the expected stick behavior with progressiveSteering=%s", (progressiveSteering) => {
  const setManualJoystick = vi.fn();
  const releaseManualJoystick = vi.fn();
  const setManualSteeringAngleDeg = vi.fn();
  const setManualBrakeHeld = vi.fn();
  const service = {
    getState: () => ({ manualMode: true, controlLocked: false }),
    setManualJoystick, releaseManualJoystick, setManualSteeringAngleDeg, setManualBrakeHeld
  } as unknown as NavigationService;
  const state = {
    manualMode: true,
    manualLinearSpeed: 0.8,
    manualLinearMin: 0.1,
    manualLinearMax: 1,
    manualSteeringAngleDeg: 25,
    manualSteeringAngleMinDeg: 5,
    manualSteeringAngleMaxDeg: 40
  } as NavigationState;
  const safety = document.createElement("aside");
  render(<MobileDrive brakeTarget={progressiveSteering ? safety : undefined} service={service} state={state} enabled canEnable blockReason=""
    onManual={vi.fn()} releaseKey="" progressiveSteering={progressiveSteering} />);

  const stick = screen.getByRole("group", { name: "Joystick de conducción" });
  vi.spyOn(stick, "getBoundingClientRect").mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 132, height: 132, right: 132, bottom: 132, toJSON: () => ({})
  });
  Object.assign(stick, {
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
    releasePointerCapture: vi.fn()
  });
  const pointer = (type: string, clientX: number, clientY: number) => {
    fireEvent(stick, Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), { pointerId: 1 }));
  };

  pointer("pointerdown", 75, 57);
  if (progressiveSteering) {
    expect(setManualJoystick).toHaveBeenLastCalledWith(-0, 0, "legacy-uart");
    pointer("pointermove", 96, 56);
    expect(setManualJoystick).toHaveBeenLastCalledWith(1, expect.closeTo(-0.5), "legacy-uart");
    pointer("pointermove", 116, 56);
    expect(setManualJoystick).toHaveBeenLastCalledWith(1, -1, "legacy-uart");
    expect(screen.queryByRole("slider", { name: /Giro máx/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Giro ·/)).not.toBeInTheDocument();
    const brake = safety.querySelector("button");
    if (!brake) throw new Error("Missing brake in the safety panel");
    Object.assign(brake, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() });
    const brakePointer = (type: string) => {
      fireEvent(brake, Object.assign(new MouseEvent(type, { bubbles: true }), { pointerId: 2 }));
    };
    brakePointer("pointerdown");
    expect(releaseManualJoystick).toHaveBeenCalledOnce();
    expect(setManualBrakeHeld).toHaveBeenLastCalledWith(true);
    const commands = setManualJoystick.mock.calls.length;
    pointer("pointermove", 96, 56);
    expect(setManualJoystick).toHaveBeenCalledTimes(commands);
    brakePointer("pointercancel");
    expect(setManualBrakeHeld).toHaveBeenLastCalledWith(false);
    pointer("pointermove", 116, 56);
    expect(setManualJoystick).toHaveBeenCalledTimes(commands);
    return;
  }
  expect(setManualJoystick.mock.lastCall?.map(Math.abs)).toEqual([0, 0]);
  pointer("pointermove", 76, 56);
  expect(setManualJoystick).toHaveBeenLastCalledWith(1, -1);
  pointer("pointermove", 56, 76);
  expect(setManualJoystick).toHaveBeenLastCalledWith(-1, 1);
  pointer("pointercancel", 56, 76);
  expect(releaseManualJoystick).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByRole("slider", { name: /Giro máx/ }), { target: { value: "35" } });
  expect(setManualSteeringAngleDeg).toHaveBeenCalledWith(35);
});

it.each([
  [1.70, 0, 1.69, 0],
  [1.63, 0, 1.62, 0],
  [1.90, 0, 1.90, 0],
  [-0.32, 0, -0.31, 0],
  [1.20, -3, 1.20, -2.7], // Inverted controller steering puts +10% on UART.
  [1.20, 25.8, 1.20, 25.5], // Inverted controller steering puts -86% on UART.
  [0, 0, 0, 0]
])("adjusts legacy UART command %s m/s and %s°", (speed, steer, expectedSpeed, expectedSteer) => {
  const command = adjustLegacyManualUart(speed, steer);
  expect(command.linear).toBe(expectedSpeed);
  expect(command.steeringAngleDeg).toBeCloseTo(expectedSteer);
});
