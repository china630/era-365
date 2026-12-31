import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import {
  OrganizationMembershipEventType,
  StaffCredentialClass,
  StaffLoginAliasKind,
  UserRole,
} from "@era365/database";
import { appendMembershipEvent } from "../organization/membership-history";
import { MdmService } from "../mdm/mdm.service";
import { ControlPlanePrismaService } from "../prisma/control-plane-prisma.service";
import { ReferralsService } from "../referrals/referrals.service";
import { TrialProvisionService } from "../subscription/trial-provision.service";
import { encryptText } from "../common/utils/mdm-crypto.util";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterUserDto } from "./dto/register-user.dto";
import type { SsoExchangeDto } from "./dto/sso-exchange.dto";
import type { EraJwtPayload } from "./jwt-payload.type";
import { resolvePermissionsForRole } from "./role-permissions";
import { resolveCpPermissionsForMembership } from "./cp-permission.service";
import { ALL_CP_PERMISSIONS } from "./cp-permissions";
import {
  accessTokenSignOptions,
  accessTokenVerifyOptions,
  jwksPublicKeys,
} from "./jwt-signing.util";
import {
  normalizeStaffLoginAliasValue,
  resolveStaffIdentifierKind,
  staffAliasKindsToTry,
  buildStaffSyntheticEmail,
  isStaffSyntheticEmail,
} from "./staff-identifier.util";
import { assertOrchestratorPortalLoginAttempt } from "./orchestrator-portal-login";
import {
  assertManagerPromotionIncludesPassword,
  assertPlainPasswordForAnyMembershipRoles,
  assertPlainPasswordForMembershipRole,
  assertPlainPasswordForStaffAccount,
} from "./staff-password-policy";
import {
  ensureStaffSessionRevocationRedisReadyForRefresh,
  isStaffBearerTokenRevoked,
  isStaffSessionRawTokenRevoked,
  isStaffSessionSidRevoked,
  revokeStaffSessionTokens,
  StaffSessionRevocationRedisUnavailableError,
} from "@era/satellite-kit/auth/staff-session-revocation";
import {
  hashStaffPlainPassword,
  verifyStaffPasswordHash,
} from "./staff-password.util";
import {
  replacePrimaryStaffPassword,
  verifyStaffPasswordForUser,
} from "./staff-password-registry";

