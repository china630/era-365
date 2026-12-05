import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { Lang, MsgKey } from '../i18n';
import type { CsvTable } from '../lib/exportVisibleCsv';
import { parseBinding } from '../lib/parseBinding';
import { roundLabValue } from '../lib/roundLabValue';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  lang?: Lang;
  isLoggedIn: boolean;
  paired: boolean;
  awaitingApproval: boolean;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  todayYmd: string;
  /** Controlled calendar day (YYYY-MM-DD); when set, internal date state follows it. */
  dateYmd?: string;
  searchQ?: string;
  /** Bump to force list refresh from parent toolbar. */
  refreshKey?: number;
  onRefresh?: () => void;
  onCsvProvider?: (fn: (() => CsvTable | null) | null) => void;
};

type BoardListRow = {
  patientRefId?: string;
  refCode?: string;
  fullName?: string;
  testCount?: number;
  deviceNames?: string[];
  lastReceivedAt?: string | null;
};

type BoardVersionRow = {
  id?: string;
  valueRaw?: string;
  unitRaw?: string | null;
  source?: string;
  distState?: string;
  observedAt?: string;
  receivedAt?: string;
  editedByDisplay?: string | null;
  editReason?: string | null;
  isCurrent?: boolean;
};

type BoardRawRow = {
  id?: string;
  deviceCode?: string;
  analyteCode?: string | null;
  valueRaw?: string;
  valueNorm?: string;
  unitRaw?: string | null;
  source?: string;
  distState?: string;
  observedAt?: string;
  receivedAt?: string;
  vendor?: string;
  deviceName?: string;
  deviceDisplayName?: string | null;
  versions?: BoardVersionRow[];
};

type BoardPayload = {
  patient?: { refCode?: string; fullName?: string };
  rawResults?: BoardRawRow[];
  error?: string;
};

function displayId(refCode: string): string {
  return refCode.replace(/^P-/i, '').replace(/^P/i, '');
}

function rawRowKey(row: BoardRawRow): string {
  const analyte = row.analyteCode?.trim().toUpperCase();
  const device = (row.deviceCode || '').toUpperCase();
  return analyte ? `${analyte}||${device}` : device;
}

function dedupeRawRows(rows: BoardRawRow[]): BoardRawRow[] {
  const byKey = new Map<string, BoardRawRow>();
  for (const row of rows) {
    const key = rawRowKey(row);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }
    const prevTs = prev.receivedAt ? Date.parse(prev.receivedAt) : 0;
    const nextTs = row.receivedAt ? Date.parse(row.receivedAt) : 0;
    if (nextTs >= prevTs) byKey.set(key, row);
  }
  return [...byKey.values()];
}

function distStateLabel(tr: (k: MsgKey) => string, state: string | undefined): string {
  if (!state) return '—';
  const key = `distState.${state}` as MsgKey;
  const localized = tr(key);
  return localized !== key ? localized : state;
}

function analyteLabel(row: BoardRawRow): string {
  return row.analyteCode?.trim() || row.deviceCode || '—';
}

function deviceLabel(row: BoardRawRow): string {
  return (
    row.deviceDisplayName?.trim() ||
    row.deviceName?.trim() ||
    row.vendor?.trim() ||
    '—'
  );
}

