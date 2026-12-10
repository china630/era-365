import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { PrismaService } from "../prisma/prisma.service";
import { ROTATION_WINDOW_MS, secretRotationMode } from "@era/satellite-kit/secrets";
import {
  listManagedSecretStatus,
  rotateManagedSecret,
  SecretRotationLockedError,
} from "@era/satellite-kit/secrets/store";

@UseGuards(JwtAuthGuard, SuperAdminGuard)
@Controller("v1/admin/managed-secrets")
export class ManagedSecretsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    try {
      const secrets = await listManagedSecretStatus();
      return { secrets };
    } catch {
      throw new BadRequestException("managed secrets unavailable");
    }
  }

  @Post(":name/rotate")
  async rotate(@Param("name") rawName: string, @CurrentUser() user: EraJwtPayload) {
    const name = decodeURIComponent(rawName);
    try {
      const result = await rotateManagedSecret(name);
      try {
        await this.prisma.auditLog.create({
          data: {
            organizationId: user.organizationId,
            userId: user.sub,
            entityType: "managed_secret",
            entityId: name,
            action: "rotate",
            newValues: {
              name,
              rotatedAt: result.rotatedAt,
              windowSeconds: ROTATION_WINDOW_MS / 1000,
            },
          },
        });
      } catch {
        console.warn(`[managed-secrets] audit write failed for ${name}`);
      }
      return {
        ok: true as const,
        name,
        rotatedAt: result.rotatedAt,
        windowSeconds: ROTATION_WINDOW_MS / 1000,
      };
    } catch (err) {
      if (err instanceof SecretRotationLockedError) {
        throw new ForbiddenException(
          secretRotationMode(name) === "data-key" ? "rotation_requires_reencrypt" : "rotation_via_keyring",
        );
      }
      const message = err instanceof Error ? err.message : "";
      if (message.startsWith("unknown managed secret") || message.startsWith("rotate did not publish")) {
        throw new BadRequestException(message);
      }
      throw new BadRequestException("rotate failed");
    }
  }
}
