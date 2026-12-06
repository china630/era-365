export type ListenerDot = 'listening' | 'idle' | 'disabled' | 'paused' | 'error';

export type ListenerInput = {
  status?: string;
  lastError?: string;
  lastPacketAt?: string;
  enabled?: boolean;
};

const IDLE_MS = 5 * 60 * 1000;

export function listenerVisualState(d: ListenerInput, nowMs = Date.now()): ListenerDot {
  if (d.lastError || String(d.status || '').toLowerCase() === 'error') return 'error';
  const st = String(d.status || '').toLowerCase();
  if (st === 'paused') return 'paused';
  if (st === 'stopped' || st === 'disabled' || d.enabled === false) return 'disabled';
  if (st === 'listening' || st === 'receiving') return 'listening';
  const at = d.lastPacketAt ? Date.parse(d.lastPacketAt) : NaN;
  if (!Number.isNaN(at) && nowMs-at <= IDLE_MS) return 'listening';
  return 'idle';
}

export function listenerDotClass(dot: ListenerDot): string {
  switch (dot) {
    case 'listening':
      return 'green';
    case 'paused':
      return 'yellow';
    case 'error':
      return 'red';
    default:
      return 'gray';
  }
}