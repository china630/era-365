import { bakuDateKey, bakuHourMinute } from "@era/satellite-kit/time";

/**
 * Infotour variants follow HotelSellablePackage rows (same idea as medical SKUs).
 * Behaviour comes from the row: charge mode, included procedures, extras payer.
 * No property name is hard-coded.
 */

export type InfotourChargeRole =
  | "ROOM"
  | "MEAL"
  | "PROCEDURE"
  | "PACKAGE"
  | "BAR"
  | "MINIBAR"
  | "FNB"
  | "EXTRA";

const PACKAGE_ROLES = new Set<InfotourChargeRole>(["ROOM", "MEAL", "PROCEDURE", "PACKAGE"]);

const MEAL_SYSTEM_ROLES = new Set(["BOARD", "MEAL"]);
const PROCEDURE_SYSTEM_ROLES = new Set([
  "PROCEDURE",
  "TREATMENT",
  "MEDICAL",
  "DOCTOR",
  "DIAGNOSTIC",
]);
const ROOM_SYSTEM_ROLES = new Set(["ROOM", "RATE_ADJ"]);
const FNB_SYSTEM_ROLES = new Set(["FOOD", "BEVERAGE", "ALCOHOL", "TOBACCO", "FNB"]);

/** Map a hotel revenue system role onto the infotour charge split. */
export function chargeRoleFromSystemRole(
  systemRole: string | null,
  code = "",
  description = "",
): InfotourChargeRole {
  const role = (systemRole ?? "").toUpperCase();
  const blob = `${role} ${code} ${description}`.toUpperCase();
  if (role === "MINIBAR" || blob.includes("MINIBAR")) return "MINIBAR";
  if (FNB_SYSTEM_ROLES.has(role)) return "FNB";
  if (MEAL_SYSTEM_ROLES.has(role)) return "MEAL";
  if (PROCEDURE_SYSTEM_ROLES.has(role)) return "PROCEDURE";
  if (ROOM_SYSTEM_ROLES.has(role)) return "ROOM";
  if (role === "PKG") return "PACKAGE";
  if (blob.includes("FNB") || blob.includes("BEVERAGE")) return "FNB";
  if (blob.includes("BOARD") || blob.includes("MEAL")) return "MEAL";
  if (blob.includes("PROC") || blob.includes("PKG") || blob.includes("MEDICAL")) return "PROCEDURE";
  if (blob.includes("ROOM")) return "ROOM";
  if (blob.includes("BAR") && !blob.includes("BOARD")) return "BAR";
  return "EXTRA";
}

export type InfotourVariant = {
  code: string;
  name: string;
  family: "INFOTUR" | "MEDICAL";
  maxNights: number | null;
  includedProcedureCount: number | null;
  chargeMode: "TARIFF" | "COMPLIMENTARY";
  compReason: string | null;
  extrasPayer: "STAY" | "GUEST";
  autoReleaseHours: number | null;
  contentSourceCode: string | null;
};

export type RoutedCharge = {
  folio: "STAY" | "GUEST";
  amount: number;
  listAmount: number;
  billingMode: "NORMAL" | "COMP";
  compReason: string | null;
};

export function isInfotourPromo(variant: Pick<InfotourVariant, "family" | "chargeMode">): boolean {
  return variant.family === "INFOTUR" && variant.chargeMode === "COMPLIMENTARY";
}

export function routeInfotourCharge(
  variant: InfotourVariant,
  role: InfotourChargeRole,
  listAmount: number,
): RoutedCharge {
  const list = Math.max(0, listAmount);
  const packageLine = PACKAGE_ROLES.has(role);
  if (variant.family === "INFOTUR" && variant.chargeMode === "COMPLIMENTARY" && packageLine) {
    return {
      folio: "STAY",
      amount: 0,
      listAmount: list,
      billingMode: "COMP",
      compReason: variant.compReason,
    };
  }
  if (!packageLine && variant.extrasPayer === "GUEST") {
    return {
      folio: "GUEST",
      amount: list,
      listAmount: list,
      billingMode: "NORMAL",
      compReason: null,
    };
  }
  return {
    folio: "STAY",
    amount: list,
    listAmount: list,
    billingMode: "NORMAL",
    compReason: null,
  };
}

export type PostTourLine = {
  role: InfotourChargeRole;
  listAmount: number;
  postedAmount: number;
  folio: "STAY" | "GUEST" | "COMPANY";
};

