import { describe, expect, it } from 'vitest';
import { deviceLinkPhrase, statusBarDeviceFraction } from './listenerVisualState';

describe('statusBarDeviceFraction', () => {
  it('counts connected analyzers among enabled listeners', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const frac = statusBarDeviceFraction(
      [
        { name: 'A', enabled: true, status: 'connected' },
        { name: 'B', enabled: true, status: 'connected' },
        { name: 'C', enabled: true, status: 'listening' },
        { name: 'D', enabled: false, status: 'stopped' },
        { name: 'E', enabled: false, status: 'stopped' },
      ],
      now,
    );
    expect(frac.label).toBe('2/3');
    expect(frac.devices.map((d) => d.name)).toEqual(['A', 'B', 'C']);
    expect(frac.devices.map((d) => d.ok)).toEqual(['ok', 'ok', 'stale']);
  });
});

describe('deviceLinkPhrase', () => {
  const labels = {
    connectedSince: 'Connected since {time}',
    disconnectedSince: 'Disconnected since {time}',
    listening: 'Listening',
  };
  const fmt = (iso: string) => (iso.endsWith('Z') ? '14:05' : iso);

  it('shows connected and disconnected since a clock time', () => {
    expect(deviceLinkPhrase({ status: 'connected', connectedAt: '2026-12-07T10:05:00Z' }, labels, fmt)).toBe('Connected since 14:05');
    expect(deviceLinkPhrase({ status: 'listening', disconnectedAt: '2026-12-07T10:05:00Z' }, labels, fmt)).toBe('Disconnected since 14:05');
    expect(deviceLinkPhrase({ status: 'listening' }, labels, fmt)).toBe('Listening');
  });
});
