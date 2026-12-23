import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  LedgerType,
  NotificationSeverity,
  Prisma,
  SatelliteQtyLineParkStatus,
  StockMovementReason,
  StockMovementType,
  type PostingRole,
} from "@erafinance/database";
import { NotificationService } from "../notifications/notification.service";
import { AccountingService, type PostTransactionLine } from "../accounting/accounting.service";
import { InventoryService } from "../inventory/inventory.service";
import { PrismaService } from "../prisma/prisma.service";
import { PostingAccountResolver } from "../accounting/posting/posting-account-resolver.service";
import { bakuDateKey } from "@era/satellite-kit/time";

export const SATELLITE_QTY_PARK_SOURCE_HOTEL = "HOTEL_DAY_DOCUMENT";
export const SATELLITE_QTY_PARK_SOURCE_CLINIC = "CLINIC_DIRECT";

export function normalizeExternalSku(sku: string): string {
  return sku.trim();
}

export function buildQtyParkLineKey(parts: {
  sourceKind: string;
  sourceReference: string;
  lineIndex: number;
  purpose: string;
  externalSku: string;
}): string {
  const sku = normalizeExternalSku(parts.externalSku);
  return `${parts.sourceKind}:${parts.sourceReference}:${parts.lineIndex}:${parts.purpose}:${sku}`;
}

@Injectable()
export class SatelliteSkuMappingService {
  private readonly logger = new Logger(SatelliteSkuMappingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounting: AccountingService,
    private readonly inventory: InventoryService,
    private readonly posting: PostingAccountResolver,
    private readonly notifications: NotificationService,
  ) {}

