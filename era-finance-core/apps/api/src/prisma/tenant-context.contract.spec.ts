/**
 * Finance request-boundary tenant contract (unified ADR §1.1, wave 3 PR13).
 * Postgres block requires DATABASE_URL (CI: finance-tenant-contract.yml).
 */
import { ForbiddenException } from "@nestjs/common";
import { defer, firstValueFrom, throwError } from "rxjs";
import type { CallHandler, ExecutionContext } from "@nestjs/common";
import type { Prisma } from "@erafinance/database";
import { PrismaService } from "./prisma.service";
import { TenantContextInterceptor } from "./tenant-context.interceptor";
import {
  getTenantContext,
  runWithTenantContext,
  runWithTenantContextAsync,
} from "./tenant-context";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function httpContext(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url?.trim()) {
    throw new Error(
      "DATABASE_URL is required for Finance tenant contract Postgres tests (isolated CI DB only)",
    );
  }
  return url;
}

describe("Finance tenant context ALS contract", () => {
  it("has no store outside runWithTenantContext", () => {
    expect(getTenantContext()).toBeUndefined();
  });

  it("stores organizationId inside synchronous runWithTenantContext", () => {
    let seen: ReturnType<typeof getTenantContext>;
    runWithTenantContext(
      { organizationId: ORG_A, skipTenantFilter: false },
      () => {
        seen = getTenantContext();
      },
    );
    expect(seen).toEqual({ organizationId: ORG_A, skipTenantFilter: false });
    expect(getTenantContext()).toBeUndefined();
  });

  it("stores organizationId inside async runWithTenantContextAsync", async () => {
    const seen = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => {
        await Promise.resolve();
        return getTenantContext();
      },
    );
    expect(seen?.organizationId).toBe(ORG_A);
    expect(getTenantContext()).toBeUndefined();
  });

  it("restores outer context after nested inner run", async () => {
    const trace: (string | null)[] = [];
    await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => {
        trace.push(getTenantContext()?.organizationId ?? null);
        await runWithTenantContextAsync(
          { organizationId: ORG_B, skipTenantFilter: false },
          async () => {
            trace.push(getTenantContext()?.organizationId ?? null);
          },
        );
        trace.push(getTenantContext()?.organizationId ?? null);
      },
    );
    expect(trace).toEqual([ORG_A, ORG_B, ORG_A]);
  });

  it("clears context after a thrown error inside runWithTenantContextAsync", async () => {
    await expect(
      runWithTenantContextAsync(
        { organizationId: ORG_A, skipTenantFilter: false },
        async () => {
          throw new Error("boom");
        },
      ),
    ).rejects.toThrow("boom");
    expect(getTenantContext()).toBeUndefined();
  });

  it("isolates parallel org contexts across interleaved awaits", async () => {
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const seen: string[] = [];
    await Promise.all([
      runWithTenantContextAsync(
        { organizationId: ORG_A, skipTenantFilter: false },
        async () => {
          await delay(5);
          seen.push(`A:${getTenantContext()?.organizationId}`);
          await delay(5);
          seen.push(`A2:${getTenantContext()?.organizationId}`);
        },
      ),
      runWithTenantContextAsync(
        { organizationId: ORG_B, skipTenantFilter: false },
        async () => {
          await delay(2);
          seen.push(`B:${getTenantContext()?.organizationId}`);
          await delay(8);
          seen.push(`B2:${getTenantContext()?.organizationId}`);
        },
      ),
    ]);
    expect(seen.filter((s) => s.startsWith("A"))).toEqual([`A:${ORG_A}`, `A2:${ORG_A}`]);
    expect(seen.filter((s) => s.startsWith("B"))).toEqual([`B:${ORG_B}`, `B2:${ORG_B}`]);
  });
});

