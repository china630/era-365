import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { CommercialOutletStatus, type CommercialOutlet } from "@era365/database";
import { getSecret } from "@era/satellite-kit/secrets";
import {
  SATELLITE_KEY_FNB,
  SatelliteEndpointRegistryService,
} from "../satellite-events/satellite-endpoint-registry.service";

@Injectable()
export class FnbOutletMaterializeService {
  private readonly log = new Logger(FnbOutletMaterializeService.name);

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

  async materializeOutlet(row: CommercialOutlet): Promise<void> {
    if (row.satelliteKey !== SATELLITE_KEY_FNB) return;
    const token = this.serviceToken();
    if (!token) {
      this.log.warn("SATELLITE_EVENT_SERVICE_TOKEN missing; skip F&B outlet materialize");
      return;
    }
    const base = await this.fnbBaseUrl(row.organizationId);
    if (!base) {
      this.log.warn(
        `No F&B endpoint for org ${row.organizationId}; skip outlet ${row.code}`,
      );
      return;
    }
    const res = await fetch(`${base}/api/internal/v1/commercial-outlets/upsert`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({
        organizationId: row.organizationId,
        code: row.code,
        name: row.name,
        status: row.status,
      }),
      signal: AbortSignal.timeout(
        Number(process.env.SATELLITE_FANOUT_TIMEOUT_MS ?? 15_000),
      ),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `F&B outlet materialize ${res.status} ${text.slice(0, 160)}`.trim(),
      );
    }
  }

  async materializeOutlets(rows: CommercialOutlet[]): Promise<{ synced: number }> {
    const fnbRows = rows.filter((r) => r.satelliteKey === SATELLITE_KEY_FNB);
    if (fnbRows.length === 0) return { synced: 0 };

    const token = this.serviceToken();
    if (!token) {
      this.log.warn("SATELLITE_EVENT_SERVICE_TOKEN missing; skip F&B outlet backfill");
      return { synced: 0 };
    }
    const organizationId = fnbRows[0]!.organizationId;
    const base = await this.fnbBaseUrl(organizationId);
    if (!base) {
      this.log.warn(`No F&B endpoint for org ${organizationId}; skip backfill`);
      return { synced: 0 };
    }

    const res = await fetch(`${base}/api/internal/v1/commercial-outlets/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({
        organizationId,
        outlets: fnbRows.map((r) => ({
          code: r.code,
          name: r.name,
          status: r.status as CommercialOutletStatus,
        })),
      }),
      signal: AbortSignal.timeout(
        Number(process.env.SATELLITE_FANOUT_TIMEOUT_MS ?? 30_000),
      ),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `F&B outlet backfill ${res.status} ${text.slice(0, 160)}`.trim(),
      );
    }
    const parsed = (await res.json().catch(() => null)) as { synced?: number } | null;
    return { synced: parsed?.synced ?? fnbRows.length };
  }

  fireAndForget(row: CommercialOutlet): void {
    void this.materializeOutlet(row).catch((err) => {
      this.log.warn(
        `F&B outlet materialize failed org=${row.organizationId} code=${row.code}: ${
          err instanceof Error ? err.message : "unknown"
        }`,
      );
    });
  }
}