  async findProductForExternalSku(
    tx: Prisma.TransactionClient,
    organizationId: string,
    externalSku: string,
  ): Promise<{ id: string; isService: boolean } | null> {
    const token = normalizeExternalSku(externalSku);
    if (!token) return null;
    const direct = await tx.product.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        sku: { equals: token, mode: "insensitive" },
      },
      select: { id: true, isService: true },
    });
    if (direct) return direct;
    const alias = await tx.satelliteProductSkuAlias.findFirst({
      where: {
        organizationId,
        externalSku: { equals: token, mode: "insensitive" },
      },
      select: { product: { select: { id: true, isService: true, deletedAt: true } } },
    });
    if (!alias?.product || alias.product.deletedAt) return null;
    return { id: alias.product.id, isService: alias.product.isService };
  }

  async parkUnknownQtyLine(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      externalSku: string;
      qty: number;
      warehouseCode?: string;
      debitAccountCode: string;
      purpose: string;
      sourceKind: string;
      sourceReference: string;
      lineKey: string;
      businessDate?: string;
      hotelDayDocumentId?: string;
      correlationId?: string;
    },
  ): Promise<{ created: boolean }> {
    const externalSku = normalizeExternalSku(params.externalSku);
    if (!externalSku || params.qty === 0) return { created: false };
    try {
      await tx.satelliteQtyLinePark.create({
        data: {
          organizationId: params.organizationId,
          status: SatelliteQtyLineParkStatus.PENDING,
          externalSku,
          qty: new Prisma.Decimal(params.qty),
          warehouseCode: params.warehouseCode?.trim() || null,
          debitAccountCode: params.debitAccountCode,
          purpose: params.purpose,
          sourceKind: params.sourceKind,
          sourceReference: params.sourceReference,
          lineKey: params.lineKey,
          businessDate: params.businessDate ?? null,
          hotelDayDocumentId: params.hotelDayDocumentId ?? null,
          correlationId: params.correlationId ?? null,
        },
      });
      return { created: true };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return { created: false };
      }
      throw err;
    }
  }

  async notifyPendingSkuParks(organizationId: string, opts: { externalSku: string; count: number }) {
    if (opts.count <= 0) return;
    try {
      await this.notifications.notifyFinanceUsers(organizationId, {
        title: "Satellite SKU needs mapping",
        message: `${opts.count} quantity line(s) use code «${opts.externalSku}» — map it to a Finance product.`,
        severity: NotificationSeverity.WARNING,
        link: "/inventory/satellite-sku-mapping",
      });
    } catch (err) {
      this.logger.warn(
        `SKU park notify failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async listPendingParks(organizationId: string) {
    const rows = await this.prisma.satelliteQtyLinePark.findMany({
      where: { organizationId, status: SatelliteQtyLineParkStatus.PENDING },
      orderBy: [{ createdAt: "desc" }],
      take: 500,
    });
    return rows.map((row) => ({
      id: row.id,
      externalSku: row.externalSku,
      qty: Number(row.qty),
      warehouseCode: row.warehouseCode,
      debitAccountCode: row.debitAccountCode,
      purpose: row.purpose,
      sourceKind: row.sourceKind,
      sourceReference: row.sourceReference,
      businessDate: row.businessDate,
      createdAt: row.createdAt,
    }));
  }

  async mapExternalSkuToProduct(
    organizationId: string,
    externalSku: string,
    productId: string,
  ): Promise<{ aliasId: string; reposted: number }> {
    const token = normalizeExternalSku(externalSku);
    if (!token) throw new BadRequestException("externalSku is required");
    const product = await this.prisma.product.findFirst({
      where: { id: productId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!product) throw new BadRequestException("Product not found");

    const alias = await this.prisma.satelliteProductSkuAlias.upsert({
      where: {
        organizationId_externalSku: { organizationId, externalSku: token },
      },
      create: {
        organizationId,
        externalSku: token,
        productId,
        source: "MANUAL",
      },
      update: { productId },
    });

    const reposted = await this.repostPendingParksForSku(organizationId, token);
    return { aliasId: alias.id, reposted };
  }

  async repostPendingParksForSku(organizationId: string, externalSku: string): Promise<number> {
    const token = normalizeExternalSku(externalSku);
    const pending = await this.prisma.satelliteQtyLinePark.findMany({
      where: {
        organizationId,
        status: SatelliteQtyLineParkStatus.PENDING,
        externalSku: token,
      },
      orderBy: { createdAt: "asc" },
    });
    let reposted = 0;
    for (const row of pending) {
      const ok = await this.repostSinglePark(organizationId, row.id);
      if (ok) reposted += 1;
    }
    return reposted;
  }

  private async repostSinglePark(organizationId: string, parkId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.satelliteQtyLinePark.findFirst({
        where: { id: parkId, organizationId, status: SatelliteQtyLineParkStatus.PENDING },
      });
      if (!row) return false;

      const product = await this.findProductForExternalSku(tx, organizationId, row.externalSku);
      if (!product) return false;

      const reference = `sku-park:${row.id}`;
      const existing = await tx.transaction.findFirst({
        where: { organizationId, reference },
        select: { id: true },
      });
      if (existing) {
        await tx.satelliteQtyLinePark.update({
          where: { id: row.id },
          data: { status: SatelliteQtyLineParkStatus.POSTED, postedAt: new Date() },
        });
        return true;
      }

      if (row.sourceKind === SATELLITE_QTY_PARK_SOURCE_CLINIC) {
        await this.repostClinicPark(tx, organizationId, row, product.id, reference);
      } else {
        await this.repostHotelPark(tx, organizationId, row, product, reference);
      }

      await tx.satelliteQtyLinePark.update({
        where: { id: row.id },
        data: { status: SatelliteQtyLineParkStatus.POSTED, postedAt: new Date() },
      });
      return true;
    });
  }

  private async repostClinicPark(
    tx: Prisma.TransactionClient,
    organizationId: string,
    row: {
      id: string;
      qty: Prisma.Decimal;
      warehouseCode: string | null;
    },
    productId: string,
    reference: string,
  ) {
    const qty = Number(row.qty);
    if (!(qty > 0)) return;
    const warehouseId = await this.resolveWarehouseId(tx, organizationId, row.warehouseCode);
    if (!warehouseId) throw new BadRequestException("Warehouse missing for parked clinic line");
    const warehouse = await tx.warehouse.findFirst({
      where: { id: warehouseId, organizationId },
      select: { inventoryAccountCode: true },
    });
    const inventoryAccountCode = warehouse?.inventoryAccountCode?.trim();
    if (!inventoryAccountCode) {
      throw new BadRequestException("Warehouse inventory account missing");
    }
    await this.inventory.adjustStockInTransaction(tx, organizationId, {
      warehouseId,
      productId,
      quantity: qty,
      type: "OUT",
      inventoryAccountCode: inventoryAccountCode as "201" | "204",
      forceAllowNegative: true,
    });
    const processed = await tx.satelliteEventProcessed.findFirst({
      where: { organizationId, correlationId: reference },
    });
    if (!processed) {
      await tx.satelliteEventProcessed.create({
        data: {
          organizationId,
          correlationId: reference,
          eventType: "SATELLITE_SKU_PARK_REPOST",
          resultJson: { parkId: row.id, productId },
        },
      });
    }
  }

  private async repostHotelPark(
    tx: Prisma.TransactionClient,
    organizationId: string,
    row: {
      id: string;
      externalSku: string;
      qty: Prisma.Decimal;
      warehouseCode: string | null;
      debitAccountCode: string;
      businessDate: string | null;
      purpose: string;
    },
    product: { id: string; isService: boolean },
    reference: string,
  ) {
    const businessDate = row.businessDate ?? bakuDateKey();
    const qty = Number(row.qty);
    if (qty === 0) return;

    const lines: PostTransactionLine[] = [];
    const moves = await this.applyHotelQtyExplosion(tx, organizationId, {
      businessDate,
      externalSku: row.externalSku,
      qty,
      warehouseCode: row.warehouseCode ?? undefined,
      debitAccount: row.debitAccountCode,
      product,
      lines,
    });
    if (moves === 0 && lines.length === 0) return;

    const debit = lines.reduce((sum, line) => sum + Number(line.debit), 0);
    const credit = lines.reduce((sum, line) => sum + Number(line.credit), 0);
    if (lines.length > 0 && Math.abs(debit - credit) > 0.01) {
      throw new Error("Parked qty repost journal is not balanced");
    }

    if (lines.length > 0) {
      const book = await tx.accountingBook.findFirst({
        where: { organizationId, isDefaultOps: true, status: "ACTIVE" },
        select: { id: true },
      });
      await this.accounting.postJournalInTransaction(tx, {
        organizationId,
        date: new Date(`${businessDate}T12:00:00.000Z`),
        reference,
        description: `Parked satellite qty ${row.externalSku} (${row.purpose})`,
        ledgerType: LedgerType.NAS,
        accountingBookId: book?.id ?? null,
        lines,
      });
    }
  }

  /** Same stock explosion as the hotel day document, for one qty line after SKU mapping. */
  async applyHotelQtyExplosion(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: {
      businessDate: string;
      externalSku: string;
      qty: number;
      warehouseCode?: string;
      debitAccount: string;
      product: { id: string; isService: boolean };
      lines: PostTransactionLine[];
    },
  ): Promise<number> {
    const line = { sku: input.externalSku, qty: input.qty, warehouseCode: input.warehouseCode };
    const warehouse = await this.resolveQtyWarehouse(tx, organizationId, line.warehouseCode);
    if (!warehouse) throw new Error("Hotel warehouse is required to write off parked qty");

    const inventoryAccount =
      warehouse.inventoryAccountCode?.trim() ||
      (await this.satelliteGlAccount(organizationId, "SATELLITE_GL_INVENTORY", "INVENTORY_GOODS", tx));

    const recipe = input.product.isService
      ? null
      : await tx.productRecipe.findFirst({
          where: { organizationId, finishedProductId: input.product.id, deletedAt: null },
          include: {
            lines: {
              where: { deletedAt: null },
              include: { component: { select: { id: true, isService: true } } },
            },
          },
        });

    const planned: Array<{
      productId: string;
      signed: Prisma.Decimal;
      sku: string;
      warehouseId: string;
      inventoryAccount: string;
      debitAccount: string;
    }> = [];

    if (recipe) {
      for (const componentLine of recipe.lines) {
        if (componentLine.component.isService) continue;
        const perUnit =
          Number(componentLine.quantityPerUnit) * (1 + Number(componentLine.wasteFactor));
        const componentQty = line.qty * perUnit;
        if (Math.abs(componentQty) < 0.0000001) continue;
        planned.push({
          productId: componentLine.component.id,
          signed: new Prisma.Decimal(componentQty),
          sku: line.sku,
          warehouseId: warehouse.id,
          inventoryAccount,
          debitAccount: input.debitAccount,
        });
      }
    } else if (!input.product.isService) {
      planned.push({
        productId: input.product.id,
        signed: new Prisma.Decimal(line.qty),
        sku: line.sku,
        warehouseId: warehouse.id,
        inventoryAccount,
        debitAccount: input.debitAccount,
      });
    }

    const notePrefix = `sku-park:${input.businessDate}`;
    let moves = 0;
    for (const move of planned) {
      await this.recordStockMove(tx, organizationId, {
        businessDate: input.businessDate,
        notePrefix,
        move,
        lines: input.lines,
      });
      moves += 1;
    }
    return moves;
  }

  private async recordStockMove(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: {
      businessDate: string;
      notePrefix: string;
      move: {
        productId: string;
        signed: Prisma.Decimal;
        sku: string;
        warehouseId: string;
        inventoryAccount: string;
        debitAccount: string;
      };
      lines: PostTransactionLine[];
    },
  ) {
    const { move } = input;
    const existing = await tx.stockItem.findUnique({
      where: {
        organizationId_warehouseId_productId: {
          organizationId,
          warehouseId: move.warehouseId,
          productId: move.productId,
        },
      },
    });
    const onHand = existing?.quantity ?? new Prisma.Decimal(0);
    const averageCost = existing?.averageCost ?? new Prisma.Decimal(0);
    const nextQty = onHand.minus(move.signed);
    await tx.stockItem.upsert({
      where: {
        organizationId_warehouseId_productId: {
          organizationId,
          warehouseId: move.warehouseId,
          productId: move.productId,
        },
      },
      create: {
        organizationId,
        warehouseId: move.warehouseId,
        productId: move.productId,
        quantity: nextQty,
        averageCost,
      },
      update: { quantity: nextQty },
    });
    await tx.stockMovement.create({
      data: {
        organizationId,
        warehouseId: move.warehouseId,
        productId: move.productId,
        type: move.signed.gt(0) ? StockMovementType.OUT : StockMovementType.IN,
        reason: StockMovementReason.SALE,
        quantity: move.signed.abs(),
        price: averageCost,
        note: `${input.notePrefix}:${move.sku}`,
        documentDate: new Date(`${input.businessDate}T12:00:00.000Z`),
      },
    });
    const uncosted = averageCost.lte(0) || nextQty.lt(0);
    const cost = move.signed.abs().mul(averageCost);
    if (uncosted) {
      await tx.uncostedStockLine.create({
        data: {
          organizationId,
          businessDate: new Date(`${input.businessDate}T00:00:00.000Z`),
          warehouseId: move.warehouseId,
          productId: move.productId,
          sku: move.sku,
          quantity: move.signed,
          debitAccountCode: move.debitAccount,
          inventoryAccountCode: move.inventoryAccount,
          reason: averageCost.lte(0) ? "NO_AVERAGE_COST" : "NEGATIVE_STOCK",
          note: "cost not determined",
        },
      });
    } else if (cost.gt(0)) {
      const amount = cost.toNumber();
      if (move.signed.gt(0)) {
        input.lines.push({ accountCode: move.debitAccount, debit: amount, credit: 0 });
        input.lines.push({ accountCode: move.inventoryAccount, debit: 0, credit: amount });
      } else {
        input.lines.push({ accountCode: move.inventoryAccount, debit: amount, credit: 0 });
        input.lines.push({ accountCode: move.debitAccount, debit: 0, credit: amount });
      }
    }
  }

  private async resolveQtyWarehouse(
    tx: Prisma.TransactionClient,
    organizationId: string,
    code: string | undefined,
  ): Promise<{ id: string; inventoryAccountCode: string | null } | null> {
    const token = code?.trim();
    if (token) {
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token);
      const found = await tx.warehouse.findFirst({
        where: uuid
          ? { organizationId, deletedAt: null, id: token }
          : { organizationId, deletedAt: null, name: { equals: token, mode: "insensitive" } },
        select: { id: true, inventoryAccountCode: true },
      });
      if (found) return found;
    }
    const fallback = await this.inventory.resolveDefaultWarehouseId(organizationId);
    if (!fallback) return null;
    return tx.warehouse.findFirst({
      where: { id: fallback, organizationId },
      select: { id: true, inventoryAccountCode: true },
    });
  }

  private async resolveWarehouseId(
    tx: Prisma.TransactionClient,
    organizationId: string,
    code: string | null,
  ): Promise<string | null> {
    const resolved = await this.resolveQtyWarehouse(tx, organizationId, code ?? undefined);
    return resolved?.id ?? null;
  }

  private async satelliteGlAccount(
    organizationId: string,
    envVar: string,
    role: PostingRole,
    tx?: Prisma.TransactionClient,
  ): Promise<string> {
    const override = process.env[envVar]?.trim();
    if (override) return override;
    return this.posting.resolveAccountCode(organizationId, role, tx);
  }
}