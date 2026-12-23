import { describe, expect, it } from 'vitest';
import type { MsgKey } from '../i18n';
import { listDeviceNames } from './listDeviceNames';

const tr = (key: MsgKey) => key;

describe('listDeviceNames', () => {
  it('shows an em dash when the server sent no device names', () => {
    expect(listDeviceNames([], tr).text).toBe('—');
    expect(listDeviceNames(undefined, tr).stale).toBe(true);
  });

  it('dedupes resolved device labels', () => {
    const { text } = listDeviceNames(['mindray', 'mindray-hl7'], tr);
    expect(text).not.toContain(',');
    expect(text).toBe('Mindray BS-240Pro');
  });
});
