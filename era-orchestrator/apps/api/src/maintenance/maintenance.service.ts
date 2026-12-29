import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  MAINTENANCE_SCOPE_DEFINITIONS,
  MAINTENANCE_SCOPE_IDS,
  buildMaintenanceOverlay,
  createDefaultMaintenanceState,
  emitTraefikMaintenanceYaml,
  maintenanceStateSchema,
  parseTraefikDynamicRouters,
  type MaintenanceState,
} from "@era/contracts";
import {
  maintenanceBypassCookieHeader,
  mintMaintenanceBypassCookieValue,
} from "./maintenance-bypass";
import { atomicWriteFile, assertDirWritable } from "./maintenance-fs.util";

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

  private dynamicYamlPath(): string {
    return (
      process.env.MAINTENANCE_TRAEFIK_DYNAMIC_PATH?.trim() ||
      resolve(process.cwd(), "traefik/dynamic/dynamic.yml")
    );
  }

  private loadBaseRouters() {
    const path = this.dynamicYamlPath();
    try {
      return parseTraefikDynamicRouters(readFileSync(path, "utf8"));
    } catch (err) {
      this.log.error(`Failed to read Traefik dynamic config at ${path}: ${String(err)}`);
      throw new InternalServerErrorException(
        `Traefik dynamic config missing or unreadable (${path})`,
      );
    }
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

  private persistStateAndOverlay(state: MaintenanceState): void {
    const statePath = this.statePath();
    const overlayPath = this.overlayPath();
    assertDirWritable(dirname(statePath), "Maintenance state directory");
    assertDirWritable(dirname(overlayPath), "Traefik dynamic overlay directory");

    const yaml = emitTraefikMaintenanceYaml(
      buildMaintenanceOverlay(state, this.loadBaseRouters()),
    );
    atomicWriteFile(overlayPath, yaml);
    atomicWriteFile(statePath, `${JSON.stringify(state, null, 2)}\n`);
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
      this.persistStateAndOverlay(next);
    } catch (err) {
      this.log.error(`Maintenance persist failed: ${String(err)}`);
      const msg = err instanceof Error ? err.message : String(err);
      throw new InternalServerErrorException(
        msg.includes("not writable")
          ? msg
          : "Failed to persist maintenance state",
      );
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