describe("Finance TenantContextInterceptor contract", () => {
  const interceptor = new TenantContextInterceptor();
  const deferCtx: CallHandler = {
    handle: () =>
      defer(async () => {
        await Promise.resolve();
        return getTenantContext();
      }),
  };

  it("uses JWT organizationId for signed-in staff", async () => {
    const ctx = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/invoices",
          user: { userId: "u1", organizationId: ORG_A, isSuperAdmin: false },
        }),
        deferCtx,
      ),
    );
    expect(ctx).toEqual({ organizationId: ORG_A, skipTenantFilter: false });
    expect(getTenantContext()).toBeUndefined();
  });

  it("prefers audit engagement org over JWT organizationId", async () => {
    const ctx = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/audit-hub/calculation/journal_posting/x",
          user: { userId: "u1", organizationId: ORG_A, isSuperAdmin: false },
          auditEngagementEffectiveOrgId: ORG_B,
        }),
        deferCtx,
      ),
    );
    expect((ctx as { organizationId?: string })?.organizationId).toBe(ORG_B);
  });

  it("uses buyer session organization when there is no staff user", async () => {
    const ctx = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/buyer/trade-credit",
          buyerSession: { organizationId: ORG_B },
        }),
        deferCtx,
      ),
    );
    expect(ctx).toEqual({ organizationId: ORG_B, skipTenantFilter: false });
  });

  it("sets null organization for anonymous requests", async () => {
    const ctx = await firstValueFrom(
      interceptor.intercept(
        httpContext({ originalUrl: "/api/health", user: undefined }),
        deferCtx,
      ),
    );
    expect(ctx).toEqual({ organizationId: null, skipTenantFilter: false });
  });

  it("enables skipTenantFilter only for super-admin under /api/admin", async () => {
    const admin = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/admin/orgs",
          user: { userId: "sa", organizationId: ORG_A, isSuperAdmin: true },
        }),
        deferCtx,
      ),
    );
    expect(admin).toEqual({ organizationId: ORG_A, skipTenantFilter: true });

    const reporting = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/reporting/trial-balance",
          user: { userId: "sa", organizationId: ORG_A, isSuperAdmin: true },
        }),
        deferCtx,
      ),
    );
    expect(reporting).toEqual({ organizationId: ORG_A, skipTenantFilter: false });
  });

  it("does not enable skipTenantFilter for non-super-admin on /api/admin", async () => {
    const ctx = await firstValueFrom(
      interceptor.intercept(
        httpContext({
          originalUrl: "/api/admin/security-blocks",
          user: { userId: "u1", organizationId: ORG_A, isSuperAdmin: false },
        }),
        deferCtx,
      ),
    );
    expect(ctx).toEqual({ organizationId: ORG_A, skipTenantFilter: false });
  });

  it("does not leave tenant ALS set after handler error (cold observable)", async () => {
    const failing: CallHandler = {
      handle: () =>
        defer(async () => {
          await Promise.resolve();
          throw new ForbiddenException("permission denied");
        }),
    };
    await expect(
      firstValueFrom(
        interceptor.intercept(
          httpContext({
            originalUrl: "/api/invoices",
            user: { userId: "u1", organizationId: ORG_A, isSuperAdmin: false },
          }),
          failing,
        ),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(getTenantContext()).toBeUndefined();
  });

  it("does not leave tenant ALS after observable error emission", async () => {
    const errStream: CallHandler = {
      handle: () => throwError(() => new Error("db down")),
    };
    await expect(
      firstValueFrom(
        interceptor.intercept(
          httpContext({
            originalUrl: "/api/invoices",
            user: { userId: "u1", organizationId: ORG_A, isSuperAdmin: false },
          }),
          errStream,
        ),
      ),
    ).rejects.toThrow("db down");
    expect(getTenantContext()).toBeUndefined();
  });
});

