import { prisma } from "@/lib/prisma";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import type { LisResultSetRequest, LisResultSetResponse } from "@era/contracts/clinic/lis-connector";
import { normalizeBarcodeCandidate } from "@/domain/lis/luhn";
import { labAwaitingPaymentDenied } from "@/domain/lab/lab-order-pay-gate";
import { labResultsDenied } from "@/lib/lab-order-status-gates";
import {
  writeLabResultsForOrder,
  type ResultLineInput,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

function mapLines(input: LisResultSetRequest): ResultLineInput[] {
  return input.lines.map((line) => ({
    code: line.analyteCode || line.deviceCode,
    value: line.value,
    unit: line.unit,
    refMin: line.refMin,
    refMax: line.refMax,
    flag:
      line.flag === "HIGH" || line.flag === "LOW" || line.flag === "CRITICAL" || line.flag === "NORMAL"
        ? line.flag
        : undefined,
  }));
}

export async function ingestLisResultSet(
  organizationId: string,
  connectorId: string,
  body: LisResultSetRequest,
): Promise<LisResultSetResponse> {
  const existing = await prisma.lisInboundResultSet.findUnique({
    where: { idempotencyKey: body.idempotencyKey },
  });
  if (existing) {
    return {
      state: existing.state,
      specimenId: existing.specimenId,
      labOrderId: existing.labOrderId,
      orderStatus: null,
      hasCritical: false,
      duplicate: true,
      heldReason: existing.heldReason,
    };
  }
  const barcode = normalizeBarcodeCandidate(body.barcode, body.deviceSampleId);
  const baseRow = {
    organizationId,
    connectorId,
    deviceId: body.deviceId,
    idempotencyKey: body.idempotencyKey,
    kind: body.kind,
    barcode: barcode ?? body.barcode ?? null,
    deviceSampleId: body.deviceSampleId ?? null,
    payloadJson: JSON.stringify(body),
  };

  if (body.kind !== "patient") {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "REJECTED", heldReason: "NON_PATIENT" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (!barcode) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "INVALID_BARCODE" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const specimen = await prisma.labSpecimen.findFirst({
    where: { organizationId, barcode },
    include: { labOrder: true },
  });

  if (!specimen) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "NO_SPECIMEN" },
    });
    return {
      state: row.state,
      specimenId: null,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (
    body.match?.specimenId &&
    body.match.specimenId !== specimen.id &&
    body.match.method === "BARCODE"
  ) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "MATCH_MISMATCH",
        specimenId: specimen.id,
        labOrderId: specimen.labOrderId,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: specimen.labOrderId,
      orderStatus: specimen.labOrder.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (specimen.status === "REJECTED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "SPECIMEN_REJECTED",
        specimenId: specimen.id,
        labOrderId: specimen.labOrderId,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: specimen.labOrderId,
      orderStatus: specimen.labOrder.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const order = await prisma.labOrder.findFirst({
    where: { id: specimen.labOrderId, organizationId },
    include: { items: true },
  });
  if (!order) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "UNMATCHED", heldReason: "NO_ORDER" },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: null,
      orderStatus: null,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (order.status === "CANCELLED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "CANCELLED",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const unpaid = labAwaitingPaymentDenied(order);
  if (unpaid) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "UNPAID",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const statusDenied = labResultsDenied(order.status);
  if (statusDenied && order.status === "ORDERED") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "NOT_COLLECTED",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }
  if (statusDenied) {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "STATUS",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const device = await prisma.lisDevice.findFirst({
    where: { id: body.deviceId, organizationId, connectorId, active: true },
  });
  if (!device) {
    const row = await prisma.lisInboundResultSet.create({
      data: { ...baseRow, state: "REJECTED", heldReason: "UNKNOWN_DEVICE" },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const { effectiveSendMode } = await import("@/domain/lis/lis-profile-merge");
  const sendMode = effectiveSendMode({
    sendMode: device.sendMode,
    profileStatus: device.profileStatus ?? "UNVERIFIED",
  });

  if (sendMode === "CAPTURE_ONLY") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "CAPTURE_ONLY",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  if (sendMode === "TECH_REVIEW" && body.sendMode === "AUTO_SEND") {
    const row = await prisma.lisInboundResultSet.create({
      data: {
        ...baseRow,
        state: "HELD",
        heldReason: "UNVERIFIED_PROFILE",
        specimenId: specimen.id,
        labOrderId: order.id,
      },
    });
    return {
      state: row.state,
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: row.heldReason,
    };
  }

  const inbound = await prisma.lisInboundResultSet.create({
    data: {
      ...baseRow,
      state: "APPLIED",
      specimenId: specimen.id,
      labOrderId: order.id,
    },
  });

  const result = await runWithSatelliteTenant({ organizationId }, async () => {
    return writeLabResultsForOrder(order.id, mapLines(body), {
      entrySource: "LIS",
      lisDeviceId: body.deviceId,
      lisResultSetId: inbound.id,
      filterItemIds: order.items.filter((i) => !i.specimenId || i.specimenId === specimen.id).map((i) => i.id),
    });
  });

  if (!result) {
    await prisma.lisInboundResultSet.update({
      where: { id: inbound.id },
      data: { state: "HELD", heldReason: "WRITE_FAILED" },
    });
    return {
      state: "HELD",
      specimenId: specimen.id,
      labOrderId: order.id,
      orderStatus: order.status,
      hasCritical: false,
      duplicate: false,
      heldReason: "WRITE_FAILED",
    };
  }

  await prisma.labSpecimen.update({
    where: { id: specimen.id },
    data: { status: "RECEIVED" },
  });

  await recordClinicAudit(
    { userId: null },
    "LisInboundResultSet",
    inbound.id,
    "applied",
    { labOrderId: order.id, barcode },
  );

  return {
    state: "APPLIED",
    specimenId: specimen.id,
    labOrderId: order.id,
    orderStatus: result.order.status,
    hasCritical: result.hasCritical,
    duplicate: false,
    heldReason: null,
  };
}