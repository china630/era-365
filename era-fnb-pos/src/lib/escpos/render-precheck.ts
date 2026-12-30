import { escposCols, finalizeEscPos, padLine } from "@/lib/escpos/render-document";

export function renderPrecheckEscpos(input: {
  tableCode: string | null;
  waiter: string | null;
  guests: number;
  lines: Array<{ qty: number; name: string; amountAzn: number }>;
  totalAzn: number;
  reprint: boolean;
  copy: boolean;
  widthMm: number;
  codePage: string;
}): Buffer {
  const width = escposCols(input.widthMm);
  const parts: string[] = [];
  if (input.copy) parts.push("KOPYA\n");
  if (input.reprint) parts.push("TƏKRAR\n");
  let title = "ÖN ÇEK";
  if (input.tableCode) title += ` ${input.tableCode}`;
  else title += " SÜRƏTLİ";
  parts.push(`${title}\n`);
  parts.push(`Qonaq: ${input.guests}  ${input.waiter ?? ""}\n`);
  parts.push(`${"-".repeat(width)}\n`);
  for (const line of input.lines) {
    parts.push(
      padLine(
        width,
        `${line.qty} ${line.name}`,
        line.amountAzn.toFixed(2),
      ) + "\n",
    );
  }
  parts.push(`${"-".repeat(width)}\n`);
  parts.push(padLine(width, "CƏM", input.totalAzn.toFixed(2)) + "\n");
  parts.push("əğıöüşç\n");
  return finalizeEscPos(parts.join(""), input.codePage);
}