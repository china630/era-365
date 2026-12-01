import { prisma } from "@/lib/prisma";

export const DEFAULT_TSPL_LABEL_BODY = `SIZE 50 mm,25 mm
GAP 2 mm,0
DIRECTION 1
CLS
BARCODE 20,50,"128",60,1,0,2,2,"{{barcode}}"
TEXT 20,20,"0",0,1,1,"{{containerLabel}}"
TEXT 20,130,"0",0,1,1,"{{patientShort}} {{birthYear}}"
TEXT 20,160,"0",0,1,1,"{{collectedAt}}"
PRINT {{copies}}
`;

export type LabelRenderContext = {
  barcode: string;
  patientShort: string;
  birthYear: string;
  containerLabel: string;
  collectedAt: string;
  copies: number;
};

export function renderLabelTemplate(body: string, ctx: LabelRenderContext): string {
  return body
    .replace(/\{\{barcode\}\}/g, ctx.barcode)
    .replace(/\{\{patientShort\}\}/g, ctx.patientShort)
    .replace(/\{\{birthYear\}\}/g, ctx.birthYear)
    .replace(/\{\{containerLabel\}\}/g, ctx.containerLabel)
    .replace(/\{\{collectedAt\}\}/g, ctx.collectedAt)
    .replace(/\{\{copies\}\}/g, String(ctx.copies));
}

export async function ensureDefaultLabelTemplate(organizationId: string): Promise<string> {
  const existing = await prisma.lisLabelTemplate.findFirst({
    where: { organizationId, isDefault: true },
  });
  if (existing) return existing.id;
  const row = await prisma.lisLabelTemplate.create({
    data: {
      organizationId,
      name: "default-50x25-tspl",
      language: "TSPL",
      widthMm: 50,
      heightMm: 25,
      gapMm: 2,
      body: DEFAULT_TSPL_LABEL_BODY,
      isDefault: true,
    },
  });
  return row.id;
}

export function buildPdfLabelSvg(ctx: LabelRenderContext, widthMm: number, heightMm: number): string {
  const w = widthMm * 3.78;
  const h = heightMm * 3.78;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="white"/>
  <text x="8" y="18" font-family="monospace" font-size="12">${ctx.containerLabel}</text>
  <text x="8" y="36" font-family="monospace" font-size="14">${ctx.barcode}</text>
  <text x="8" y="54" font-family="sans-serif" font-size="10">${ctx.patientShort} ${ctx.birthYear}</text>
  <text x="8" y="68" font-family="sans-serif" font-size="9">${ctx.collectedAt}</text>
</svg>`;
}