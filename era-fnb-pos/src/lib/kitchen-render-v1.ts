/** Structured kitchen / precheck documents for desktop ≥0.2 relay rendering. */

export type KitchenRenderLineV1 = {
  qty: number;
  description: string;
  notes: string | null;
  seatNo: number | null;
  modifiers: Array<{ name: string }>;
};

export type KitchenRenderV1 = {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  station: string;
  course: number;
  void: boolean;
  reprint: boolean;
  copy: boolean;
  copies: number;
  widthMm: number;
  codePage: string;
  locale: string;
  lines: KitchenRenderLineV1[];
};

export type PrecheckRenderLineV1 = {
  qty: number;
  name: string;
  amountAzn: number;
  notes?: string | null;
  modifiers?: Array<{ name: string }>;
};

export type PrecheckRenderV1 = {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  reprint: boolean;
  copy: boolean;
  copies: number;
  widthMm: number;
  codePage: string;
  locale: string;
  totalAzn: number;
  lines: PrecheckRenderLineV1[];
};

type KitchenLineInput = {
  qty: number;
  description: string;
  notes: string | null;
  seatNo: number | null;
  modifiers: Array<{ name: string }>;
};

export function buildKitchenRenderV1(input: {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  station: string;
  course: number;
  void: boolean;
  reprint: boolean;
  copy: boolean;
  copies?: number;
  widthMm: number;
  codePage: string;
  locale: string;
  lines: KitchenLineInput[];
}): KitchenRenderV1 {
  return {
    tableCode: input.tableCode,
    waiter: input.waiter,
    guests: input.guests,
    station: input.station,
    course: input.course,
    void: input.void,
    reprint: input.reprint,
    copy: input.copy,
    copies: Math.max(1, input.copies ?? 1),
    widthMm: input.widthMm,
    codePage: input.codePage,
    locale: input.locale || "az",
    lines: input.lines.map((line) => ({
      qty: line.qty,
      description: line.description,
      notes: line.notes,
      seatNo: line.seatNo,
      modifiers: line.modifiers.map((m) => ({ name: m.name })),
    })),
  };
}

export function buildPrecheckRenderV1(input: {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  reprint: boolean;
  copy: boolean;
  copies?: number;
  widthMm: number;
  codePage: string;
  locale: string;
  totalAzn: number;
  lines: PrecheckRenderLineV1[];
}): PrecheckRenderV1 {
  return {
    tableCode: input.tableCode,
    waiter: input.waiter,
    guests: input.guests,
    reprint: input.reprint,
    copy: input.copy,
    copies: Math.max(1, input.copies ?? 1),
    widthMm: input.widthMm,
    codePage: input.codePage,
    locale: input.locale || "az",
    totalAzn: input.totalAzn,
    lines: input.lines,
  };
}

export function payloadHasStructuredRender(payload: Record<string, unknown> | null | undefined): boolean {
  if (!payload) return false;
  return Boolean(payload.kitchenRenderV1 || payload.precheckRenderV1);
}

export function payloadHasLegacyBytes(payload: Record<string, unknown> | null | undefined): boolean {
  return Boolean(
    payload &&
      typeof payload.payloadB64 === "string" &&
      payload.payloadB64.length > 0 &&
      typeof payload.printerId === "string" &&
      payload.printerId.length > 0,
  );
}

export function payloadIsRelayPrintable(payload: Record<string, unknown> | null | undefined): boolean {
  if (!payload) return false;
  const printerId = payload.printerId;
  if (typeof printerId !== "string" || printerId.length === 0) return false;
  return payloadHasStructuredRender(payload) || payloadHasLegacyBytes(payload);
}
