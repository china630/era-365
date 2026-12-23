import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { MsgKey } from '../i18n';
import { humanDeviceLabel, isManualDeviceDisplayName } from '../lib/deviceLabels';
import { mergeRows, type OutboxDelivery } from '../lib/incomingMerge';
import { SortHeader } from '../lib/SortHeader';
import { cycleSort, loadSort, saveSort, sortRows, type SortState } from '../lib/tableSort';
import { parseBinding } from '../lib/parseBinding';
import type { CsvTable } from '../lib/exportVisibleCsv';
import { matchesSampleFocus } from '../lib/sampleFocus';
import { Button } from '../ui/Button';
import { SampleFocusBar } from '../ui/SampleFocusBar';
import { ChangeIdDialog } from './ChangeIdDialog';
import { receivedInBoardWindow } from '../lib/boardDateWindow';
import { displayPatientRef } from '../lib/patientRefDisplay';
import { PatientRefCell } from '../ui/PatientRefCell';
import '../shell/shell.css';

export type IncomingStatus =
  | 'buffer'
  | 'pending'
  | 'unmatched'
  | 'recalled'
  | 'archive'
  | 'sent';

export type IncomingPipeline = {
  receivedAt?: string;
  parsedAt?: string;
  bufferAt?: string;
  orderAt?: string;
  stopAt?: string;
  stopReason?: string;
};

export type IncomingRow = {
  id: string;
  packetId: string;
  receivedAt: string;
  device: string;
  deviceDisplayName?: string;
  patientId: string;
  patientRaw?: string;
  sampleKey?: string;
  status: IncomingStatus;
  preview?: string;
  patientName?: string;
  idReason?: string;
  pipeline?: IncomingPipeline;
};

type Props = {
  tr: (k: MsgKey) => string;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  rows?: IncomingRow[];
  search?: string;
  dateYmd?: string;
  todayYmd?: string;
  /** Configured capture listener ids/names (shell toolbar); merged into device filter. */
  captureListeners?: string[];
  onRefresh?: () => void;
  onCsvProvider?: (fn: (() => CsvTable | null) | null) => void;
  onFix?: (row: IncomingRow) => void;
  onOpenBoard?: (row: IncomingRow) => void;
  sampleFocus?: string | null;
  onFocusSample?: (sampleId: string) => void;
  onClearSample?: () => void;
};

const STATUS_KEYS: Record<IncomingStatus, MsgKey> = {
  buffer: 'state.inBuffer',
  pending: 'state.pendingConfirm',
  unmatched: 'distState.UNMATCHED',
  recalled: 'state.recalled',
  archive: 'state.archived',
  sent: 'state.sentFilter',
};

const PIPE_KEYS = [
  'pipeline.received',
  'pipeline.parsed',
  'pipeline.buffer',
  'pipeline.order',
] as const;

function incomingDeviceLabel(
  row: { device?: string; deviceDisplayName?: string },
  tr: (k: MsgKey) => string,
): string {
  const raw = (row.deviceDisplayName || row.device || '').trim();
  if (!raw) return tr('unknownDevice');
  if (isManualDeviceDisplayName(raw)) return tr('device.manualEntry');
  const human = humanDeviceLabel(raw);
  return human === '—' ? tr('unknownDevice') : human;
}

function listenerDeviceLabel(raw: string, tr: (k: MsgKey) => string): string {
  const s = raw.trim();
  if (!s) return tr('unknownDevice');
  const human = humanDeviceLabel(s);
  return human === '—' ? tr('unknownDevice') : human;
}