/** Valid bcrypt hash used only to equalize login timing when the user is missing. */
const DUMMY_BCRYPT_HASH =
  "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: ControlPlanePrismaService,
    private readonly mdm: MdmService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly referrals: ReferralsService,
    private readonly trialProvision: TrialProvisionService,
  ) {}

  async resolveStaffUserByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, email: true, sessionVersion: true },
    });
    if (!user) {
      throw new UnauthorizedException("Staff user not found");
    }
    return {
      userId: user.id,
      email: user.email,
      sessionVersion: user.sessionVersion ?? 0,
    };
  }

  async verifyCredentialsForService(dto: {
    email?: string;
    identifier?: string;
    password: string;
    organizationId?: string;
  }) {
    const identifier = (dto.identifier ?? dto.email ?? "").trim();
    const loginResult = await this.login(
      {
        identifier,
        email: dto.email,
        password: dto.password,
        organizationId: dto.organizationId,
      },
      { forSatelliteCredentialVerify: true },
    );
    const user = await this.prisma.user.findUnique({
      where: { id: loginResult.user.id },
      select: { sessionVersion: true },
    });
    const memberships = await this.listMemberships(loginResult.user.id);
    const claims = loginResult.claims;
    return {
      userId: loginResult.user.id,
      email: loginResult.user.email,
      sessionVersion: user?.sessionVersion ?? 0,
      memberships,
      active: {
        organizationId: claims.organizationId,
        role: claims.role,
        roles: claims.roles,
        isOwner: claims.isOwner,
        permissions: claims.permissions ?? [],
        financeRole: claims.role,
      },
    };
  }

  async login(
    dto: LoginDto,
    options?: { forSatelliteCredentialVerify?: boolean },
  ) {
    const forSatellite = options?.forSatelliteCredentialVerify === true;
    const identifier = (dto.identifier ?? dto.email ?? "").trim();
    if (!identifier) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const user = await this.resolveStaffUserForLogin(
      identifier,
      dto.organizationId,
    );
    let ok = false;
    if (user) {
      ok = await verifyStaffPasswordForUser(this.prisma, user, dto.password);
    } else {
      await bcrypt.compare(dto.password, DUMMY_BCRYPT_HASH);
    }
    if (!user || !ok) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const memberships = await this.prisma.organizationMembership.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: { joinedAt: "asc" },
    });

    if (memberships.length === 0) {
      if (!forSatellite) {
        assertOrchestratorPortalLoginAttempt({
          identifier,
          password: dto.password,
          isSuperAdmin: user.isSuperAdmin,
          membershipRole: null,
        });
      }
      const claims = await this.buildClaims({
        sub: user.id,
        email: user.email,
        organizationId: null,
        role: null,
        isSuperAdmin: user.isSuperAdmin,
      });
      const { accessToken, refreshToken } = await this.issueStaffSessionTokens(
        claims,
        user.id,
        null,
      );
      return {
        accessToken,
        refreshToken,
        user: { id: user.id, email: user.email },
        claims,
      };
    }

    const membership = this.resolveLoginMembership(
      memberships,
      dto.organizationId,
    );
    if (!membership) {
      throw new UnauthorizedException("Organization access denied");
    }

    if (!forSatellite) {
      assertOrchestratorPortalLoginAttempt({
        identifier,
        password: dto.password,
        isSuperAdmin: user.isSuperAdmin,
        membershipRole: membership.role,
      });
    }

    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: membership.organizationId,
      role: membership.role,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: membership.organizationRoleId,
    });
    const { accessToken, refreshToken } = await this.issueStaffSessionTokens(
      claims,
      user.id,
      membership.organizationId,
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        organizationId: membership.organizationId,
        role: membership.role,
        roles: claims.roles,
        isOwner: claims.isOwner,
      },
      claims,
    };
  }

  async registerOrganizationForUser(
    userId: string,
    body: { name: string; taxId: string; referralCode?: string },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException("User not found");
    const { organizationId } = await this.mdm.registerOrganization({
      name: body.name,
      taxId: body.taxId,
      ownerUserId: userId,
    });
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { createdAt: true },
    });
    if (org) {
      await this.trialProvision.provisionOrgTrial(organizationId, org.createdAt);
    }
    if (body.referralCode?.trim()) {
      const orgFull = await this.prisma.organization.findUnique({
        where: { id: organizationId },
      });
      if (orgFull) {
        await this.prisma.$transaction(async (tx) => {
          await this.referrals.attachReferralOnSignupTx(tx, {
            organizationId,
            organizationCreatedAt: orgFull.createdAt,
            referralCode: body.referralCode,
          });
        });
      }
    }
    await this.prisma.organizationMembership.upsert({
      where: {
        userId_organizationId: { userId, organizationId },
      },
      create: {
        userId,
        organizationId,
        role: UserRole.OWNER,
      },
      update: { deletedAt: null, role: UserRole.OWNER },
    });
    // Link OrganizationRole FK (Wave 4) before issuing JWT.
    const { ensureSystemCpRoles } = await import("./ensure-system-cp-roles");
    await ensureSystemCpRoles(this.prisma, organizationId);
    const ownerRole = await this.prisma.organizationRole.findFirst({
      where: { organizationId, code: UserRole.OWNER },
      select: { id: true },
    });
    if (ownerRole) {
      await this.prisma.organizationMembership.update({
        where: { userId_organizationId: { userId, organizationId } },
        data: { organizationRoleId: ownerRole.id },
      });
    }
    // Newly registered company becomes home (matches “active org = new”).
    await this.prisma.organizationMembership.updateMany({
      where: { userId, deletedAt: null, NOT: { organizationId } },
      data: { isHome: false },
    });
    await this.prisma.organizationMembership.update({
      where: { userId_organizationId: { userId, organizationId } },
      data: { isHome: true },
    });
    await appendMembershipEvent(this.prisma, {
      organizationId,
      userId,
      eventType: OrganizationMembershipEventType.JOINED,
      actorUserId: userId,
      role: UserRole.OWNER,
      organizationRoleId: ownerRole?.id ?? null,
    });
    return this.switchOrganization(userId, organizationId);
  }

  async registerUser(dto: RegisterUserDto) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException("Email already registered");
    }
    const fn = dto.firstName.trim();
    const ln = dto.lastName.trim();
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstNameCipher: encryptText(fn),
        lastNameCipher: encryptText(ln),
      },
    });
    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: null,
      role: null,
      isSuperAdmin: user.isSuperAdmin,
    });
    const { accessToken, refreshToken } = await this.issueStaffSessionTokens(
      claims,
      user.id,
      null,
    );
    const memberships = await this.listMemberships(user.id);
    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, organizationId: null },
      claims,
      memberships,
    };
  }

  async refresh(refreshToken: string) {
    const refreshSecret =
      this.config.get<string>("ERA_JWT_REFRESH_SECRET") ??
      this.config.get<string>("ERA_JWT_SECRET");
    if (!refreshSecret) {
      throw new UnauthorizedException("Refresh not configured");
    }
    let payload: { sub: string; typ?: string; organizationId?: string | null };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
    if (payload.typ !== "refresh") {
      throw new UnauthorizedException("Invalid refresh token");
    }

    await this.assertOrchestratorRefreshAllowed(refreshToken, payload);

    const sessionSid = this.sessionSidFromPayload(
      payload as Record<string, unknown>,
    );

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    const tokenSessionVersion =
      typeof (payload as { sessionVersion?: number }).sessionVersion === "number"
        ? (payload as { sessionVersion?: number }).sessionVersion
        : 0;
    if (tokenSessionVersion !== (user.sessionVersion ?? 0)) {
      throw new UnauthorizedException("Session expired");
    }

    if (!payload.organizationId) {
      const claims = await this.buildClaims({
        sub: user.id,
        email: user.email,
        organizationId: null,
        role: null,
        isSuperAdmin: user.isSuperAdmin,
      });
      return {
        accessToken: await this.issueAccessToken(claims, sessionSid),
        claims,
      };
    }

    const m = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: user.id,
          organizationId: payload.organizationId,
        },
      },
    });
    if (!m || m.deletedAt) {
      throw new UnauthorizedException("Organization access revoked");
    }

    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: m.organizationId,
      role: m.role,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: m.organizationRoleId,
    });
    return {
      accessToken: await this.issueAccessToken(claims, sessionSid),
      claims,
    };
  }

  async switchOrganization(
    userId: string,
    organizationId: string,
    existingSessionSid?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException("User not found");

    const m = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId, organizationId },
      },
    });
    if (!m || m.deletedAt) {
      throw new UnauthorizedException("Organization access denied");
    }

    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: m.organizationId,
      role: m.role,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: m.organizationRoleId,
    });
    const { accessToken, refreshToken } = await this.issueStaffSessionTokens(
      claims,
      user.id,
      organizationId,
      existingSessionSid,
    );
    return { accessToken, refreshToken, claims };
  }

  async logoutStaffSession(input: {
    accessToken?: string | null;
    refreshToken?: string | null;
  }): Promise<void> {
    await revokeStaffSessionTokens({
      accessToken: input.accessToken,
      refreshToken: input.refreshToken,
    });
  }

  async listMemberships(userId: string) {
    const rows = await this.prisma.organizationMembership.findMany({
      where: { userId, deletedAt: null },
      orderBy: { joinedAt: "asc" },
    });
    const orgIds = rows.map((r) => r.organizationId);
    const orgs =
      orgIds.length > 0
        ? await this.prisma.organization.findMany({
            where: { id: { in: orgIds } },
            select: {
              id: true,
              name: true,
              ownerId: true,
              operatingMode: true,
              parentOrgId: true,
            },
          })
        : [];
    const orgMap = new Map(orgs.map((o) => [o.id, o]));
    return rows.map((m) => {
      const org = orgMap.get(m.organizationId);
      return {
        organizationId: m.organizationId,
        organizationName: org?.name ?? null,
        role: m.role,
        isOwner: org?.ownerId === userId,
        isHome: m.isHome,
        operatingMode: org?.operatingMode ?? null,
        parentOrgId: org?.parentOrgId ?? null,
        joinedAt: m.joinedAt,
      };
    });
  }

  async setHomeOrganization(userId: string, organizationId: string) {
    const m = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId, organizationId },
      },
    });
    if (!m || m.deletedAt) {
      throw new UnauthorizedException("Organization access denied");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.updateMany({
        where: { userId, deletedAt: null },
        data: { isHome: false },
      });
      await tx.organizationMembership.update({
        where: { userId_organizationId: { userId, organizationId } },
        data: { isHome: true },
      });
    });
    return this.listMemberships(userId);
  }

  /**
   * Resolve orchestrator user by email or org-scoped login/phone alias.
   * Login/phone require organizationId when multiple orgs could share display values.
   */
  async resolveStaffUserForLogin(
    identifier: string,
    organizationId?: string | null,
  ) {
    const raw = identifier.trim();
    if (!raw) return null;
    const kind = resolveStaffIdentifierKind(raw);
    const select = {
      id: true,
      email: true,
      passwordHash: true,
      isSuperAdmin: true,
      sessionVersion: true,
    } as const;
    if (kind === "EMAIL") {
      return this.prisma.user.findUnique({
        where: { email: raw.toLowerCase() },
        select,
      });
    }
    const orgId = organizationId?.trim();
    if (!orgId) return null;
    const kindsToTry =
      staffAliasKindsToTry(raw).length > 0
        ? staffAliasKindsToTry(raw)
        : [kind as StaffLoginAliasKind];
    for (const aliasKind of kindsToTry as StaffLoginAliasKind[]) {
      const alias = await this.prisma.userStaffLoginAlias.findUnique({
        where: {
          organizationId_kind_normalizedValue: {
            organizationId: orgId,
            kind: aliasKind,
            normalizedValue: normalizeStaffLoginAliasValue(aliasKind, raw),
          },
        },
        select: { user: { select } },
      });
      if (alias?.user) return alias.user;
    }
    return null;
  }

  /** Upsert org-scoped login/phone aliases; never steal an alias from another user. */
  async upsertStaffLoginAliases(input: {
    userId: string;
    organizationId: string;
    login?: string | null;
    phone?: string | null;
  }): Promise<{ conflicts: string[] }> {
    const conflicts: string[] = [];
    const rows: Array<{ kind: StaffLoginAliasKind; value: string }> = [];
    const login = input.login?.trim();
    const phone = input.phone?.trim();
    if (login) rows.push({ kind: StaffLoginAliasKind.LOGIN, value: login });
    if (phone) rows.push({ kind: StaffLoginAliasKind.PHONE, value: phone });
    for (const row of rows) {
      const normalizedValue = normalizeStaffLoginAliasValue(row.kind, row.value);
      const clash = await this.prisma.userStaffLoginAlias.findUnique({
        where: {
          organizationId_kind_normalizedValue: {
            organizationId: input.organizationId,
            kind: row.kind,
            normalizedValue,
          },
        },
        select: { userId: true },
      });
      if (clash && clash.userId !== input.userId) {
        conflicts.push(
          `${row.kind}:${normalizedValue} org=${input.organizationId} held by ${clash.userId}`,
        );
        continue;
      }
      if (clash) continue;
      await this.prisma.userStaffLoginAlias.create({
        data: {
          userId: input.userId,
          organizationId: input.organizationId,
          kind: row.kind,
          normalizedValue,
        },
      });
    }
    return { conflicts };
  }

  /**
   * Ensure orchestrator user + membership + aliases for a workforce employment (hire / reprovision).
   */
  async syncPlatformStaffFromEmployment(input: {
    employmentId: string;
    organizationId: string;
    login: string;
    phone?: string | null;
    pinHash: string | null;
  }): Promise<{ platformUserId: string; conflicts: string[] }> {
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: input.employmentId, organizationId: input.organizationId },
      select: { platformUserId: true, status: true },
    });
    if (!employment || employment.status !== "ACTIVE") {
      throw new BadRequestException("Employment not active");
    }

    let userId = employment.platformUserId;
    const conflicts: string[] = [];
    const syntheticEmail = buildStaffSyntheticEmail({
      login: input.login,
      organizationId: input.organizationId,
    });

    if (!userId) {
      const created = await this.prisma.user.create({
        data: {
          email: syntheticEmail,
          passwordHash: input.pinHash ?? "",
        },
        select: { id: true },
      });
      userId = created.id;
      await this.prisma.workforceEmployment.update({
        where: { id: input.employmentId },
        data: { platformUserId: userId },
      });
      const membership = await this.prisma.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: input.organizationId,
          },
        },
      });
      if (!membership) {
        await this.prisma.organizationMembership.create({
          data: {
            userId,
            organizationId: input.organizationId,
            role: UserRole.USER,
            isHome: true,
          },
        });
      }
    } else if (input.pinHash) {
      await replacePrimaryStaffPassword(this.prisma, userId, input.pinHash);
      const userRow = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (
        userRow &&
        (!userRow.email?.trim() || isStaffSyntheticEmail(userRow.email))
      ) {
        await this.prisma.user.update({
          where: { id: userId },
          data: { email: syntheticEmail },
        });
      }
    }

    const aliasResult = await this.upsertStaffLoginAliases({
      userId,
      organizationId: input.organizationId,
      login: input.login,
      phone: input.phone,
    });
    conflicts.push(...aliasResult.conflicts);
    return { platformUserId: userId, conflicts };
  }

  /** S2S: migration backfill — replace primary hash only (no alternate table). */
  async syncStaffCredentialFromSatellite(input: {
    userId: string;
    passwordHash: string;
    mode: "replace";
    label?: string | null;
  }): Promise<{ ok: true }> {
    const userId = input.userId.trim();
    if (!userId) {
      throw new BadRequestException("userId required");
    }
    const hash = input.passwordHash?.trim();
    if (!hash) {
      throw new BadRequestException("passwordHash required");
    }
    const exists = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) {
      throw new BadRequestException("User not found");
    }
    await replacePrimaryStaffPassword(this.prisma, userId, hash);
    return { ok: true };
  }

  /** S2S: create or update orchestrator staff account before satellite local profile row. */
  async upsertSatelliteStaffAccount(input: {
    organizationId: string;
    login: string;
    plainPassword?: string;
    platformUserId?: string | null;
    phone?: string | null;
    email?: string | null;
    membershipRole?: UserRole;
    staffCredentialClass?: StaffCredentialClass;
  }): Promise<{ userId: string; sessionVersion: number }> {
    const organizationId = input.organizationId.trim();
    const login = input.login.trim();
    if (!organizationId || !login) {
      throw new BadRequestException("organizationId and login required");
    }
    const role = input.membershipRole ?? UserRole.USER;
    const credentialClass =
      input.staffCredentialClass ?? StaffCredentialClass.STAFF;
    const plainPassword = input.plainPassword?.trim() ?? "";
    let userId = input.platformUserId?.trim() ?? "";
    let previousClass: StaffCredentialClass = StaffCredentialClass.STAFF;
    if (userId) {
      const existing = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { staffCredentialClass: true },
      });
      if (!existing) {
        throw new BadRequestException("User not found");
      }
      previousClass = existing.staffCredentialClass;
    }
    assertManagerPromotionIncludesPassword({
      previousStaffCredentialClass: previousClass,
      nextStaffCredentialClass: credentialClass,
      plainPassword,
    });
    if (!plainPassword) {
      if (!userId) {
        throw new BadRequestException("plainPassword required for new staff");
      }
      await this.prisma.user.update({
        where: { id: userId },
        data: { staffCredentialClass: credentialClass },
      });
      await this.upsertStaffLoginAliases({
        userId,
        organizationId,
        login,
        phone: input.phone,
      });
      const row = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { sessionVersion: true },
      });
      return { userId, sessionVersion: row?.sessionVersion ?? 0 };
    }
    assertPlainPasswordForStaffAccount({
      plain: plainPassword,
      membershipRoles: [role],
      staffCredentialClass: credentialClass,
    });
    const passwordHash = await hashStaffPlainPassword(plainPassword);
    const syntheticEmail = buildStaffSyntheticEmail({ login, organizationId });
    const email = input.email?.trim().toLowerCase() || syntheticEmail;

    if (userId) {
      await replacePrimaryStaffPassword(this.prisma, userId, passwordHash);
      await this.prisma.user.update({
        where: { id: userId },
        data: { staffCredentialClass: credentialClass },
      });
    } else {
      const created = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          staffCredentialClass: credentialClass,
        },
        select: { id: true, sessionVersion: true },
      });
      userId = created.id;
      const membership = await this.prisma.organizationMembership.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
      });
      if (!membership) {
        await this.prisma.organizationMembership.create({
          data: { userId, organizationId, role, isHome: true },
        });
      }
    }

    await this.upsertStaffLoginAliases({
      userId,
      organizationId,
      login,
      phone: input.phone,
    });

    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { sessionVersion: true },
    });
    return { userId, sessionVersion: row?.sessionVersion ?? 0 };
  }

  async setStaffPlainPassword(input: {
    userId: string;
    plainPassword: string;
    staffCredentialClass?: StaffCredentialClass;
  }): Promise<{ ok: true; sessionVersion: number }> {
    const userId = input.userId.trim();
    if (!userId) throw new BadRequestException("userId required");
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { userId, deletedAt: null },
      select: { role: true },
    });
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { staffCredentialClass: true, sessionVersion: true },
    });
    if (!user) throw new BadRequestException("User not found");
    const nextClass =
      input.staffCredentialClass ?? user.staffCredentialClass;
    assertManagerPromotionIncludesPassword({
      previousStaffCredentialClass: user.staffCredentialClass,
      nextStaffCredentialClass: nextClass,
      plainPassword: input.plainPassword,
    });
    assertPlainPasswordForStaffAccount({
      plain: input.plainPassword,
      membershipRoles: memberships.map((m) => m.role),
      staffCredentialClass: nextClass,
    });
    const passwordHash = await hashStaffPlainPassword(input.plainPassword);
    if (nextClass !== user.staffCredentialClass) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { staffCredentialClass: nextClass },
      });
    }
    await replacePrimaryStaffPassword(this.prisma, userId, passwordHash);
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { sessionVersion: true },
    });
    return { ok: true, sessionVersion: row?.sessionVersion ?? 0 };
  }

  /** Roll back orchestrator row when satellite local create failed after upsert. */
  async rollbackSatelliteStaffAccount(userId: string): Promise<{ ok: true }> {
    const id = userId.trim();
    if (!id) throw new BadRequestException("userId required");
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { platformUserId: id },
      select: { id: true },
    });
    if (employment) {
      throw new ConflictException(
        "Cannot rollback staff linked to workforce employment",
      );
    }
    await this.prisma.user.delete({ where: { id } });
    return { ok: true };
  }

  private resolveLoginMembership<
    T extends { organizationId: string; isHome: boolean },
  >(memberships: T[], organizationId?: string | null): T | undefined {
    if (organizationId) {
      return memberships.find((m) => m.organizationId === organizationId);
    }
    return memberships.find((m) => m.isHome) ?? memberships[0];
  }

  private readonly usedSsoSignatures = new Map<string, number>();

  private consumeSsoSignature(signature: string, expiresAtSec: number): void {
    const now = Math.floor(Date.now() / 1000);
    for (const [sig, exp] of this.usedSsoSignatures) {
      if (exp < now) this.usedSsoSignatures.delete(sig);
    }
    const key = signature.trim().toLowerCase();
    if (!key || expiresAtSec < now || this.usedSsoSignatures.has(key)) {
      throw new UnauthorizedException("SSO ticket already used or expired");
    }
    this.usedSsoSignatures.set(key, expiresAtSec);
  }

  async ssoExchange(dto: SsoExchangeDto) {
    const secret = this.config.get<string>("ERA_SSO_SHARED_SECRET");
    if (!secret) {
      throw new UnauthorizedException("SSO not configured");
    }
    const expiresAtSec =
      dto.expiresAt > 1e12
        ? Math.floor(dto.expiresAt / 1000)
        : dto.expiresAt;
    const payload = `${dto.email}|${dto.organizationId}|${expiresAtSec}`;
    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    const sigBuf = Buffer.from(dto.signature, "hex");
    const expBuf = Buffer.from(expected, "hex");
    if (
      sigBuf.length !== expBuf.length ||
      !timingSafeEqual(sigBuf, expBuf) ||
      Math.floor(Date.now() / 1000) > expiresAtSec
    ) {
      throw new UnauthorizedException("Invalid SSO signature");
    }
    // SEC-SSO-01: one-time consume
    this.consumeSsoSignature(dto.signature, expiresAtSec);

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    const m = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: user.id,
          organizationId: dto.organizationId,
        },
      },
    });
    if (!m || m.deletedAt) {
      throw new UnauthorizedException("Organization access denied");
    }

    // SEC-SSO-02: never trust client role — membership is source of truth
    const role = m.role;
    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: dto.organizationId,
      role,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: m.organizationRoleId,
    });
    const accessToken = await this.issueAccessToken(claims);
    return { accessToken, claims, financeRole: role };
  }

  /**
   * SEC-SSO-02 / SEC-SSO-03: mint only for active membership; HMAC covers financeRole (v2).
   */
  async createSatelliteSsoTicket(input: {
    userId: string;
    email: string;
    organizationId: string | null;
  }): Promise<{
    email: string;
    fullName: string;
    organizationId: string;
    expiresAt: number;
    signature: string;
    financeRole: string;
    jti: string;
  }> {
    const secret = this.config.get<string>("ERA_SSO_SHARED_SECRET");
    if (!secret) {
      throw new UnauthorizedException("SSO not configured");
    }
    if (!input.organizationId) {
      throw new UnauthorizedException("No active organization for SSO launch");
    }
    const membership = await this.prisma.organizationMembership.findFirst({
      where: {
        userId: input.userId,
        organizationId: input.organizationId,
        deletedAt: null,
      },
    });
    if (!membership) {
      throw new UnauthorizedException(
        "Not a member of the requested organization",
      );
    }
    const financeRole = String(membership.role);
    const expiresAt = Math.floor(Date.now() / 1000) + 300;
    const jti = randomUUID().replace(/-/g, "");
    // SEC-SSO-01: HMAC v3 includes jti
    const payload = `${input.email}|${input.organizationId}|${expiresAt}|${financeRole}|${jti}`;
    const signature = createHmac("sha256", secret).update(payload).digest("hex");
    return {
      email: input.email,
      fullName: input.email.split("@")[0] ?? "User",
      organizationId: input.organizationId,
      expiresAt,
      signature,
      financeRole,
      jti,
    };
  }

  async verifyAccessToken(token: string): Promise<EraJwtPayload> {
    const issuer =
      this.config.get<string>("ERA_JWT_ISSUER") ?? "era-orchestrator";
    const audience =
      this.config.get<string>("ERA_JWT_AUDIENCE_FINANCE") ??
      "era-finance-core";
    const verify = accessTokenVerifyOptions(this.config, token);
    const payload = await this.jwt.verifyAsync<EraJwtPayload>(token, {
      issuer,
      audience,
      algorithms: verify.algorithms,
      // KeyObject is valid for jsonwebtoken RS256; NestJS types only allow string|Buffer.
      secret: verify.secret as never,
    });
    await this.assertAccessTokenNotRevoked(token, payload);
    await this.assertMembershipStillActive(payload);
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { sessionVersion: true },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    if ((payload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
      throw new UnauthorizedException("Session expired");
    }
    return payload;
  }

  /**
   * Access JWTs are stateless. A deactivated membership must fail the next
   * request for that organizationId only. Other orgs on the same user stay valid.
   */
  async assertMembershipStillActive(payload: {
    sub: string;
    organizationId?: string | null;
  }): Promise<void> {
    if (!payload.organizationId) return;
    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: payload.sub,
          organizationId: payload.organizationId,
        },
      },
      select: { deletedAt: true },
    });
    if (!membership || membership.deletedAt) {
      throw new UnauthorizedException("Organization access revoked");
    }
  }

  private async buildClaims(input: {
    sub: string;
    email: string;
    organizationId: string | null;
    role: UserRole | null;
    isSuperAdmin: boolean;
    organizationRoleId?: string | null;
  }): Promise<EraJwtPayload> {
    let isOwner = false;
    if (input.organizationId && input.role === "OWNER") {
      isOwner = true;
    } else if (input.organizationId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: input.organizationId },
        select: { ownerId: true },
      });
      isOwner = org?.ownerId === input.sub;
    }
    const roles = input.role ? [input.role] : [];

    let permissions: string[] = [];
    if (input.isSuperAdmin || isOwner) {
      permissions = [...ALL_CP_PERMISSIONS];
    } else if (input.organizationId && input.role) {
      permissions = await resolveCpPermissionsForMembership(this.prisma, {
        userId: input.sub,
        organizationId: input.organizationId,
        role: input.role,
        organizationRoleId: input.organizationRoleId,
        isSuperAdmin: input.isSuperAdmin,
        isOwner,
      });
    } else {
      permissions = resolvePermissionsForRole(input.role, {
        isSuperAdmin: input.isSuperAdmin,
      });
    }

    const versionRow = await this.prisma.user.findUnique({
      where: { id: input.sub },
      select: { sessionVersion: true },
    });

    return {
      sub: input.sub,
      email: input.email,
      organizationId: input.organizationId,
      role: input.role,
      roles,
      permissions,
      isOwner,
      isSuperAdmin: input.isSuperAdmin,
      sessionVersion: versionRow?.sessionVersion ?? 0,
    };
  }

  issueAccessToken(
    claims: EraJwtPayload,
    sessionSid?: string,
  ): Promise<string> {
    const sid = sessionSid?.trim() || randomUUID();
    const issuer =
      this.config.get<string>("ERA_JWT_ISSUER") ?? "era-orchestrator";
    const audience =
      this.config.get<string>("ERA_JWT_AUDIENCE_FINANCE") ??
      "era-finance-core";
    const sign = accessTokenSignOptions(this.config);
    const expiresIn = (this.config.get<string>("ERA_JWT_ACCESS_EXPIRES") ??
      "12h") as `${number}h`;
    return this.jwt.signAsync(
      { ...claims, sid },
      {
        issuer,
        audience,
        algorithm: sign.algorithm,
        // KeyObject is valid for jsonwebtoken RS256; NestJS types only allow string|Buffer.
        secret: sign.secret as never,
        ...(sign.keyid ? { keyid: sign.keyid } : {}),
        expiresIn,
        jwtid: sid,
      },
    );
  }

  private async issueStaffSessionTokens(
    claims: EraJwtPayload,
    userId: string,
    organizationId: string | null,
    existingSessionSid?: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const sessionSid = existingSessionSid?.trim() || randomUUID();
    const accessToken = await this.issueAccessToken(claims, sessionSid);
    const refreshToken = await this.issueRefreshToken(
      userId,
      organizationId,
      sessionSid,
    );
    return { accessToken, refreshToken };
  }

  private sessionSidFromPayload(
    payload: Record<string, unknown>,
  ): string | undefined {
    const sid = payload.sid;
    const jti = payload.jti;
    if (typeof sid === "string" && sid.trim()) return sid.trim();
    if (typeof jti === "string" && jti.trim()) return jti.trim();
    return undefined;
  }

  private async assertOrchestratorRefreshAllowed(
    rawToken: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    try {
      await ensureStaffSessionRevocationRedisReadyForRefresh();
      const sid = this.sessionSidFromPayload(payload);
      if (sid) {
        if (await isStaffSessionSidRevoked(sid, { forRefresh: true })) {
          throw new UnauthorizedException("Session revoked");
        }
      } else if (
        await isStaffSessionRawTokenRevoked(rawToken, { forRefresh: true })
      ) {
        throw new UnauthorizedException("Session revoked");
      }
    } catch (e) {
      if (
        e instanceof UnauthorizedException ||
        (e instanceof Error &&
          e.name === StaffSessionRevocationRedisUnavailableError.name)
      ) {
        if (e instanceof UnauthorizedException) throw e;
        throw new ServiceUnavailableException(
          "Session revocation store unavailable",
        );
      }
      throw e;
    }
  }

  private async assertAccessTokenNotRevoked(
    rawToken: string,
    _payload: EraJwtPayload,
  ): Promise<void> {
    if (await isStaffBearerTokenRevoked(rawToken.trim())) {
      throw new UnauthorizedException("Session revoked");
    }
  }

  async issueRefreshToken(
    userId: string,
    organizationId: string | null,
    sessionSid?: string,
  ): Promise<string> {
    const refreshSecret =
      this.config.get<string>("ERA_JWT_REFRESH_SECRET") ??
      this.config.get<string>("ERA_JWT_SECRET");
    if (!refreshSecret) {
      throw new UnauthorizedException("Refresh not configured");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { sessionVersion: true },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    const sid = sessionSid?.trim() || randomUUID();
    return this.jwt.signAsync(
      {
        sub: userId,
        organizationId,
        typ: "refresh",
        sessionVersion: user.sessionVersion ?? 0,
        sid,
      },
      {
        secret: refreshSecret,
        expiresIn: (this.config.get<string>("ERA_JWT_REFRESH_EXPIRES") ??
          "7d") as `${number}d`,
        jwtid: sid,
      },
    );
  }

  jwksStub() {
    const { keys } = jwksPublicKeys(this.config);
    if (keys.length > 0) return { keys };
    return {
      keys: [],
      note: "RS256 JWKS — set ERA_JWT_RS256_JWK + ERA_JWT_SIGNING_MODE=rs256|dual",
    };
  }

  private readonly handoffTickets = new Map<
    string,
    { userId: string; organizationId: string | null; expiresAt: number }
  >();

  async createFinanceHandoffTicket(input: {
    userId: string;
    organizationId: string | null;
  }): Promise<{ ticket: string; expiresAt: string }> {
    const organizationId =
      input.organizationId ??
      (
        await this.prisma.organizationMembership.findFirst({
          where: { userId: input.userId, deletedAt: null, isHome: true },
          select: { organizationId: true },
        })
      )?.organizationId ??
      (
        await this.prisma.organizationMembership.findFirst({
          where: { userId: input.userId, deletedAt: null },
          orderBy: { joinedAt: "asc" },
          select: { organizationId: true },
        })
      )?.organizationId ??
      null;
    const ticket = `fh_${randomUUID().replace(/-/g, "")}`;
    const expiresAt = Date.now() + 60_000;
    this.handoffTickets.set(ticket, {
      userId: input.userId,
      organizationId,
      expiresAt,
    });
    return { ticket, expiresAt: new Date(expiresAt).toISOString() };
  }

  /**
   * S2S: mint Orchestrator staff JWT pair after Finance validated satellite SSO
   * (CP `/cp` proxy cookies — no password and no second SSO consume).
   */
  async mintStaffCpSessionTokens(input: {
    userId: string;
    organizationId: string;
  }): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
    });
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    const membership = await this.prisma.organizationMembership.findFirst({
      where: {
        userId: input.userId,
        organizationId: input.organizationId,
        deletedAt: null,
      },
    });
    if (!membership) {
      throw new UnauthorizedException("Organization access denied");
    }
    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId: input.organizationId,
      role: membership.role,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: membership.organizationRoleId,
    });
    return this.issueStaffSessionTokens(claims, user.id, input.organizationId);
  }

  async redeemFinanceHandoffTicket(ticket: string): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    const row = this.handoffTickets.get(ticket);
    this.handoffTickets.delete(ticket);
    if (!row || row.expiresAt < Date.now()) {
      throw new UnauthorizedException("Handoff ticket invalid or expired");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: row.userId },
    });
    if (!user) throw new UnauthorizedException("User not found");
    let organizationId = row.organizationId;
    if (!organizationId) {
      organizationId =
        (
          await this.prisma.organizationMembership.findFirst({
            where: { userId: row.userId, deletedAt: null, isHome: true },
            select: { organizationId: true },
          })
        )?.organizationId ??
        (
          await this.prisma.organizationMembership.findFirst({
            where: { userId: row.userId, deletedAt: null },
            orderBy: { joinedAt: "asc" },
            select: { organizationId: true },
          })
        )?.organizationId ??
        null;
    }
    const membership = organizationId
      ? await this.prisma.organizationMembership.findFirst({
          where: {
            userId: row.userId,
            organizationId,
            deletedAt: null,
          },
        })
      : null;
    const claims = await this.buildClaims({
      sub: user.id,
      email: user.email,
      organizationId,
      role: membership?.role ?? null,
      isSuperAdmin: user.isSuperAdmin,
      organizationRoleId: membership?.organizationRoleId,
    });
    return this.issueStaffSessionTokens(claims, user.id, organizationId);
  }
}
