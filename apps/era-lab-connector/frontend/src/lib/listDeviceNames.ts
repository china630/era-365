import type { MsgKey } from '../i18n';
import { humanDeviceLabel, isManualDeviceDisplayName } from './deviceLabels';

/** Empty deviceNames is a dash. undefined means the server payload is older and still stale. */
export function listDeviceNames(
  names: string[] | undefined,
  tr: (k: MsgKey) => string,
): { text: string; stale?: boolean } {
  if (names === undefined) return { text: '—', stale: true };
  if (!names.length) return { text: '—' };
  const unknown = tr('unknownDevice');
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const n of names) {
    const raw = String(n || '').trim();
    if (!raw) continue;
    const label = isManualDeviceDisplayName(raw)
      ? tr('device.manualEntry')
      : (() => {
          const human = humanDeviceLabel(raw);
          return human === '—' ? unknown : human;
        })();
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  const text = labels.length ? labels.join(', ') : '—';
  return { text };
}
