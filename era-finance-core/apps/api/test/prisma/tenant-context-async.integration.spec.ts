/**
 * FIN-TENANT-O1: lazy PrismaPromise must start while ALS tenant context is still active.
 * Uses real PrismaService + Postgres (not a resolving mock).
 */
import { randomBytes } from "node:crypto";
import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import type { AccountingService } from "../../src/accounting/accounting.service";
import type { PostingAccountResolver } from "../../src/accounting/posting/posting-account-resolver.service";
import type { PostingJournalBuilder } from "../../src/accounting/posting/posting-journal-builder.service";
import type { VatDepositService } from "../../src/accounting/vat-deposit.service";
import type { CashOrderService } from "../../src/kassa/cash-order.service";
import type { InventoryService } from "../../src/inventory/inventory.service";
import type { IntegrationSyncRunService } from "../../src/integrations/integration-sync-run.service";
import type { MailService } from "../../src/mail/mail.service";
import type { PriceListsService } from "../../src/products/price-lists.service";
import type { InvoicePdfQueueService } from "../../src/invoices/invoice-pdf.queue";
import type { StorageService } from "../../src/storage/storage.interface";
import {
  CounterpartyKind,
  DigitalSignatureStatus,
  InvoiceStatus,
  RiskAuditStatus,
  RiskAuditType,
  RiskSeverity,
  SignatureProvider,
  SignedDocumentKind,
} from "@erafinance/database";
import { VoenIntegrityGuard } from "../../src/auth/guards/voen-integrity.guard";
import { InvoicesService } from "../../src/invoices/invoices.service";
import { findInOrganizations } from "../../src/prisma/organization-scan";
import { PrismaService } from "../../src/prisma/prisma.service";
import { runWithTenantContextAsync } from "../../src/prisma/tenant-context";
import { SignatureService } from "../../src/signature/signature.service";
import { GovSignatureAdapterFactory } from "../../src/signature/gov-signature.adapters";
import {
  blindIndex,
  encryptText,
} from "../../src/security/pii-crypto.util";

const describeIntegration =
  process.env.DATABASE_URL && process.env.PII_ENCRYPTION_KEY
    ? describe
    : describe.skip;

const VALID_VOEN_A = "1401556681";
const VALID_VOEN_B = "9900000011";
const PUBLIC_TOKEN_A =
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop";
const PUBLIC_TOKEN_B =
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.ZYXwvutsrqponmlkjihgfedcbaABCDEFGHIJKLMNOP";

function mockExecutionContext(orgId: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: { "accept-language": "az" },
        user: { organizationId: orgId },
      }),
    }),
  } as ExecutionContext;
}

