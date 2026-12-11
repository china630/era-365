import { Controller, HttpException, HttpCode, Get, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { computePrismaMigrationHash } from "@era/satellite-kit/placement";
import { prisma } from "@/lib/prisma";
import { getSecret } from "@era/satellite-kit/secrets";
function assertServiceToken(headers: { get(name: string): string | null }): boolean {
  const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!token) return process.env.NODE_ENV !== "production";
  const auth = headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  return auth === token;
}

async function preflight(httpReq: Request) {
  if (!assertServiceToken({ get: (name) => nestHeader(httpReq, name) })) {
    throw new HttpException({ error: "Unauthorized" }, 401);
  }
  const mig = await computePrismaMigrationHash(prisma);
  const freeHint = process.env.ERA_PLACEMENT_DISK_FREE_BYTES?.trim();
  const freeBytes = freeHint ? Number(freeHint) : null;
  return {
    ok: true,
    migrationHash: mig.hash,
    migrationCount: mig.migrationCount,
    freeBytes: freeBytes != null && Number.isFinite(freeBytes) ? freeBytes : null,
    loginPath: "/login",
    healthPath: "/api/health",
  };
}

@Controller()
export class InternalV1PlacementPreflightController {
  @Get("api/internal/v1/placement/preflight")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    if (!assertServiceToken({ get: (name) => nestHeader(httpReq, name) })) {
      throw new HttpException({ error: "Unauthorized" }, 401);
    }
    return preflight(httpReq);
    });
  }

  @Post("api/internal/v1/placement/preflight")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  return preflight(httpReq);
    });
  }
}
