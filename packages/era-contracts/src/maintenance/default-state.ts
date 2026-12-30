import { MAINTENANCE_SCOPE_IDS, type MaintenanceState } from "./types";

export function createDefaultMaintenanceState(): MaintenanceState {
  const scopes = Object.fromEntries(
    MAINTENANCE_SCOPE_IDS.map((id) => [id, false]),
  ) as MaintenanceState["scopes"];
  return {
    scopes,
    message: { az: "", ru: "", en: "" },
    estimatedEndAt: null,
  };
}