describeIntegration("runWithTenantContextAsync (Postgres + Prisma extension)", () => {
  let prisma: PrismaService;
  let orgAId: string;
  let orgBId: string;
  let invoiceAId: string;
  let signatureLogAId: string;
  let riskDedupeA: string;
  let riskDedupeB: string;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();

    await prisma.currency.upsert({
      where: { code: "AZN" },
      create: {
        code: "AZN",
        symbol: "AZN",
        nameAz: "AZN",
        nameRu: "AZN",
        nameEn: "AZN",
      },
      update: {},
    });

    const orgA = await prisma.organization.create({
      data: {
        name: `FIN-TENANT-O1-A-${randomBytes(4).toString("hex")}`,
        taxIdBlindIndex: blindIndex("voen", VALID_VOEN_A),
        taxIdCipher: encryptText(VALID_VOEN_A),
      },
    });
    const orgB = await prisma.organization.create({
      data: {
        name: `FIN-TENANT-O1-B-${randomBytes(4).toString("hex")}`,
        taxIdBlindIndex: blindIndex("voen", VALID_VOEN_B),
        taxIdCipher: encryptText(VALID_VOEN_B),
      },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;
    riskDedupeA = `fin-tenant-o1-a-${randomBytes(6).toString("hex")}`;
    riskDedupeB = `fin-tenant-o1-b-${randomBytes(6).toString("hex")}`;

    await runWithTenantContextAsync(
      { organizationId: orgAId, skipTenantFilter: false },
      async () => {
        const cp = await prisma.counterparty.create({
          data: {
            organizationId: orgAId,
            kind: CounterpartyKind.LEGAL_ENTITY,
            nameCipher: encryptText("Tenant O1 CP A"),
          },
        });
        const inv = await prisma.invoice.create({
          data: {
            organizationId: orgAId,
            counterpartyId: cp.id,
            number: `INV-O1-A-${randomBytes(3).toString("hex")}`,
            status: InvoiceStatus.SENT,
            dueDate: new Date("2026-12-31"),
            totalAmount: 100,
            publicToken: PUBLIC_TOKEN_A,
          },
        });
        invoiceAId = inv.id;
        signatureLogAId = (
          await prisma.digitalSignatureLog.create({
            data: {
              organizationId: orgAId,
              documentId: inv.id,
              documentKind: SignedDocumentKind.INVOICE,
              provider: SignatureProvider.ASAN_IMZA,
              status: DigitalSignatureStatus.COMPLETED,
              signedAt: new Date(),
              certificateSubject: "CN=Test Signer",
            },
          })
        ).id;
        await prisma.riskAudit.create({
          data: {
            organizationId: orgAId,
            type: RiskAuditType.COMPLIANCE,
            severity: RiskSeverity.LOW,
            status: RiskAuditStatus.PENDING,
            description: "org A marker",
            dedupeKey: riskDedupeA,
          },
        });
      },
    );

    await runWithTenantContextAsync(
      { organizationId: orgBId, skipTenantFilter: false },
      async () => {
        const cp = await prisma.counterparty.create({
          data: {
            organizationId: orgBId,
            kind: CounterpartyKind.LEGAL_ENTITY,
            nameCipher: encryptText("Tenant O1 CP B"),
          },
        });
        await prisma.invoice.create({
          data: {
            organizationId: orgBId,
            counterpartyId: cp.id,
            number: `INV-O1-B-${randomBytes(3).toString("hex")}`,
            status: InvoiceStatus.SENT,
            dueDate: new Date("2026-12-31"),
            totalAmount: 50,
            publicToken: PUBLIC_TOKEN_B,
          },
        });
        await prisma.riskAudit.create({
          data: {
            organizationId: orgBId,
            type: RiskAuditType.FRAUD,
            severity: RiskSeverity.HIGH,
            status: RiskAuditStatus.PENDING,
            description: "org B high fraud",
            dedupeKey: riskDedupeB,
          },
        });
      },
    );
  });

  afterAll(async () => {
    if (!prisma) return;
    const ids = [orgAId, orgBId].filter((id): id is string => Boolean(id));
    if (ids.length > 0) {
      await prisma.organization.deleteMany({
        where: { id: { in: ids } },
      });
    }
    await prisma.onModuleDestroy();
  });

  it("sync callback returning lazy PrismaPromise resolves inside ALS without outer context", async () => {
    const rows = await runWithTenantContextAsync(
      { organizationId: orgAId, skipTenantFilter: false },
      () =>
        prisma.riskAudit.findMany({
          where: { dedupeKey: riskDedupeA },
        }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.organizationId).toBe(orgAId);
  });

  it("async callback with await still works", async () => {
    const count = await runWithTenantContextAsync(
      { organizationId: orgAId, skipTenantFilter: false },
      async () =>
        await prisma.riskAudit.count({
          where: { dedupeKey: riskDedupeA },
        }),
    );
    expect(count).toBe(1);
  });

  it("tenant model without ALS still throws Tenant context required", async () => {
    await expect(prisma.riskAudit.findMany()).rejects.toThrow(
      "Tenant context required",
    );
  });

  it("findInOrganizations with sync Prisma finder returns the owning org row only", async () => {
    const hit = await findInOrganizations(prisma, () =>
      prisma.invoice.findFirst({
        where: { publicToken: PUBLIC_TOKEN_A },
        select: { id: true, organizationId: true },
      }),
    );
    expect(hit).not.toBeNull();
    expect(hit!.organizationId).toBe(orgAId);
    expect(hit!.row.id).toBe(invoiceAId);

    const miss = await findInOrganizations(prisma, () =>
      prisma.invoice.findFirst({
        where: {
          publicToken:
            "cccccccc-cccc-4ccc-8ccc-cccccccccccc.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop",
        },
        select: { id: true },
      }),
    );
    expect(miss).toBeNull();
  });

  it("tenant context A does not return org B risk rows", async () => {
    const rows = await runWithTenantContextAsync(
      { organizationId: orgAId, skipTenantFilter: false },
      () => prisma.riskAudit.findMany({ where: { dedupeKey: riskDedupeB } }),
    );
    expect(rows).toHaveLength(0);
  });

  it("VoenIntegrityGuard counts risk audits under per-org ALS without outer context", async () => {
    const guard = new VoenIntegrityGuard(prisma);
    const ok = await guard.canActivate(mockExecutionContext(orgAId));
    expect(ok).toBe(true);

    await runWithTenantContextAsync(
      { organizationId: orgAId, skipTenantFilter: false },
      () =>
        prisma.riskAudit.create({
          data: {
            organizationId: orgAId,
            type: RiskAuditType.FRAUD,
            severity: RiskSeverity.HIGH,
            status: RiskAuditStatus.PENDING,
            description: "blocks voen guard",
            dedupeKey: `fin-tenant-o1-guard-${randomBytes(6).toString("hex")}`,
          },
        }),
    );

    await expect(
      guard.canActivate(mockExecutionContext(orgAId)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("InvoicesService public lookup finds invoice by token", async () => {
    const invoices = new InvoicesService(
      prisma,
      {} as AccountingService,
      {} as PostingAccountResolver,
      {} as PostingJournalBuilder,
      {} as VatDepositService,
      {} as InvoicePdfQueueService,
      {} as InventoryService,
      {} as MailService,
      { get: () => undefined } as unknown as ConfigService,
      {} as StorageService,
      {} as CashOrderService,
      {} as PriceListsService,
      {} as IntegrationSyncRunService,
    );
    const payload = await invoices.getPublicInvoiceByToken(PUBLIC_TOKEN_A);
    expect(payload.invoice.number).toMatch(/^INV-O1-A-/);
    expect(payload.organization.name).toContain("FIN-TENANT-O1-A");
  });

  it("SignatureService public verification finds completed signature log", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [
        PrismaService,
        SignatureService,
        {
          provide: GovSignatureAdapterFactory,
          useValue: {},
        },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    const signature = moduleRef.get(SignatureService);
    const row = await signature.getPublicVerification(signatureLogAId);
    expect(row).not.toBeNull();
    expect(row).not.toBeNull();
    const invoicePayload =
      row && "invoice" in row ? row.invoice : undefined;
    if (!invoicePayload) {
      throw new Error("expected invoice-backed public verification");
    }
    expect(row!.verified).toBe(true);
    expect(invoicePayload.number).toMatch(/^INV-O1-A-/);
  });
});