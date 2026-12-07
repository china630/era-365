import { useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { Lang, MsgKey } from '../i18n';
import { DialogFrame } from '../dialogs/DialogFrame';
import { Button } from '../ui/Button';
import { parseBinding } from '../lib/parseBinding';

type Option = { code: string; labelEn?: string; labelRu?: string; labelAz?: string };
type Analyte = {
  analyteCode: string;
  serviceCode?: string;
  labelEn?: string;
  labelRu?: string;
  labelAz?: string;
  valueType?: string;
  unit?: string | null;
  refMin?: string | null;
  refMax?: string | null;
  options?: Option[];
};
type OrderHit = {
  labOrderId: string;
  orderStatus?: string;
  patientRef?: string;
  barcode?: string;
  manualTests?: Analyte[];
};
type PanelHit = { serviceCode: string; titleEn?: string; titleRu?: string; titleAz?: string; analytes?: Analyte[] };
type Lookup = { orders?: OrderHit[]; panels?: PanelHit[]; error?: string };

type Props = {
  tr: (k: MsgKey) => string;
  lang: Lang;
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onQueued: () => void;
};

function labelOf(a: { labelEn?: string; labelRu?: string; labelAz?: string; analyteCode?: string; titleEn?: string; titleRu?: string; titleAz?: string; serviceCode?: string }, lang: Lang): string {
  if (lang === 'az') return a.labelAz || a.titleAz || a.analyteCode || a.serviceCode || '';
  if (lang === 'ru') return a.labelRu || a.titleRu || a.analyteCode || a.serviceCode || '';
  return a.labelEn || a.titleEn || a.analyteCode || a.serviceCode || '';
}

function optionLabel(o: Option, lang: Lang): string {
  if (lang === 'az') return o.labelAz || o.code;
  if (lang === 'ru') return o.labelRu || o.code;
  return o.labelEn || o.code;
}

export function ManualEntryDialog({ tr, lang, open, initialQuery, onClose, onQueued }: Props) {
  const [barcode, setBarcode] = useState('');
  const [q, setQ] = useState(initialQuery || '');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [orderId, setOrderId] = useState('');
  const [panelCode, setPanelCode] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const order = lookup?.orders?.find((o) => o.labOrderId === orderId) || lookup?.orders?.[0];
  const panel = lookup?.panels?.find((p) => p.serviceCode === panelCode);
  const analytes = panel?.analytes?.length ? panel.analytes : order?.manualTests || [];

  const find = async () => {
    setBusy(true);
    setErr('');
    try {
      const raw = await ConnectorService.LookupManualEntryJSON(JSON.stringify({ barcode: barcode.trim(), q: q.trim() }));
      const parsed = parseBinding<Lookup>(raw);
      if (parsed.error && !(parsed.orders || []).length && !(parsed.panels || []).length) {
        setErr(parsed.error);
      }
      setLookup(parsed);
      setOrderId(parsed.orders?.[0]?.labOrderId || '');
      setPanelCode('');
      setValues({});
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const lines = analytes
      .map((a) => ({
        analyteCode: a.analyteCode,
        value: (values[a.analyteCode] || '').trim(),
        unit: a.unit || '',
        refMin: a.refMin || '',
        refMax: a.refMax || '',
      }))
      .filter((l) => l.value);
    if (!lines.length) {
      setErr(tr('manual.needValue'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await ConnectorService.EnqueueManualResultsJSON(JSON.stringify({
        labOrderId: order?.labOrderId || '',
        patientRef: order?.patientRef || q.trim(),
        barcode: order?.barcode || barcode.trim(),
        lines,
      }));
      if (!res?.ok) {
        setErr(res?.message || res?.code || tr('toast.error'));
        return;
      }
      onQueued();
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
      title={tr('manual.title')}
      open={open}
      variant="tool"
      dirty={Object.values(values).some((v) => v.trim())}
      onCancel={onClose}
      onOk={() => void save()}
      okLabel={tr('act.saveId')}
      okDisabled={busy || !analytes.length}
    >
      <div className="manual-entry">
        <label>
          {tr('manual.barcode')}
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} />
        </label>
        <label>
          {tr('manual.patient')}
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="P-000000" />
        </label>
        <Button type="button" onClick={() => void find()} disabled={busy}>
          {tr('manual.find')}
        </Button>
        {err ? <p className="warn">{err}</p> : null}
        {lookup && !(lookup.orders || []).length ? <p className="muted">{tr('manual.noOrder')}</p> : null}
        {(lookup?.orders || []).length > 1 ? (
          <label>
            {tr('linkOrderPick')}
            <select value={orderId} onChange={(e) => { setOrderId(e.target.value); setPanelCode(''); }}>
              {(lookup?.orders || []).map((o) => (
                <option key={o.labOrderId} value={o.labOrderId}>
                  {o.patientRef} · {o.barcode || o.orderStatus}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {(lookup?.panels || []).length ? (
          <label>
            {tr('manual.pickPanel')}
            <select value={panelCode} onChange={(e) => setPanelCode(e.target.value)}>
              <option value="">{order ? labelOf({ titleEn: order.patientRef, serviceCode: order.barcode }, lang) : '—'}</option>
              {(lookup?.panels || []).map((p) => (
                <option key={p.serviceCode} value={p.serviceCode}>{labelOf(p, lang)}</option>
              ))}
            </select>
          </label>
        ) : null}
        {lookup && !analytes.length ? <p className="muted">{tr('manual.empty')}</p> : null}
        {analytes.map((a) => {
          const ref = [a.refMin, a.refMax].filter(Boolean).join('–');
          return (
            <label key={a.analyteCode}>
              {labelOf(a, lang)}
              {a.unit ? <span className="muted"> {a.unit}</span> : null}
              {ref ? <span className="muted"> ({ref})</span> : null}
              {a.valueType === 'QUALITATIVE' && (a.options || []).length ? (
                <select
                  value={values[a.analyteCode] || ''}
                  onChange={(e) => setValues((v) => ({ ...v, [a.analyteCode]: e.target.value }))}
                >
                  <option value="">{tr('act.chooseValue')}</option>
                  {(a.options || []).map((o) => (
                    <option key={o.code} value={o.code}>{optionLabel(o, lang)}</option>
                  ))}
                </select>
              ) : (
                <input
                  value={values[a.analyteCode] || ''}
                  onChange={(e) => setValues((v) => ({ ...v, [a.analyteCode]: e.target.value }))}
                />
              )}
            </label>
          );
        })}
        <p className="muted">{tr('manual.correctHint')}</p>
      </div>
    </DialogFrame>
  );
}