export function postTourReport(lines: PostTourLine[]): {
  compRoom: number;
  compMeals: number;
  compProcedures: number;
  extrasPaidByGuests: number;
} {
  const sum = (role: InfotourChargeRole) =>
    lines
      .filter((line) => line.role === role && line.postedAmount === 0)
      .reduce((acc, line) => acc + line.listAmount, 0);
  const extras = lines
    .filter((line) => line.folio === "GUEST" && !PACKAGE_ROLES.has(line.role))
    .reduce((acc, line) => acc + line.postedAmount, 0);
  return {
    compRoom: sum("ROOM"),
    compMeals: sum("MEAL"),
    compProcedures: sum("PROCEDURE") + sum("PACKAGE"),
    extrasPaidByGuests: extras,
  };
}

export type RoomingRow = {
  name: string;
  passport: string | null;
  phone: string | null;
  roomType: string;
};

export async function parseRoomingSheet(buffer: Buffer): Promise<RoomingRow[]> {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  // exceljs types its own Buffer; the runtime accepts a Node Buffer.
  await (book.xlsx.load as unknown as (data: Buffer) => Promise<unknown>)(buffer);
  const sheet = book.worksheets[0];
  if (!sheet) return [];
  const lines: string[] = [];
  sheet.eachRow((row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    const cells = values.map((cell) => {
      if (cell == null) return "";
      if (typeof cell === "object" && "text" in (cell as { text?: string })) {
        return String((cell as { text?: string }).text ?? "");
      }
      return String(cell);
    });
    if (cells.some((cell) => cell.trim())) {
      lines.push(cells.map((cell) => cell.replace(/[,;\t\n]/g, " ").trim()).join(","));
    }
  });
  return parseRoomingCsv(lines.join("\n"));
}

export function parseRoomingCsv(text: string): RoomingRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const header = lines[0].split(/[,;\t]/).map((cell) => cell.trim().toLowerCase());
  const idx = (names: string[]) => header.findIndex((cell) => names.includes(cell));
  const nameI = idx(["name", "guest", "fio"]);
  const passportI = idx(["passport", "passportno", "document"]);
  const phoneI = idx(["phone", "tel", "mobile"]);
  const roomI = idx(["roomtype", "room_type", "room type", "type"]);
  const start = nameI >= 0 || roomI >= 0 ? 1 : 0;
  return lines.slice(start).map((line) => {
    const cells = line.split(/[,;\t]/).map((cell) => cell.trim());
    const name = nameI >= 0 ? cells[nameI] ?? "" : cells[0] ?? "";
    const roomType = roomI >= 0 ? cells[roomI] ?? "" : cells[cells.length - 1] ?? "";
    const passport = passportI >= 0 ? cells[passportI] || null : null;
    const phone = phoneI >= 0 ? cells[phoneI] || null : null;
    return { name, passport, phone, roomType };
  }).filter((row) => row.name && row.roomType);
}

/** Asia/Baku bucket so the in-process timer runs once per window. */
export function autoReleaseSlotKey(now: Date, everyMinutes = 5): string {
  const hm = bakuHourMinute(now);
  const step = Math.max(1, everyMinutes);
  const bucket = Math.floor(hm.minute / step) * step;
  return `${bakuDateKey(now)}T${String(hm.hour).padStart(2, "0")}:${String(bucket).padStart(2, "0")}`;
}

export function shouldReleaseUnusedRooms(input: {
  arrivalAt: Date;
  now: Date;
  autoReleaseHours: number | null;
  held: number;
  picked: number;
}): { release: boolean; nextHeld: number } {
  if (input.autoReleaseHours == null) return { release: false, nextHeld: input.held };
  const due = input.now.getTime() >= input.arrivalAt.getTime() - input.autoReleaseHours * 3_600_000;
  if (!due) return { release: false, nextHeld: input.held };
  const nextHeld = Math.max(0, Math.min(input.held, input.picked));
  return { release: nextHeld !== input.held, nextHeld };
}

export type AllotmentDraft = {
  groupCode: string;
  name: string;
  validFrom: string;
  validTo: string;
  lines: Array<{ roomTypeCode: string; quantity: number; ratePlanCode: string }>;
};

export function buildPromoGroupEnvelope(input: {
  groupCode: string;
  name: string;
  validFrom: string;
  validTo: string;
  lines: Array<{ roomTypeCode: string; quantity: number }>;
  ratePlanCode: string;
}): AllotmentDraft {
  return {
    groupCode: input.groupCode.trim(),
    name: input.name.trim(),
    validFrom: input.validFrom,
    validTo: input.validTo,
    lines: input.lines.map((line) => ({
      roomTypeCode: line.roomTypeCode,
      quantity: line.quantity,
      ratePlanCode: input.ratePlanCode,
    })),
  };
}
