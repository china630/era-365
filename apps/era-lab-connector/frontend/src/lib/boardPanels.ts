/** Patient board panel send helpers (v0.4.6). */

export type PanelItemStatus = 'WAITING' | 'PARTIAL' | 'READY' | 'SENT' | 'SENT_PARTIAL';

export type BoardAnalyteRow = {
  code?: string;
  labelAz?: string;
  labelRu?: string;
  labelEn?: string;
  value?: string | null;
  valueRaw?: string | null;
  unitDisplay?: string | null;
  distState?: string | null;
  rawResultId?: string | null;
  labResultId?: string | null;
  ambiguous?: boolean;
  conflict?: false | { incoming?: { rawResultId?: string } };
};

export type BoardPanel = {
  key?: string;
  serviceCode?: string;
  titleAz?: string;
  titleRu?: string;
  titleEn?: string;
  orderId?: string | null;
  orderStatus?: string | null;
  orderItemId?: string | null;
  orderCreatedAt?: string | null;
  instanceNo?: number;
  isRepeat?: boolean;
  itemStatus?: PanelItemStatus | string;
  sendable?: boolean;
  missingCodes?: string[];
  ambiguous?: boolean;
  analytes?: BoardAnalyteRow[];
};

export function panelTitle(panel: BoardPanel, lang: 'az' | 'ru' | 'en'): string {
  if (lang === 'az' && panel.titleAz) return panel.titleAz;
  if (lang === 'ru' && panel.titleRu) return panel.titleRu;
  return panel.titleEn || panel.serviceCode || panel.key || '—';
}

export function panelSortRank(status: string | undefined): number {
  switch (status) {
    case 'READY':
      return 0;
    case 'PARTIAL':
    case 'SENT_PARTIAL':
      return 1;
    case 'WAITING':
      return 2;
    case 'SENT':
      return 3;
    default:
      return 4;
  }
}

export function sortPanels(panels: BoardPanel[]): BoardPanel[] {
  return [...panels].sort((a, b) => {
    const ra = panelSortRank(String(a.itemStatus || ''));
    const rb = panelSortRank(String(b.itemStatus || ''));
    if (ra !== rb) return ra - rb;
    const ta = a.orderCreatedAt ? Date.parse(a.orderCreatedAt) : 0;
    const tb = b.orderCreatedAt ? Date.parse(b.orderCreatedAt) : 0;
    return ta - tb;
  });
}

export function analyteCountFilled(panel: BoardPanel): { filled: number; total: number } {
  const analytes = panel.analytes || [];
  const total = analytes.length;
  const filled = analytes.filter((a) => a.labResultId || a.rawResultId || a.value).length;
  return { filled, total };
}

export function collectSendableRawIds(panel: BoardPanel): string[] {
  const out: string[] = [];
  for (const a of panel.analytes || []) {
    if (a.labResultId) continue;
    if (a.rawResultId) out.push(a.rawResultId);
  }
  return out;
}

export function panelsReadyToSend(panels: BoardPanel[]): BoardPanel[] {
  return panels.filter((p) => p.itemStatus === 'READY' && (p.sendable || collectSendableRawIds(p).length > 0));
}

export function panelsPartial(panels: BoardPanel[]): BoardPanel[] {
  return panels.filter((p) => p.itemStatus === 'PARTIAL' || p.itemStatus === 'SENT_PARTIAL');
}

export function canSendPanel(panel: BoardPanel): boolean {
  const st = panel.itemStatus;
  if (st === 'WAITING' || st === 'SENT') return false;
  return Boolean(panel.sendable || st === 'READY' || st === 'PARTIAL' || st === 'SENT_PARTIAL');
}