import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getSecret } from "@era/satellite-kit/secrets";
import {
  SATELLITE_KEY_FNB,
  SatelliteEndpointRegistryService,
} from "../satellite-events/satellite-endpoint-registry.service";

export type FnbStaffOutletSyncAssignment = {
  cpEmploymentId: string;
  outletCode: string;
  isPrimary: boolean;
};

@Injectable()
export class FnbStaffOutletSyncService {
  private readonly log = new Logger(FnbStaffOutletSyncService.name);

  constructor(
    private readonly endpoints: SatelliteEndpointRegistryService,
    private readonly config: ConfigService,
  ) {}

  private serviceToken(): string {
    return (
      this.config.get<string>("SATELLITE_EVENT_SERVICE_TOKEN")?.trim() ||
      getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim() ||
      this.config.get<string>("CONTROL_PLANE_SERVICE_TOKEN")?.trim() ||
      ""
    );
  }

  private async fnbBaseUrl(organizationId: string): Promise<string | null> {
    const resolved = await this.endpoints.resolveEndpoint(
      organizationId,
      SATELLITE_KEY_FNB,
    );
    const env = (process.env.FNB_POS_API_URL ?? "").trim().replace(/\/$/, "");
    const base = (resolved?.baseUrl ?? env).replace(/\/$/, "");
    return base || null;
  }

  async pushAssignments(input: {
    organizationId: string;
    revision: number;
    assignments: FnbStaffOutletSyncAssignment[];
    registryOpsCodes?: string[];
  }): Promise<void> {
    if (input.assignments.length === 0) return;
    const token = this.serviceToken();
    if (!token) {
      this.log.warn("SATELLITE_EVENT_SERVICE_TOKEN missing; skip F&B staff-outlet sync");
      return;
    }
    const base = await this.fnbBaseUrl(input.organizationId);
    if (!base) {
      this.log.warn(`No F&B endpoint for org ${input.organizationId}; skip staff-outlet sync`);
      return;
    }
    const res = await fetch(`${base}/api/internal/v1/staff-outlet-access/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({
        organizationId: input.organizationId,
        revision: input.revision,
        assignments: input.assignments,
        registryOpsCodes: input.registryOpsCodes ?? [],
      }),
      signal: AbortSignal.timeout(
        Number(process.env.SATELLITE_FANOUT_TIMEOUT_MS ?? 15_000),
      ),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `F&B staff-outlet sync ${res.status} ${text.slice(0, 200)}`.trim(),
      );
    }
  }
}