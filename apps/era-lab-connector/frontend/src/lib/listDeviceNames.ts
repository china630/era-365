import type { MsgKey } from '../i18n';
import { humanDeviceLabel } from './deviceLabels';

/** Empty deviceNames is a dash. undefined means the server payload is older and still stale. */
export function listDeviceNames(
  names: string[] | undefined,
  tr: (k: MsgKey) => string,
): { text: string; stale?: boolean } {
  if (names === undefined) return { text: '—', stale: true };
  if (!names.length) return { text: '—' };
  const text = names
    .map((n) => {
      const raw = String(n || '').trim();
      if (!raw) return tr('unknownDevice');
      const human = humanDeviceLabel(raw);
      return human === '—' ? tr('unknownDevice') : human;
    })
    .join(', ');
  return { text };
}
