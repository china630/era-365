import type { MsgKey } from '../i18n';
import { ConnectorService } from '../api';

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
  return (
    <section className="card">
      <h3>{tr('queueTitle')}</h3>
      <div className="row">
        <button
          type="button"
          onClick={async () => {
            const raw = await ConnectorService.ListQueueJSON();
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            setItems(parsed?.items || []);
          }}
        >
          {tr('refresh')}
        </button>
        <label>
          {tr('pinForDelete')}
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={deletePin}
            onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
        </label>
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th>status</th>
            <th>order</th>
            <th>error</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((q) => (
            <tr key={q.id}>
              <td>
                {q.status}
                {q.status === 'HELD' ? ` · ${tr('badgeHeld')}` : ''}
              </td>
              <td>{q.labOrderId || '—'}</td>
              <td className="muted">{q.lastError || q.heldReason || ''}</td>
              <td>
                <button type="button" onClick={() => void ConnectorService.RetryQueue(q.id).then(() => onRefresh())}>
                  {tr('retryNow')}
                </button>
                {q.status === 'FAILED_PERMANENT' ? (
                  <button
                    type="button"
                    onClick={() =>
                      void ConnectorService.DeleteQueueItemWithPIN(q.id, deletePin).then((r) => {
                        setMsg(r?.ok ? tr('save') : (r?.message || r?.code || ''));
                        return onRefresh();
                      })
                    }
                  >
                    {tr('deleteFailed')}
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
