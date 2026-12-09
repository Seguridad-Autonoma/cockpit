import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MobileDrive } from "../packages/nav2/modules/navigation/frontend/mobile/MobileDrive";
import type { NavigationService, NavigationState } from "../packages/nav2/modules/navigation/service/impl/NavigationService";

it("sends full drive and steering intent independently at the mobile stick threshold", () => {
  const setManualJoystick = vi.fn();
  const releaseManualJoystick = vi.fn();
  const setManualSteeringAngleDeg = vi.fn();
  const service = {
    getState: () => ({ manualMode: true, controlLocked: false }),
    setManualJoystick, releaseManualJoystick, setManualSteeringAngleDeg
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
  render(<MobileDrive service={service} state={state} enabled canEnable blockReason=""
    onManual={vi.fn()} releaseKey="" />);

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
