import type { NavigationState } from "../service/impl/NavigationService";

export function needsManualRelease(state: NavigationState): boolean {
  return Boolean(state.manualMode || state.robotManualEnabled || state.manualExitUnconfirmed);
}

export function manualWarning(state: NavigationState): string {
  if (state.manualDisablePending) return state.robotManualEnabled
    ? "Salida pendiente. El rover sigue en modo manual."
    : "Salida pendiente de confirmación del rover.";
  if (state.manualEnablePending) return "Activando mando…";
  if (state.robotManualEnabled && !state.manualMode) return "Mando activo en el rover, sin control local.";
  if (state.manualExitUnconfirmed) return "Salida sin confirmar. Revisá el mando y reintentá.";
  return "";
}
