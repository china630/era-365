import { describe, expect, it } from 'vitest';
import { receivedInBoardWindow, ymdInTz } from './boardDateWindow';

describe('boardDateWindow', () => {
  it('formats Baku calendar day', () => {
    const ymd = ymdInTz('2026-12-15T08:00:00.000Z', 'Asia/Baku');
    expect(ymd).toBe('2026-12-15');
  });

  it('allows single-day window', () => {
    const iso = '2026-12-15T10:44:00.000Z';
    expect(receivedInBoardWindow(iso, '2026-12-15', '2026-12-15', 'Asia/Baku')).toBe(true);
    expect(receivedInBoardWindow('2026-12-14T10:00:00.000Z', '2026-12-15', '2026-12-15', 'Asia/Baku')).toBe(false);
  });

  it('allows inclusive range through today', () => {
    const today = '2026-12-23';
    expect(receivedInBoardWindow('2026-12-15T10:00:00.000Z', '2026-12-15', today, 'Asia/Baku')).toBe(true);
    expect(receivedInBoardWindow('2026-12-23T09:00:00.000Z', '2026-12-15', today, 'Asia/Baku')).toBe(true);
    expect(receivedInBoardWindow('2026-12-14T12:00:00.000Z', '2026-12-15', today, 'Asia/Baku')).toBe(false);
    expect(receivedInBoardWindow('2026-12-24T00:00:00.000Z', '2026-12-15', today, 'Asia/Baku')).toBe(false);
  });
});