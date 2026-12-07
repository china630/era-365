import { useMemo, useState } from 'react';
import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';
import { parseBinding } from '../lib/parseBinding';
import { localizeCode } from '../lib/localizeCode';
import { SortHeader } from '../lib/SortHeader';
import { cycleSort, loadSort, saveSort, sortRows, type SortState } from '../lib/tableSort';
import { Button } from '../ui/Button';
import { ChangeIdDialog } from './ChangeIdDialog';

type Props = {
  tr: (k: MsgKey) => string;
  items: any[];
  setItems: (v: any[]) => void;
  deletePin: string;
  setDeletePin: (v: string) => void;
  onRefresh: () => void;
  setMsg: (v: string) => void;
};

export function QueueScreen({ tr, items, setItems, deletePin, setDeletePin, onRefresh, setMsg }: Props) {
  const [relinkId, setRelinkId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState>(() => loadSort('queue', { key: 'status', dir: 'asc' }));
  const onSort = (col: string) => {
    const next = cycleSort(sort, col) ?? { key: 'status', dir: 'asc' };
    setSort(next);
    saveSort('queue', next);
  };
  const sorted = useMemo(
    () => sortRows(items, sort, (q, key) => String(q[key === 'order' ? 'labOrderId' : key] || '')),
    [items, sort],
  );
  return (
    <div className="flat-panel queue-panel">
      <div className="row">
        <Button
          type="button"
          onClick={async () => {
            const raw = await ConnectorService.ListQueueJSON();
            const parsed = parseBinding<{ items?: unknown[] }>(raw);
            setItems((parsed?.items || []) as any[]);
          }}
        >
          {tr('refresh')}
        </Button>
      </div>
      <table className="grid queue-table">
        <thead>
          <tr>
            <SortHeader label={tr('col_queue_status')} col="status" sort={sort} onSort={onSort} />
            <SortHeader label={tr('col_queue_order')} col="order" sort={sort} onSort={onSort} />
            <SortHeader label={tr('col_queue_error')} col="lastError" sort={sort} onSort={onSort} />
            <th>{tr('col_queue_actions')}</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                —
              </td>
            </tr>
          ) : (
            sorted.map((q) => (
              <tr key={q.id}>
                <td title={q.status === 'CLOSED_ORDER' ? tr('queue.closedHint') : undefined}>
                  {localizeCode('queue', String(q.status || ''), tr) || '—'}
                </td>
                <td>{q.labOrderId || '—'}</td>
                <td className="muted">
                  {(() => {
                    if (q.status === 'CLOSED_ORDER') return tr('queue.closedHint');
                    const raw = String(q.lastError || q.heldReason || '');
                    if (!raw) return '';
                    return localizeCode('queue', raw, tr);
                  })()}
                </td>
                <td className="queue-actions">
                  {q.status !== 'CLOSED_ORDER' ? (
                    <Button
                      type="button"
                      title={tr('retryNow')}
                      onClick={() => void ConnectorService.RetryQueue(q.id).then(() => onRefresh())}
                    >
                      {tr('act.retry')}
                    </Button>
                  ) : null}
                  {q.status !== 'DELIVERED' && q.status !== 'DELIVERED_PARTIAL' && q.status !== 'CLOSED_ORDER' ? (
                    <Button type="button" onClick={() => setRelinkId(String(q.id))}>
                      {tr('act.changeId')}
                    </Button>
                  ) : null}
                  {q.status === 'FAILED_PERMANENT' ? (
                    <Button
                      type="button"
                      onClick={() =>
                        void ConnectorService.DeleteQueueItemWithPIN(q.id, deletePin).then((r) => {
                          setMsg(r?.ok ? tr('save') : (r?.message || r?.code || ''));
                          return onRefresh();
                        })
                      }
                    >
                      {tr('deleteFailed')}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <label className="queue-pin-row">
        {tr('pinForDelete')}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={deletePin}
          onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, '').slice(0, 8))}
        />
      </label>
      <ChangeIdDialog
        tr={tr}
        open={!!relinkId}
        title={tr('incoming.changeIdTitle')}
        oldId={String(items.find((q) => q.id === relinkId)?.labOrderId || '')}
        onClose={() => setRelinkId(null)}
        onConfirm={async (input) => {
          if (!relinkId) return { ok: false };
          const res = await ConnectorService.RelinkOutboxJSON(
            relinkId,
            input.newId,
            input.labOrderId,
            input.reason,
            input.pin,
          );
          setMsg(res?.ok ? tr('incoming.relinked') : (res?.message || res?.code || tr('toast.error')));
          if (res?.ok) onRefresh();
          return res;
        }}
      />
    </div>
  );
}