function formatHumanSize(bytes: number, tr: (k: MsgKey) => string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type PacketMetaView = {
  device?: string;
  listener?: string;
  protocol?: string;
  encoding?: string;
  receivedAt?: string;
  size?: number;
  notes?: {
    sampleId?: string;
    patientId?: string;
    testName?: string;
    screenValue?: string;
    comment?: string;
  };
};

function IncomingMetaPanel({
  detail,
  tr,
  fmtLocal,
  tz,
}: {
  detail: Record<string, unknown> | null;
  tr: (k: MsgKey) => string;
  fmtLocal: (iso: string, tz: string) => string;
  tz: string;
}) {
  if (!detail?.meta || typeof detail.meta !== 'object') return null;
  const meta = detail.meta as PacketMetaView;
  const deviceRaw = (meta.device || meta.listener || '').trim();
  const device = deviceRaw ? humanDeviceLabel(deviceRaw) : tr('unknownDevice');
  const protocol = (meta.protocol || '').trim() || '—';
  const encoding = (meta.encoding || '').trim() || '—';
  const received = meta.receivedAt ? fmtLocal(meta.receivedAt, tz) : '—';
  const size = formatHumanSize(Number(meta.size ?? 0), tr);
  const notes = meta.notes;
  const hasNotes =
    notes &&
    [notes.sampleId, notes.patientId, notes.testName, notes.screenValue, notes.comment].some(
      (v) => String(v || '').trim().length > 0,
    );

  return (
    <>
      <dl className="shell-incoming__meta">
        <div>
          <dt>{tr('incoming.meta.device' as MsgKey)}</dt>
          <dd>{device === '—' ? tr('unknownDevice') : device}</dd>
        </div>
        <div>
          <dt>{tr('incoming.meta.protocol' as MsgKey)}</dt>
          <dd>{protocol}</dd>
        </div>
        <div>
          <dt>{tr('incoming.meta.encoding' as MsgKey)}</dt>
          <dd>{encoding}</dd>
        </div>
        <div>
          <dt>{tr('incoming.meta.receivedAt' as MsgKey)}</dt>
          <dd>{received}</dd>
        </div>
        <div>
          <dt>{tr('incoming.meta.size' as MsgKey)}</dt>
          <dd>{size}</dd>
        </div>
      </dl>
      {hasNotes ? (
        <div className="shell-incoming__notes-block">
          <p className="shell-incoming__section-title">{tr('incoming.notes' as MsgKey)}</p>
          <dl className="shell-incoming__meta">
            {notes?.sampleId ? (
              <div>
                <dt>{tr('incoming.notes.sampleId' as MsgKey)}</dt>
                <dd>{notes.sampleId}</dd>
              </div>
            ) : null}
            {notes?.patientId ? (
              <div>
                <dt>{tr('patientId')}</dt>
                <dd>{notes.patientId}</dd>
              </div>
            ) : null}
            {notes?.testName ? (
              <div>
                <dt>{tr('incoming.notes.testName' as MsgKey)}</dt>
                <dd>{notes.testName}</dd>
              </div>
            ) : null}
            {notes?.screenValue ? (
              <div>
                <dt>{tr('incoming.notes.screenValue' as MsgKey)}</dt>
                <dd>{notes.screenValue}</dd>
              </div>
            ) : null}
            {notes?.comment ? (
              <div>
                <dt>{tr('unmatched.commentLabel' as MsgKey)}</dt>
                <dd>{notes.comment}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </>
  );
}

function ParsedHl7Peek({ detail }: { detail: Record<string, unknown> | null }) {
  if (!detail) return null;
  const peek = detail.peek as Record<string, unknown> | undefined;
  const fields = (peek?.hl7Fields as Array<{ selector?: string; value?: string }> | undefined) ?? [];
  if (!fields.length && !peek?.segments) return null;
  return (
    <div className="shell-incoming__parsed">
      {fields.length > 0 ? (
        <dl>
          {fields.map((f, i) => (
            <div key={`${f.selector}-${i}`}>
              <dt>{f.selector}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {peek?.segments ? (
        <pre className="shell-incoming__mono">{String((peek.segments as string[]).join('\n'))}</pre>
      ) : null}
    </div>
  );
}

function PipelineStrip({
  tr,
  fmtLocal,
  tz,
  pipeline,
}: {
  tr: (k: MsgKey) => string;
  fmtLocal: (iso: string, tz: string) => string;
  tz: string;
  pipeline?: IncomingPipeline;
}) {
  const times = [
    pipeline?.receivedAt,
    pipeline?.parsedAt,
    pipeline?.bufferAt,
    pipeline?.orderAt,
  ];
  const stopIdx = times.findIndex((t, i) => i > 0 && !t && times[i - 1]);
  const stopped = pipeline?.stopReason && !pipeline?.orderAt;

  return (
    <div className="shell-incoming__pipeline">
      {PIPE_KEYS.map((key, i) => {
        const at = times[i];
        const done = !!at;
        const isStop = stopped && i === (stopIdx >= 0 ? stopIdx : 2);
        return (
          <span key={key} className="shell-incoming__pipe-wrap">
            {i > 0 ? <span className="shell-incoming__pipe-arrow" aria-hidden>→</span> : null}
            <span
              className={`shell-incoming__pipe-step${done ? ' is-done' : ''}${isStop ? ' is-stop' : ''}`}
              title={at ? fmtLocal(at, tz) : pipeline?.stopReason}
            >
              {tr(key as MsgKey)}
              {at ? ` ${fmtLocal(at, tz).split(' ').pop()}` : ''}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function IncomingScreen({
  tr,
  tz,
  fmtLocal,
  rows: rowsProp,
  search = '',
  dateYmd,
  todayYmd = '',
  captureListeners,
  onRefresh,
  onCsvProvider,
  onFix,
  onOpenBoard,
  sampleFocus = null,
  onFocusSample,
  onClearSample,
}: Props) {
  const [localRows, setLocalRows] = useState<IncomingRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [deviceFilter, setDeviceFilter] = useState('');
  const [localDateYmd, setLocalDateYmd] = useState('');
  const [idFilter, setIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | IncomingStatus>('');
  const [selected, setSelected] = useState<IncomingRow | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailRaw, setDetailRaw] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [changeRow, setChangeRow] = useState<IncomingRow | null>(null);
  const [changeMsg, setChangeMsg] = useState('');

  const load = useCallback(async () => {
    if (rowsProp !== undefined) return;
    setLoading(true);
    try {
      const page = await ConnectorService.ListUnmatched();
      let packets: Awaited<ReturnType<typeof ConnectorService.ListPackets>> = [];
      try {
        packets = (await ConnectorService.ListPackets()) ?? [];
      } catch {
        packets = [];
      }
      let deliveries: OutboxDelivery[] = [];
      try {
        const queueRaw = await ConnectorService.ListQueueJSON();
        const queue = parseBinding<{ items?: OutboxDelivery[] }>(queueRaw);
        deliveries = Array.isArray(queue?.items) ? queue.items : [];
      } catch {
        deliveries = [];
      }
      setLocalRows(mergeRows(page?.items ?? [], packets, tr('preview.tests' as MsgKey), deliveries));
    } finally {
      setLoading(false);
    }
  }, [rowsProp, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const sourceRows = rowsProp ?? localRows;

  useEffect(() => {
    const ids = [...new Set(sourceRows.map((r) => (r.patientId || r.patientRaw || '').trim()).filter(Boolean))];
    if (!ids.length) return;
    let cancelled = false;
    void ConnectorService.ResolvePatientNamesJSON(JSON.stringify(ids)).then((raw) => {
      if (cancelled) return;
      const parsed = parseBinding<{ items?: Array<{ ref?: string; fullName?: string }> }>(raw);
      const next: Record<string, string> = {};
      for (const item of parsed.items || []) {
        if (!item.ref || !item.fullName) continue;
        next[item.ref] = item.fullName;
        next[item.ref.replace(/^P-?/i, '')] = item.fullName;
      }
      setNames(next);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sourceRows]);

  const devices = useMemo(() => {
    const s = new Set<string>();
    for (const d of captureListeners ?? []) {
      if (d) s.add(listenerDeviceLabel(d, tr));
    }
    for (const r of sourceRows) {
      if (r.device || r.deviceDisplayName) s.add(incomingDeviceLabel(r, tr));
    }
    return [...s].sort();
  }, [sourceRows, captureListeners, tr]);

  const effectiveDate = dateYmd || localDateYmd;

  const [sort, setSort] = useState<SortState>(() => loadSort('incoming', { key: 'receivedAt', dir: 'desc' }));
  const onSort = (col: string) => {
    const next = cycleSort(sort, col);
    setSort(next);
    saveSort('incoming', next ?? { key: 'receivedAt', dir: 'desc' });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const idQ = idFilter.trim().toLowerCase();
    const rows = sourceRows.filter((r) => {
      if (!matchesSampleFocus(r.sampleKey, sampleFocus)) return false;
      if (!sampleFocus && effectiveDate && !receivedInBoardWindow(r.receivedAt, effectiveDate, todayYmd || effectiveDate, tz)) {
        return false;
      }
      if (deviceFilter && incomingDeviceLabel(r, tr) !== deviceFilter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (idQ && !(r.patientId || r.patientRaw || '').toLowerCase().includes(idQ)) return false;
      if (q) {
        const hay = `${r.patientId} ${r.patientRaw ?? ''} ${r.preview ?? ''} ${r.device}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortRows(rows, sort ?? { key: 'receivedAt', dir: 'desc' }, (r, key) => {
      if (key === 'device') return incomingDeviceLabel(r, tr);
      if (key === 'patient') return r.patientId || r.patientRaw || '';
      if (key === 'status') return r.status;
      if (key === 'test') return r.preview || '';
      return r.receivedAt || '';
    });
  }, [sourceRows, search, effectiveDate, todayYmd, tz, deviceFilter, statusFilter, idFilter, tr, sort, sampleFocus]);

  useEffect(() => {
    if (!onCsvProvider) return;
    onCsvProvider(() => {
      if (!filtered.length) return null;
      return {
        filename: `lis-incoming-${effectiveDate || 'all'}.csv`,
        headers: [tr('col_date'), tr('col_device'), tr('col_id'), tr('col_status' as MsgKey), tr('preview.tests' as MsgKey)],
        rows: filtered.map((r) => [
          r.receivedAt ? fmtLocal(r.receivedAt, tz) : '',
          incomingDeviceLabel(r, tr),
          displayPatientRef(r.patientId || r.patientRaw) || '',
          tr(STATUS_KEYS[r.status]),
          r.preview || '',
        ]),
      };
    });
    return () => onCsvProvider(null);
  }, [onCsvProvider, filtered, effectiveDate, tr, fmtLocal, tz]);

  const openRow = useCallback(async (row: IncomingRow) => {
    setSelected(row);
    setDetail(null);
    setDetailRaw('');
    try {
      const d = await ConnectorService.GetPacketDetail(row.packetId);
      const bound = parseBinding<Record<string, unknown>>(d);
      setDetail(bound);
      const peek = bound?.peek as Record<string, unknown> | undefined;
      const text = (peek?.text as string) || (peek?.hex as string) || '';
      setDetailRaw(text);
    } catch {
      setDetailRaw('');
    }
  }, []);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  };

  const chipClass = (status: IncomingStatus) => {
    if (status === 'unmatched') return 'shell-incoming__chip shell-incoming__chip--unmatched';
    if (status === 'buffer') return 'shell-incoming__chip shell-incoming__chip--buffer';
    if (status === 'sent') return 'shell-incoming__chip shell-incoming__chip--sent';
    return 'shell-incoming__chip';
  };

  const shellToolbarDate = dateYmd != null && dateYmd !== '';

  return (
    <section className="shell-incoming flat-panel">
      <SampleFocusBar
        sampleId={sampleFocus}
        tr={tr}
        onOpenCard={() => { if (sampleFocus) onFocusSample?.(sampleFocus); }}
        onClear={() => onClearSample?.()}
      />
      <p className="shell-incoming__explain">{tr('incoming.explain' as MsgKey)}</p>
      {!shellToolbarDate ? (
        <header className="row shell-incoming__title-row" style={{ padding: '4px 10px', alignItems: 'center', minHeight: 36 }}>
          <h2 style={{ margin: 0, fontSize: '14px' }}>{tr('term.incoming')}</h2>
          {loading ? <span className="shell-statusbar__muted">{tr('refresh')}…</span> : null}
          <Button
            type="button"
            variant="secondary"
            style={{ marginLeft: 'auto' }}
            onClick={() => {
              void load();
              void onRefresh?.();
            }}
          >
            {tr('refresh')}
          </Button>
        </header>
      ) : loading ? (
        <p className="shell-statusbar__muted" style={{ padding: '4px 10px', margin: 0, minHeight: 20 }}>
          {tr('refresh')}…
        </p>
      ) : null}

      <div className="shell-incoming__filters">
        <label>
          {tr('col_device')}
          <select value={deviceFilter} onChange={(e) => setDeviceFilter(e.target.value)}>
            <option value="">{tr('deviceAll')}</option>
            {devices.map((d) => (
              <option key={d} value={d}>
                {listenerDeviceLabel(d, tr)}
              </option>
            ))}
          </select>
        </label>
        {!shellToolbarDate ? (
          <label>
            {tr('dateFrom')}
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setLocalDateYmd(e.target.value)}
            />
          </label>
        ) : null}
        <label>
          {tr('col_id')}
          <input type="text" value={idFilter} onChange={(e) => setIdFilter(e.target.value)} placeholder="P-…" />
        </label>
        <label>
          {tr('col_status')}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter((e.target.value || '') as '' | IncomingStatus)}
          >
            <option value="">{tr('statusAll')}</option>
            {(Object.keys(STATUS_KEYS) as IncomingStatus[]).map((s) => (
              <option key={s} value={s}>
                {tr(STATUS_KEYS[s])}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="shell-incoming__table-wrap">
        <table className="shell-incoming__grid">
          <thead>
            <tr>
              <SortHeader label={tr('col_lastTime')} col="receivedAt" sort={sort} onSort={onSort} />
              <SortHeader label={tr('col_device')} col="device" sort={sort} onSort={onSort} />
              <SortHeader label={tr('patientId')} col="patient" sort={sort} onSort={onSort} />
              <th>{tr('col_actions')}</th>
              <SortHeader label={tr('col_status')} col="status" sort={sort} onSort={onSort} />
              <SortHeader label={tr('results')} col="test" sort={sort} onSort={onSort} />
              <th>{tr('pipeline.received' as MsgKey)}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--era-muted)' }}>
                  {tr('journalEmpty')}
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr
                  key={row.id}
                  className={`is-clickable${selected?.id === row.id ? ' is-selected' : ''}`}
                  onClick={() => void openRow(row)}
                >
                  <td>{fmtLocal(row.receivedAt, tz)}</td>
                  <td>{incomingDeviceLabel(row, tr)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {row.idReason === 'suspicious_short_id' ? (
                      <span>{tr('incoming.shortId')}</span>
                    ) : (
                      <PatientRefCell
                        tr={tr}
                        sampleKey={row.sampleKey}
                        patientRaw={row.patientRaw || row.patientId}
                        onFocusSample={onFocusSample}
                      />
                    )}
                    {names[row.patientId] || names[row.patientRaw || ''] || row.patientName
                      ? ` · ${names[row.patientId] || names[row.patientRaw || ''] || row.patientName}`
                      : ''}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setChangeMsg('');
                        setChangeRow(row);
                      }}
                    >
                      {tr('act.changeId')}
                    </Button>
                  </td>
                  <td>
                    <span
                      className={chipClass(row.status)}
                      title={row.status === 'pending' ? tr('state.pendingConfirmHint' as MsgKey) : undefined}
                    >
                      {tr(STATUS_KEYS[row.status])}
                    </span>
                  </td>
                  <td>{row.preview ?? '—'}</td>
                  <td>
                    <PipelineStrip tr={tr} fmtLocal={fmtLocal} tz={tz} pipeline={row.pipeline} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {changeMsg ? <p className="toast ok">{changeMsg}</p> : null}
      <ChangeIdDialog
        tr={tr}
        open={!!changeRow}
        title={tr('incoming.changeIdTitle')}
        oldId={changeRow?.patientId || changeRow?.patientRaw}
        oldName={changeRow ? names[changeRow.patientId] || names[changeRow.patientRaw || ''] || changeRow.patientName : ''}
        onClose={() => setChangeRow(null)}
        onConfirm={async (input) => {
          if (!changeRow) return { ok: false };
          const res = await ConnectorService.RelinkIncomingJSON(
            changeRow.packetId,
            input.newId,
            input.labOrderId,
            input.reason,
            input.pin,
          );
          if (res?.ok) {
            setChangeMsg(tr('incoming.relinked'));
            void load();
            void onRefresh?.();
          }
          return res;
        }}
      />
      {selected ? (
        <div className="shell-incoming__drawer-backdrop" role="presentation">
          <aside className="shell-incoming__drawer" aria-label={tr('term.incoming')}>
            <div className="shell-incoming__drawer-head">
              <div>
                <strong>{incomingDeviceLabel(selected, tr)}</strong>
                <div className="shell-statusbar__muted">{fmtLocal(selected.receivedAt, tz)}</div>
              </div>
              <Button type="button" variant="ghost" onClick={() => setSelected(null)}>
                ×
              </Button>
            </div>
            <div className="shell-incoming__drawer-body">
              <PipelineStrip tr={tr} fmtLocal={fmtLocal} tz={tz} pipeline={selected.pipeline} />
              <IncomingMetaPanel detail={detail} tr={tr} fmtLocal={fmtLocal} tz={tz} />
              <p className="shell-incoming__section-title">{tr('pipeline.parsed' as MsgKey)}</p>
              <ParsedHl7Peek detail={detail} />
              <p className="shell-incoming__section-title">{tr('packets')}</p>
              <pre className="shell-incoming__mono">{detailRaw || '—'}</pre>
              <p className="shell-incoming__section-title">{tr('incoming.nextTitle' as MsgKey)}</p>
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                {selected.status === 'unmatched' ? (
                  <Button type="button" variant="primary" onClick={() => onFix?.(selected)}>
                    {tr('incoming.fix' as MsgKey)}
                  </Button>
                ) : (
                  <Button type="button" variant="secondary" onClick={() => onOpenBoard?.(selected)}>
                    {tr('incoming.openBoard' as MsgKey)}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!detailRaw}
                  onClick={() => void copyText(detailRaw)}
                >
                  {tr('act.copyRaw' as MsgKey)}
                </Button>
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  );
}