describe("Finance prisma tenant isolation (Postgres)", () => {
  let prisma: PrismaService;
  let deptAId: string;
  let deptBId: string;

  beforeAll(async () => {
    requireDatabaseUrl();
    process.env.PII_ENCRYPTION_KEY ??=
      "0123456789abcdef0123456789abcdef";
    process.env.PII_BLIND_INDEX_KEY ??=
      "0123456789abcdef0123456789abcdef";
    prisma = new PrismaService();
    await prisma.onModuleInit();

    await prisma.currency.upsert({
      where: { code: "AZN" },
      create: {
        code: "AZN",
        symbol: "AZN",
        nameAz: "Manat",
        nameRu: "Manat",
        nameEn: "Manat",
      },
      update: {},
    });

    await prisma.organization.upsert({
      where: { id: ORG_A },
      create: {
        id: ORG_A,
        name: "Tenant contract org A",
        taxIdBlindIndex: "fin-tenant-contract-a",
      },
      update: {},
    });
    await prisma.organization.upsert({
      where: { id: ORG_B },
      create: {
        id: ORG_B,
        name: "Tenant contract org B",
        taxIdBlindIndex: "fin-tenant-contract-b",
      },
      update: {},
    });

    const deptA = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () =>
        prisma.department.create({
          data: { organizationId: ORG_A, name: "Dept A contract" },
        }),
    );
    const deptB = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      async () =>
        prisma.department.create({
          data: { organizationId: ORG_B, name: "Dept B contract" },
        }),
    );
    deptAId = deptA.id;
    deptBId = deptB.id;
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.onModuleDestroy();
    }
  });

  it("rejects tenant model access with no ALS context", async () => {
    await expect(prisma.department.findMany()).rejects.toMatchObject({
      response: { message: "Tenant context required" },
    });
  });

  it("rejects tenant model access when organizationId is null", async () => {
    await expect(
      runWithTenantContextAsync(
        { organizationId: null, skipTenantFilter: false },
        async () => {
          expect(getTenantContext()).toEqual({
            organizationId: null,
            skipTenantFilter: false,
          });
          await prisma.department.findMany();
        },
      ),
    ).rejects.toMatchObject({
      response: { message: "Tenant context required" },
    });
  });

  it("stamps organizationId on create when omitted from caller payload", async () => {
    const row = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () =>
        prisma.department.create({
          data: { name: "Stamped dept A" } as Prisma.DepartmentUncheckedCreateInput,
        }),
    );
    expect(row.organizationId).toBe(ORG_A);
    await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => {
        await prisma.department.delete({ where: { id: row.id } });
      },
    );
  });

  it("org A cannot read B's department (findMany)", async () => {
    const rows = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => prisma.department.findMany({ where: { id: deptBId } }),
    );
    expect(rows).toHaveLength(0);
  });

  it("org B cannot read A's department (findMany)", async () => {
    const rows = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      async () => prisma.department.findMany({ where: { id: deptAId } }),
    );
    expect(rows).toHaveLength(0);
  });

  it("org A cannot update B's department", async () => {
    await expect(
      runWithTenantContextAsync(
        { organizationId: ORG_A, skipTenantFilter: false },
        async () =>
          prisma.department.update({
            where: { id: deptBId },
            data: { name: "Hijack B from A" },
          }),
      ),
    ).rejects.toBeTruthy();
    const stillB = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      async () => prisma.department.findFirst({ where: { id: deptBId } }),
    );
    expect(stillB?.name).toBe("Dept B contract");
  });

  it("org B cannot update A's department", async () => {
    await expect(
      runWithTenantContextAsync(
        { organizationId: ORG_B, skipTenantFilter: false },
        async () =>
          prisma.department.update({
            where: { id: deptAId },
            data: { name: "Hijack A from B" },
          }),
      ),
    ).rejects.toBeTruthy();
    const stillA = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => prisma.department.findFirst({ where: { id: deptAId } }),
    );
    expect(stillA?.name).toBe("Dept A contract");
  });

  it("org A cannot delete B's department (deleteMany)", async () => {
    const result = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => prisma.department.deleteMany({ where: { id: deptBId } }),
    );
    expect(result.count).toBe(0);
    const stillThere = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      async () => prisma.department.findFirst({ where: { id: deptBId } }),
    );
    expect(stillThere).not.toBeNull();
  });

  it("org B cannot delete A's department (deleteMany)", async () => {
    const result = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      async () => prisma.department.deleteMany({ where: { id: deptAId } }),
    );
    expect(result.count).toBe(0);
    const stillThere = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => prisma.department.findFirst({ where: { id: deptAId } }),
    );
    expect(stillThere).not.toBeNull();
  });

  it("lazy Prisma query runs inside ALS with async callback form", async () => {
    const row = await runWithTenantContextAsync(
      { organizationId: ORG_A, skipTenantFilter: false },
      async () => await prisma.department.findFirst({ where: { id: deptAId } }),
    );
    expect(row?.id).toBe(deptAId);
  });

  it("runs lazy Prisma inside ALS when sync callback invokes an async service method", async () => {
    const loadDept = async (id: string) =>
      prisma.department.findFirst({ where: { id } });
    const row = await runWithTenantContextAsync(
      { organizationId: ORG_B, skipTenantFilter: false },
      () => loadDept(deptBId),
    );
    expect(row?.id).toBe(deptBId);
  });

  it("rejects lazy Prisma when sync callback returns an unawaited PrismaPromise (FIN-TENANT-O1)", async () => {
    await expect(
      runWithTenantContextAsync(
        { organizationId: ORG_B, skipTenantFilter: false },
        () => prisma.department.findFirst({ where: { id: deptBId } }),
      ),
    ).rejects.toMatchObject({
      response: { message: "Tenant context required" },
    });
  });

  it("parallel org reads never cross-contaminate with async await callbacks", async () => {
    const [a, b] = await Promise.all([
      runWithTenantContextAsync(
        { organizationId: ORG_A, skipTenantFilter: false },
        async () => await prisma.department.findFirst({ where: { id: deptAId } }),
      ),
      runWithTenantContextAsync(
        { organizationId: ORG_B, skipTenantFilter: false },
        async () => await prisma.department.findFirst({ where: { id: deptBId } }),
      ),
    ]);
    expect(a?.organizationId).toBe(ORG_A);
    expect(b?.organizationId).toBe(ORG_B);
  });
});