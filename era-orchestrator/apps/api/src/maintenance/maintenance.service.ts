import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  MAINTENANCE_SCOPE_DEFINITIONS,
  MAINTENANCE_SCOPE_IDS,
  buildMaintenanceOverlay,
  createDefaultMaintenanceState,
  emitTraefikMaintenanceYaml,
  maintenanceStateSchema,
  type MaintenanceState,
} from "@era/contracts/maintenance";
import { TRAEFIK_BASE_RULES } from "./traefik-base-rules";
import {
  maintenanceBypassCookieHeader,
  mintMaintenanceBypassCookieValue,
} from "./maintenance-bypass";

export type MaintenanceAdminView = MaintenanceState & {
  scopeDefinitions: typeof MAINTENANCE_SCOPE_DEFINITIONS;
};

@Injectable()
export class MaintenanceService {
  private readonly log = new Logger(MaintenanceService.name);

  private statePath(): string {
    return (
      process.env.MAINTENANCE_STATE_PATH?.trim() ||
      resolve(process.cwd(), "data/maintenance/state.json")
    );
  }

  private overlayPath(): string {
    return (
      process.env.MAINTENANCE_OVERLAY_PATH?.trim() ||
      resolve(process.cwd(), "traefik/dynamic/maintenance-overlay.yml")
    );
  }

  readState(): MaintenanceState {
    const fallback = createDefaultMaintenanceState();
    try {
      const raw = readFileSync(this.statePath(), "utf8");
      const parsed = maintenanceStateSchema.parse(JSON.parse(raw));
      return {
        ...fallback,
        ...parsed,
        scopes: { ...fallback.scopes, ...parsed.scopes },
        message: { ...fallback.message, ...parsed.message },
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return fallback;
      }
      this.log.warn(`Failed to read maintenance state: ${String(err)}`);
      return fallback;
    }
  }

  private writeState(state: MaintenanceState): void {
    const path = this.statePath();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  }

  renderOverlay(state: MaintenanceState): void {
    const overlay = buildMaintenanceOverlay(
      state,
      TRAEFIK_BASE_RULES,
    );
    const outPath = this.overlayPath();
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, emitTraefikMaintenanceYaml(overlay), "utf8");
  }

  getAdminView(): MaintenanceAdminView {
    return {
      ...this.readState(),
      scopeDefinitions: MAINTENANCE_SCOPE_DEFINITIONS,
    };
  }

  updateFromAdmin(
    input: {
      scopes: Partial<Record<(typeof MAINTENANCE_SCOPE_IDS)[number], boolean>>;
      message: MaintenanceState["message"];
      estimatedEndAt: string | null;
    },
    userId: string,
  ): MaintenanceAdminView {
    const prev = this.readState();
    const scopes = { ...createDefaultMaintenanceState().scopes, ...prev.scopes };
    const inputScopes = input.scopes ?? {};
    for (const id of MAINTENANCE_SCOPE_IDS) {
      if (typeof inputScopes[id] === "boolean") {
        scopes[id] = inputScopes[id]!;
      }
    }
    const next: MaintenanceState = {
      scopes,
      message: input.message,
      estimatedEndAt: input.estimatedEndAt,
      updatedAt: new Date().toISOString(),
      updatedByUserId: userId,
    };
    maintenanceStateSchema.parse(next);
    try {
      this.writeState(next);
      this.renderOverlay(next);
    } catch (err) {
      this.log.error(`Maintenance persist failed: ${String(err)}`);
      throw new InternalServerErrorException("Failed to persist maintenance state");
    }
    return this.getAdminView();
  }

  issueBypassCookie(userId: string): { name: string; value: string; maxAge: number } {
    const value = mintMaintenanceBypassCookieValue(userId);
    if (!value) {
      throw new InternalServerErrorException("Maintenance bypass secret not configured");
    }
    return maintenanceBypassCookieHeader(value);
  }
}