import { describe, expect, it } from 'vitest';
import { panelsReadyToSend, panelsPartial, sortPanels, type BoardPanel } from './boardPanels';

describe('boardPanels', () => {
  const panels: BoardPanel[] = [
    { key: 'a', itemStatus: 'PARTIAL', orderCreatedAt: '2026-01-02T00:00:00Z' },
    { key: 'b', itemStatus: 'READY', orderCreatedAt: '2026-01-01T00:00:00Z', sendable: true, analytes: [{ rawResultId: 'r1' }] },
  ];

  it('sorts ready before partial', () => {
    const sorted = sortPanels(panels);
    expect(sorted[0].key).toBe('b');
  });

  it('bulk ready excludes partial unless opted in', () => {
    expect(panelsReadyToSend(panels)).toHaveLength(1);
    expect(panelsPartial(panels)).toHaveLength(1);
  });
});