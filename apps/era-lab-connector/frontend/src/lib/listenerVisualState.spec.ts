import { describe, expect, it } from 'vitest';
import { listenerVisualState } from './listenerVisualState';

describe('listenerVisualState', () => {
  it('marks stopped as disabled', () => {
    expect(listenerVisualState({ status: 'stopped' })).toBe('disabled');
  });

  it('marks recent packet as listening', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    expect(listenerVisualState({ status: 'idle', lastPacketAt: '2026-12-06T11:58:00Z' }, now)).toBe('listening');
  });
});