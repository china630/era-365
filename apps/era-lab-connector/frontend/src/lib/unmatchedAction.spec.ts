import { describe, expect, it } from 'vitest';
import az from '../i18n/az';
import en from '../i18n/en';
import ru from '../i18n/ru';
import type { MsgKey } from '../i18n';
import { unmatchedActionError, type ActionReply } from './unmatchedAction';

type Assign = (itemId: string, pid: string) => Promise<ActionReply>;

/** What the Enter ID modal does on OK: call AssignID and translate a failure. */
async function submitAssignModal(assign: Assign, itemId: string, pid: string, tr: (k: MsgKey) => string) {
  const res = await assign(itemId, pid);
  return { res, error: unmatchedActionError(res, tr) };
}

describe('unmatched assign modal', () => {
  it('shows a localized not-found message instead of sql: no rows', async () => {
    const assign: Assign = async () => ({ ok: false, code: 'not_found', message: 'sql: no rows in result set' });
    for (const dict of [az, ru, en]) {
      const tr = (k: MsgKey) => dict[k];
      const { error } = await submitAssignModal(assign, 'pkt-1', '2721', tr);
      expect(error).toBe(dict['unmatched.notFound']);
      expect(error?.toLowerCase()).not.toContain('sql');
      expect(error).not.toContain('no rows');
    }
  });

  it('treats a successful AssignID as no error so the modal can close', async () => {
    const seen: string[] = [];
    const assign: Assign = async (itemId, pid) => {
      seen.push(`${itemId}:${pid}`);
      return { ok: true, code: 'sent', message: 'sent' };
    };
    const { res, error } = await submitAssignModal(assign, 'pkt-bad', '2721', (k) => en[k]);
    expect(error).toBeNull();
    expect(res.code).toBe('sent');
    expect(seen).toEqual(['pkt-bad:2721']);
  });
});
