import type { MsgKey } from '../i18n';

export type ActionReply = {
  ok?: boolean;
  code?: string;
  message?: string;
};

/** Map an unmatched action reply to a toast string. Never surface SQL driver text. */
export function unmatchedActionError(
  res: ActionReply | null | undefined,
  tr: (k: MsgKey) => string,
): string | null {
  if (res?.ok) return null;
  const code = (res?.code || '').trim();
  const msg = res?.message || '';
  if (code === 'not_found' || /no rows in result set/i.test(msg) || /^sql:/i.test(msg)) {
    return tr('unmatched.notFound');
  }
  return msg || code || tr('toast.error');
}
