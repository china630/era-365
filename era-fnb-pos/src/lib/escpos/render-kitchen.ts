import type { TicketLine, TicketLineModifier } from "@prisma/client";
import { escposCols, finalizeEscPos, padLine } from "@/lib/escpos/render-document";

type KitchenLine = TicketLine & {
  modifiers: TicketLineModifier[];
  menuItem: { station: string } | null;
};

export function renderKitchenEscpos(input: {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  station: string;
  course: number;
  void: boolean;
  reprint: boolean;
  copy: boolean;
  lines: KitchenLine[];
  widthMm: number;
  codePage: string;
}): Buffer {
  const width = escposCols(input.widthMm);
  const parts: string[] = [];
  if (input.copy) parts.push("KOPYA\n");
  if (input.reprint) parts.push("TƏKRAR\n");
  if (input.void) parts.push("LƏĞV\n");
  let title = "MƏTBƏX";
  const station = (input.station || "MAIN").toUpperCase();
  if (station === "BAR" || station.startsWith("BAR")) title = "BAR";
  if (input.station) title += ` ${input.station}`;
  parts.push(`${title}\n`);
  if (input.tableCode) parts.push(`Masa ${input.tableCode}\n`);
  else parts.push("SÜRƏTLİ\n");
  parts.push(`Qonaq: ${input.guests}  ${input.waiter ?? ""}\n`);
  if (input.course > 0) parts.push(`Kurs ${input.course}\n`);
  parts.push(`${"-".repeat(width)}\n`);
  for (const line of input.lines) {
    parts.push(`${line.qty} ${line.description}\n`);
    for (const mod of line.modifiers) {
      parts.push(`  + ${mod.name}\n`);
    }
    if (line.notes) parts.push(`  ${line.notes}\n`);
    if (line.seatNo && line.seatNo > 0) parts.push(`  Qonaq ${line.seatNo}\n`);
  }
  parts.push(`${"-".repeat(width)}\n`);
  parts.push("əğıöüşç\n");
  return finalizeEscPos(parts.join(""), input.codePage);
}