export function PatientBoardScreen({
  tr,
  lang = 'az',
  isLoggedIn,
  paired,
  awaitingApproval,
  tz,
  fmtLocal,
  todayYmd,
  dateYmd: dateYmdProp,
  searchQ,
  refreshKey,
  onRefresh,
  onCsvProvider,
}: Props) {
  const [internalDateYmd, setInternalDateYmd] = useState(todayYmd);
  const dateYmd = dateYmdProp ?? internalDateYmd;
  const [list, setList] = useState<BoardListRow[]>([]);
  const [listMsg, setListMsg] = useState('');
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardPayload | null>(null);
  const [detailMsg, setDetailMsg] = useState('');
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(() => new Set());

  const dateInputLang = useMemo(() => {
    if (lang === 'az') return 'az';
    if (lang === 'ru') return 'ru';
    return 'en';
  }, [lang]);

  const filteredList = useMemo(() => {
    const needle = searchQ?.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((row) => {
      const name = (row.fullName || '').toLowerCase();
      const id = row.refCode ? displayId(row.refCode).toLowerCase() : '';
      return name.includes(needle) || id.includes(needle);
    });
  }, [list, searchQ]);

  useEffect(() => {
    if (!onCsvProvider) return;
    onCsvProvider(() => {
      if (!filteredList.length) return null;
      return {
        filename: `lis-board-${dateYmd}.csv`,
        headers: [tr('col_id'), tr('col_patient'), tr('col_testCount'), tr('col_devices'), tr('col_received')],
        rows: filteredList.map((row) => [
          row.refCode ? displayId(row.refCode) : '',
          row.fullName || '',
          String(row.testCount ?? ''),
          (row.deviceNames || []).join('; '),
          row.lastReceivedAt ? fmtLocal(row.lastReceivedAt, tz) : '',
        ]),
      };
    });
    return () => onCsvProvider(null);
  }, [onCsvProvider, filteredList, dateYmd, tr, fmtLocal, tz]);

  const detailRows = useMemo(
    () => dedupeRawRows(board?.rawResults ?? []),
    [board?.rawResults],
  );

  const loadList = useCallback(async () => {
    if (!isLoggedIn) return;
    setListMsg('');
    try {
      const raw = await ConnectorService.PatientsBoardJSON(dateYmd);
      const parsed = parseBinding<{ items?: BoardListRow[]; error?: string }>(raw);
      if (parsed.error) {
        setListMsg(parsed.error);
        setList([]);
        return;
      }
      setList(parsed.items || []);
      onRefresh?.();
    } catch (e: any) {
      setListMsg(e?.message || tr('loadFail'));
      setList([]);
    }
  }, [dateYmd, isLoggedIn, onRefresh, tr]);

  const loadDetail = useCallback(
    async (patientRef: string) => {
      const q = patientRef.trim();
      if (!q) return;
      setDetailMsg('');
      setExpandedVersions(new Set());
      try {
        const raw = await ConnectorService.PatientBoardJSON(q);
        const parsed = parseBinding<BoardPayload>(raw);
        if (parsed.error) {
          setDetailMsg(parsed.error);
          setBoard(null);
          return;
        }
        setBoard(parsed);
      } catch (e: any) {
        setDetailMsg(e?.message || tr('loadFail'));
        setBoard(null);
      }
    },
    [tr],
  );

  const selectPatient = useCallback(
    (row: BoardListRow) => {
      if (!row.refCode) return;
      const id = displayId(row.refCode);
      setSelectedRef(row.refCode);
      void loadDetail(id);
    },
    [loadDetail],
  );

  useEffect(() => {
    setBoard(null);
    setDetailMsg('');
    setSelectedRef(null);
    setList([]);
    if (isLoggedIn) void loadList();
  }, [isLoggedIn, paired, awaitingApproval, loadList]);

  useEffect(() => {
    if (dateYmdProp == null) setInternalDateYmd(todayYmd);
  }, [todayYmd, dateYmdProp]);

  useEffect(() => {
    if (!isLoggedIn) return;
    void loadList();
  }, [refreshKey, isLoggedIn, loadList]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const tick = window.setInterval(() => void loadList(), 30_000);
    const onFocus = () => void loadList();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('focus', onFocus);
    };
  }, [isLoggedIn, loadList]);

  const toggleVersions = (rowId: string) => {
    setExpandedVersions((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  if (!isLoggedIn) {
    return <p className="muted">{tr('reason_waiting_session')}</p>;
  }

  return (
    <div className="patient-board" lang={dateInputLang}>
      {!paired && awaitingApproval ? (
        <p className="warn">{tr('connectorPending')}</p>
      ) : null}
      {!paired && !awaitingApproval ? (
        <p className="muted">{tr('notPaired')}</p>
      ) : null}

      {dateYmdProp == null ? (
        <div className="filters-row">
          <label>
            {tr('dateFrom')}
            <input
              type="date"
              lang={dateInputLang}
              value={dateYmd}
              onChange={(e) => setInternalDateYmd(e.target.value)}
            />
          </label>
          <Button type="button" onClick={() => void loadList()} title={tr('refresh')} aria-label={tr('refresh')}>
            ⟳
          </Button>
        </div>
      ) : null}

      {list.length > 0 && list.some((r) => r.testCount === undefined && r.deviceNames === undefined) ? (
        <p className="warn" role="status">{tr('boardApiStale' as MsgKey)}</p>
      ) : null}

      {listMsg ? <p className="warn">{listMsg}</p> : null}

      <div
        className="patient-board-split"
        style={{ display: 'flex', gap: 16, alignItems: 'stretch', marginTop: 8, minHeight: 320 }}
      >
        <div style={{ flex: '0 0 48%', minWidth: 0, overflow: 'auto' }}>
          {filteredList.length === 0 && !listMsg ? (
            <p className="muted">{tr('emptyBoardDay')}</p>
          ) : (
            <table className="grid fixed-cols">
              <thead>
                <tr>
                  <th>{tr('col_patient')}</th>
                  <th>{tr('patientId')}</th>
                  <th>{tr('col_testCount')}</th>
                  <th>{tr('col_devices')}</th>
                  <th>{tr('col_lastTime')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((row) => {
                  const id = row.refCode ? displayId(row.refCode) : '—';
                  const key = row.patientRefId || row.refCode || id;
                  const active = row.refCode != null && selectedRef === row.refCode;
                  return (
                    <tr
                      key={key}
                      className={`patient${active ? ' row-active' : ''}`}
                      style={active ? { background: 'var(--surface-2, rgba(127,127,127,0.12))' } : undefined}
                      onClick={() => selectPatient(row)}
                    >
                      <td title={row.fullName || ''}>{row.fullName || '—'}</td>
                      <td>{id}</td>
                      <td>{row.testCount === undefined ? '—' : row.testCount}</td>
                      <td title={(row.deviceNames || []).join(', ')}>
                        {row.deviceNames === undefined
                          ? '—'
                          : row.deviceNames.length
                            ? row.deviceNames.join(', ')
                            : '—'}
                      </td>
                      <td>{row.lastReceivedAt ? fmtLocal(row.lastReceivedAt, tz) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ flex: '1 1 52%', minWidth: 0, overflow: 'auto', borderLeft: '1px solid var(--border, #333)', paddingLeft: 12 }}>
          {!selectedRef ? (
            <p className="muted" style={{ marginTop: 8 }}>
              {tr('boardSelectPatient' as MsgKey)}
            </p>
          ) : null}
          {board?.patient ? (
            <h2 style={{ marginTop: 0 }}>
              {board.patient.fullName || '—'} · {board.patient.refCode ? displayId(board.patient.refCode) : '—'}
            </h2>
          ) : null}
          {detailMsg ? <p className="warn">{detailMsg}</p> : null}
          {selectedRef && board && !detailMsg && detailRows.length === 0 ? (
            <p className="muted">{tr('emptyBoardDay')}</p>
          ) : null}
          {detailRows.length > 0 ? (
            <table className="data-table fixed-cols">
              <thead>
                <tr>
                  <th>{tr('label')}</th>
                  <th>{tr('value')}</th>
                  <th>{tr('col_status')}</th>
                  <th>{tr('col_device')}</th>
                  <th aria-label={tr('term.history')} />
                </tr>
              </thead>
              <tbody>
                {detailRows.map((row) => {
                  const rowId = row.id || rawRowKey(row);
                  const versions = row.versions?.length ? row.versions : [];
                  const showHistory = versions.length > 1;
                  const expanded = expandedVersions.has(rowId);
                  return (
                    <Fragment key={rowId}>
                      <tr>
                        <td>{analyteLabel(row)}</td>
                        <td title={row.valueRaw}>
                          {row.valueNorm || roundLabValue(row.valueRaw || '', 1)}
                          {row.unitRaw ? ` ${row.unitRaw}` : ''}
                        </td>
                        <td>{distStateLabel(tr, row.distState)}</td>
                        <td>{deviceLabel(row)}</td>
                        <td>
                          {showHistory ? (
                            <Button
                              type="button"
                              className="icon"
                              title={tr('term.history')}
                              aria-label={tr('term.history')}
                              aria-expanded={expanded}
                              onClick={() => toggleVersions(rowId)}
                            >
                              {expanded ? '▾' : '▸'}
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                      {showHistory && expanded
                        ? versions.map((v, vi) => (
                            <tr key={`${rowId}-v-${v.id ?? vi}`} className="muted">
                              <td colSpan={5} style={{ fontSize: '0.9em', paddingLeft: 16 }}>
                                {v.isCurrent ? '● ' : '○ '}
                                {v.valueRaw}
                                {v.unitRaw ? ` ${v.unitRaw}` : ''} · {distStateLabel(tr, v.distState)} ·{' '}
                                {v.editedByDisplay || v.source || '—'} ·{' '}
                                {v.receivedAt ? fmtLocal(v.receivedAt, tz) : '—'}
                                {v.editReason ? ` — ${v.editReason}` : ''}
                              </td>
                            </tr>
                          ))
                        : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </div>
      </div>
    </div>
  );
}