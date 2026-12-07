import { useState } from 'react';
import type { MsgKey } from '../i18n';
import { DialogFrame } from '../dialogs/DialogFrame';
import { Button } from '../ui/Button';
import { fetchLabOrders } from '../api';

type OrderOpt = { id: string; patientRef?: { refCode?: string; fullName?: string }; status?: string };

type Props = {
  tr: (k: MsgKey) => string;
  open: boolean;
  title: string;
  oldId?: string;
  oldName?: string;
  onClose: () => void;
  onConfirm: (input: { newId: string; labOrderId: string; reason: string; pin: string }) => Promise<{ ok?: boolean; code?: string; message?: string } | void>;
};

export function ChangeIdDialog({ tr, open, title, oldId, oldName, onClose, onConfirm }: Props) {
  const [newId, setNewId] = useState('');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [orders, setOrders] = useState<OrderOpt[]>([]);
  const [labOrderId, setLabOrderId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const lookup = async () => {
    setBusy(true);
    setErr('');
    try {
      const page = await fetchLabOrders({ q: newId.trim(), pageSize: 20 });
      const data = (page.data || []) as OrderOpt[];
      setOrders(data);
      setLabOrderId(data[0]?.id || '');
      if (!data.length) setErr(page.error || tr('incoming.lookupEmpty'));
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (reason.trim().length < 3) {
      setErr(tr('incoming.reason'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await onConfirm({ newId: newId.trim(), labOrderId, reason: reason.trim(), pin });
      if (res && res.ok === false) {
        setErr(res.code === 'already_sent' ? tr('incoming.alreadySent') : (res.message || res.code || tr('toast.error')));
        return;
      }
      onClose();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogFrame
      tr={tr}
      title={title}
      open={open}
      variant="tool"
      dirty={Boolean(newId || reason)}
      onCancel={onClose}
      onOk={() => void save()}
      okLabel={tr('act.moveToPatient')}
      okDisabled={busy || !newId.trim()}
    >
      <p className="muted">{tr('incoming.matchedName')}: {oldId || '—'}{oldName ? ` · ${oldName}` : ''}</p>
      <label>
        {tr('relink.newId')}
        <input value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="P-000000" autoFocus />
      </label>
      <Button type="button" onClick={() => void lookup()} disabled={busy || !newId.trim()}>
        {tr('manual.find')}
      </Button>
      {orders.length ? (
        <label>
          {tr('linkOrderPick')}
          <select value={labOrderId} onChange={(e) => setLabOrderId(e.target.value)}>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {(o.patientRef?.fullName || o.patientRef?.refCode || o.id)} · {o.status || ''}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        {tr('incoming.reason')}
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <label>
        {tr('relink.pin')}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
        />
      </label>
      {err ? <p className="warn">{err}</p> : null}
    </DialogFrame>
  );
}
