import { describe, expect, it } from 'vitest';
import {
  canSendPanel,
  hasSendablePanels,
  panelRowAwaitingResult,
  panelsPartial,
  panelsReadyToSend,
  sendAllPlan,
  sortPanels,
  unorderedDisplayRows,
  type BoardPanel,
} from './boardPanels';

function panel(partial: Partial<BoardPanel>): BoardPanel {
  return {
    key: 'p',
    serviceCode: 'CBC',
    titleEn: 'CBC',
    titleRu: 'CBC',
    titleAz: 'CBC',
    analytes: [],
    ...partial,
  };
}

describe('boardPanels', () => {
  const panels: BoardPanel[] = [
    { key: 'a', itemStatus: 'PARTIAL', orderCreatedAt: '2026-01-02T00:00:00Z' },
    { key: 'b', itemStatus: 'READY', orderCreatedAt: '2026-01-01T00:00:00Z', sendable: true, analytes: [{ rawResultId: 'r1' }] },
  ];

  it('sorts ready before partial', () => {
    const sorted = sortPanels(panels);
    expect(sorted[0]?.key).toBe('b');
  });

  it('bulk ready excludes partial unless opted in', () => {
    expect(panelsReadyToSend(panels)).toHaveLength(1);
    expect(panelsPartial(panels)).toHaveLength(1);
    const ready: BoardPanel = {
      key: 'b',
      itemStatus: 'READY',
      orderItemId: 'item-b',
      sendable: true,
      analytes: [{ rawResultId: 'r1' }],
    };
    const partial: BoardPanel = {
      key: 'c',
      itemStatus: 'PARTIAL',
      orderItemId: 'item-c',
      sendable: true,
      missingCodes: ['HGB'],
      analytes: [{ rawResultId: 'r9' }],
    };
    expect(sendAllPlan([ready, partial], false).items).toEqual([
      { labOrderItemId: 'item-b', rawResultIds: ['r1'] },
    ]);
    expect(sendAllPlan([ready, partial], true).items).toHaveLength(2);
    expect(hasSendablePanels([ready, partial])).toBe(true);
  });
});

describe('board panel helpers', () => {
  it('does not send a completed read-only panel', () => {
    expect(canSendPanel(panel({ itemStatus: 'COMPLETED', readOnly: true, sendable: true }))).toBe(false);
    expect(canSendPanel(panel({ itemStatus: 'READY', sendable: true }))).toBe(true);
  });

  it('treats an empty waiting row as not yet arrived', () => {
    const waiting = panel({ itemStatus: 'WAITING', receivedCount: 0 });
    expect(panelRowAwaitingResult(waiting, { code: 'WBC' })).toBe(true);
    expect(panelRowAwaitingResult(waiting, { code: 'WBC', valueRaw: '5' })).toBe(false);
  });

  it('shows the server unordered panel and does not append every raw result', () => {
    const rows = unorderedDisplayRows(
      [
        {
          key: 'unordered:002767',
          sampleKey: '002767',
          analytes: [
            {
              code: 'IGE-TOT',
              rawResultId: 'raw-1',
              valueRaw: '12',
              unitDisplay: 'IU/mL',
              distState: 'STORED',
              deviceDisplayName: 'Finecare',
            },
          ],
        },
      ],
      [
        {
          id: 'raw-1',
          deviceCode: '70',
          analyteCode: 'IGE-TOT',
          valueRaw: '12',
        },
        {
          id: 'raw-2',
          deviceCode: 'WBC',
          valueRaw: '5',
        },
      ],
      'en',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toContain('IGE-TOT');
    expect(rows[0]?.value).toBe('12');
    expect(rows[0]?.device).toBe('Finecare');
  });
});
