import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { MsgKey } from '../i18n';
import { DialogFrame } from '../dialogs/DialogFrame';
import { humanDeviceLabel } from '../lib/deviceLabels';
import { unmatchedActionError } from '../lib/unmatchedAction';
import { formatUnmatchedReason } from '../lib/unmatchedReason';
import { useAction } from '../lib/useAction';
import { useToast } from '../ui/Toast';
import type { CsvTable } from '../lib/exportVisibleCsv';
import { matchesSampleFocus } from '../lib/sampleFocus';
import { Button } from '../ui/Button';
import { SampleFocusBar } from '../ui/SampleFocusBar';
import { Checkbox } from '../ui/Checkbox';
import { patientidPreview } from '../lib/patientIdPreview';
import { unmatchedTestsFraction } from '../lib/unmatchedTests';
import { SortHeader } from '../lib/SortHeader';
import { cycleSort, loadSort, saveSort, sortRows, type SortState } from '../lib/tableSort';
import { UnmatchedActionsCell } from './UnmatchedActionsCell';
import { receivedInBoardWindow } from '../lib/boardDateWindow';
import { PatientRefCell } from '../ui/PatientRefCell';

export { unmatchedTestsFraction } from '../lib/unmatchedTests';

function unmatchedDeviceLabel(raw: string | undefined | null, tr: (k: MsgKey) => string): string {
  const s = String(raw || '').trim();
  if (!s) return tr('unknownDevice');
  const human = humanDeviceLabel(s);
  return human === '—' ? tr('unknownDevice') : human;
}

type Props = {
  rows: any[];
  tr: (k: MsgKey) => string;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  onRefresh: () => Promise<void>;
  setRows: (fn: (r: any[]) => any[]) => void;
  onLinkOrder?: (patientRaw: string, packetId: string) => void;
  onAssignCode?: (row: any) => void;
  onOpenBoard?: () => void;
  searchQ?: string;
  onCsvProvider?: (fn: (() => CsvTable | null) | null) => void;
  sampleFocus?: string | null;
  onFocusSample?: (sampleId: string) => void;
  onClearSample?: () => void;
  dateYmd?: string;
  todayYmd?: string;
};

const CLOSE_REASONS = ['qc', 'repeat', 'wrong_sample', 'other'] as const;

export function UnmatchedScreen({
  rows,
  tr,
  tz,
  fmtLocal,
  onRefresh,
  setRows,
  onLinkOrder,
  onAssignCode,
  onOpenBoard,
  searchQ,
  onCsvProvider,
  sampleFocus = null,
  onFocusSample,
  onClearSample,
  dateYmd = '',
  todayYmd = '',
}: Props) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [tab, setTab] = useState<'open' | 'archive'>('open');
  const [archiveRows, setArchiveRows] = useState<any[]>([]);
  const [archiveQ, setArchiveQ] = useState('');
  const [archiveAuto, setArchiveAuto] = useState(false);
  const [assignModal, setAssignModal] = useState<{ itemId: string; initial: string } | null>(null);
  const [assignPid, setAssignPid] = useState('');
  const [closeModal, setCloseModal] = useState<any | null>(null);
  const [closeReason, setCloseReason] = useState<(typeof CLOSE_REASONS)[number]>('wrong_sample');
  const [closeComment, setCloseComment] = useState('');

  const closeOtherNeedsComment =
    closeReason === 'other' && !closeComment.trim();

  const loadArchive = useCallback(async () => {
    const page = await ConnectorService.ListArchive(archiveQ, archiveAuto);
    setArchiveRows(page?.items ?? []);
  }, [archiveQ, archiveAuto]);

  useEffect(() => {
    if (tab === 'archive') void loadArchive();
  }, [tab, loadArchive]);

  const [sort, setSort] = useState<SortState>(() => loadSort('unmatched', { key: 'receivedAt', dir: 'desc' }));
  const onSort = (col: string) => {
    const next = cycleSort(sort, col);
    const stored = next ?? { key: 'receivedAt', dir: 'desc' };
    setSort(stored);
    saveSort('unmatched', stored);
  };
  const visibleOpen = useMemo(() => {
    const needle = searchQ?.trim().toLowerCase();
    const bySample = rows.filter((u) => matchesSampleFocus(u.sampleKey, sampleFocus));
    const byDate = bySample.filter((u) => {
      if (sampleFocus || !dateYmd) return true;
      return receivedInBoardWindow(u.receivedAt, dateYmd, todayYmd || dateYmd, tz);
    });
    const filtered = !needle
      ? byDate
      : byDate.filter((u) => {
          const hay = `${u.device || ''} ${u.patientRaw || ''} ${u.pidCurrent || ''} ${u.reason || ''} ${u.sampleKey || ''}`.toLowerCase();
          return hay.includes(needle);
        });
    return sortRows(filtered, sort, (u, key) => {
      if (key === 'device') return u.device || '';
      if (key === 'reason') return u.reason || '';
      if (key === 'patient') return u.pidCurrent || u.patientRaw || '';
      if (key === 'tests') return u.count ?? 0;
      return u.receivedAt || '';
    });
  }, [rows, searchQ, sort, sampleFocus, dateYmd, todayYmd, tz]);

  const visibleArchive = useMemo(() => {
    const needle = (archiveQ || searchQ || '').trim().toLowerCase();
    if (!needle) return archiveRows;
    return archiveRows.filter((u) => {
      const hay = `${u.device || ''} ${u.patientRaw || ''} ${u.pidCurrent || ''} ${u.reason || ''}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [archiveRows, archiveQ, searchQ]);

  useEffect(() => {
    if (!onCsvProvider) return;
    onCsvProvider(() => {
      const src = tab === 'archive' ? visibleArchive : visibleOpen;
      if (!src.length) return null;
      return {
        filename: tab === 'archive' ? 'lis-unmatched-archive.csv' : 'lis-unmatched-open.csv',
        headers: [tr('col_date'), tr('col_device'), tr('col_reason'), tr('col_id'), tr('col_tests')],
        rows: src.map((u) => [
          u.receivedAt ? fmtLocal(u.receivedAt, tz) : '',
          unmatchedDeviceLabel(u.device, tr),
          formatUnmatchedReason(u.reason, u.rawName, tr),
          u.pidCurrent || u.patientRaw || '',
          String(u.count ?? ''),
        ]),
      };
    });
    return () => onCsvProvider(null);
  }, [onCsvProvider, tab, visibleArchive, visibleOpen, tr, fmtLocal, tz]);

  const pidPreview = useMemo(() => patientidPreview(assignPid), [assignPid]);

  const showAssign = (u: any) => {
    const id = u.itemId || u.packetId;
    setAssignModal({ itemId: id, initial: u.patientRaw || '' });
    setAssignPid(u.pidCurrent || u.patientRaw || '');
  };

  return (
    <section className="flat-panel">
      <div className="row">
        <Button variant={tab === 'open' ? 'primary' : 'secondary'} onClick={() => setTab('open')}>{tr('unmatched.tabOpen')}</Button>
        <Button variant={tab === 'archive' ? 'primary' : 'secondary'} onClick={() => setTab('archive')}>{tr('archive.title')}</Button>
      </div>
      <SampleFocusBar
        sampleId={sampleFocus}
        tr={tr}
        onOpenCard={() => { if (sampleFocus) onFocusSample?.(sampleFocus); }}
        onClear={() => onClearSample?.()}
      />

      {tab === 'open' ? (
        <>
        <p className="unmatched-explain">
          {tr('unmatched.explain' as MsgKey)}{' '}
          <strong>{tr('unmatched.openCount' as MsgKey).replace('{count}', String(visibleOpen.length))}</strong>
        </p>
        {dateYmd ? (
          <p className="muted" style={{ margin: '4px 0 8px', fontSize: 12 }}>
            {tr('unmatched.dateFiltered' as MsgKey)
              .replace('{from}', dateYmd)
              .replace(
                '{through}',
                todayYmd && dateYmd < todayYmd ? tr('unmatched.dateThroughToday' as MsgKey) : '',
              )}
          </p>
        ) : null}
        <table className="grid unmatched-table">
          <thead>
            <tr>
              <SortHeader label={tr('col_date')} col="receivedAt" sort={sort} onSort={onSort} />
              <SortHeader label={tr('col_device')} col="device" sort={sort} onSort={onSort} />
              <SortHeader label={tr('col_reason')} col="reason" sort={sort} onSort={onSort} />
              <SortHeader label={tr('col_id')} col="patient" sort={sort} onSort={onSort} />
              <SortHeader label={tr('col_tests')} col="tests" sort={sort} onSort={onSort} />
              <th className="unmatched-actions-col">{tr('col_actions')}</th>
            </tr>
          </thead>
          <tbody>
            {visibleOpen.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--era-muted)' }}>
                  {tr('unmatched.emptyOpen' as MsgKey)}
                </td>
              </tr>
            ) : null}
            {visibleOpen.map((u) => (
              <tr key={`${u.itemId || u.packetId}-${u.rawName || ''}`} className={u.highlighted ? 'row-highlight' : ''}>
                <td>{fmtLocal(u.receivedAt, tz)}</td>
                <td>{unmatchedDeviceLabel(u.device, tr)}</td>
                <td className="unmatched-reason">
                  {formatUnmatchedReason(u.reason, u.rawName, tr)}
                  {u.autoArchived ? <span className="tag-auto-archived">{tr('unmatched.autoClosed')}</span> : null}
                </td>
                <td>
                  <PatientRefCell
                    tr={tr}
                    sampleKey={u.sampleKey}
                    patientRaw={u.patientRaw}
                    pidCurrent={u.pidCurrent}
                    onFocusSample={onFocusSample}
                  />
                </td>
                <td title={tr('unmatched.testsHint' as MsgKey)}>{unmatchedTestsFraction(u)}</td>
                <td className="unmatched-actions-col">
                  <UnmatchedActionsCell
                    u={u}
                    tr={tr}
                    busy={busy}
                    onAssign={() => showAssign(u)}
                    onAssignCode={onAssignCode ? () => onAssignCode(u) : undefined}
                    onOpenBoard={onOpenBoard}
                    onRecall={() => void run(async () => {
                      const res = await ConnectorService.Unbind(u.itemId || u.packetId);
                      const errText = unmatchedActionError(res, tr);
                      if (errText) throw new Error(errText);
                      await onRefresh();
                    }, { success: tr('toast.recalled') })}
                    onClose={() => { setCloseModal(u); setCloseReason('wrong_sample'); setCloseComment(''); }}
                    onLinkOrder={
                      onLinkOrder && u.patientRaw
                        ? () => onLinkOrder(u.patientRaw, u.packetId)
                        : undefined
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      ) : (
        <>
          <div className="row">
            <input value={archiveQ} onChange={(e) => setArchiveQ(e.target.value)} placeholder={tr('archive.searchPh')} />
            <Checkbox label={tr('archive.filterAuto')} checked={archiveAuto} onCheckedChange={setArchiveAuto} />
            <Button onClick={() => void loadArchive()}>{tr('refresh')}</Button>
          </div>
          <table className="grid">
            <thead>
              <tr>
                <th>{tr('col_date')}</th>
                <th>{tr('col_device')}</th>
                <th>{tr('col_reason')}</th>
                <th>{tr('col_id')}</th>
                <th>{tr('col_actions')}</th>
              </tr>
            </thead>
            <tbody>
              {archiveRows.length === 0 ? (
                <tr><td colSpan={5}>{tr('archive.empty')}</td></tr>
              ) : visibleArchive.map((u) => (
                <tr key={u.itemId || u.packetId}>
                  <td>{fmtLocal(u.receivedAt, tz)}</td>
                  <td>{unmatchedDeviceLabel(u.device, tr)}</td>
                  <td>
                    {(() => {
                      const raw = String(u.closeReason || u.reason || '');
                      if (raw === 'moved_to_board') return tr('unmatched.movedToBoard' as MsgKey);
                      const key = (
                        raw === 'wrong_sample' ? 'closeReason.wrongSample'
                          : raw === 'qc' ? 'closeReason.qc'
                            : raw === 'repeat' ? 'closeReason.repeat'
                              : raw === 'other' ? 'closeReason.other'
                                : raw === 'checkout' ? 'closeReason.checkout'
                                  : ''
                      ) as MsgKey | '';
                      const label = key ? tr(key) : (raw || '—');
                      return `${label}${u.autoArchived ? ` (${tr('unmatched.autoClosed')})` : ''}`;
                    })()}
                  </td>
                  <td>{u.patientRaw || '—'}</td>
                  <td>
                    <Button size="sm" onClick={() => void run(async () => {
                      const res = await ConnectorService.RestoreUnmatched(u.itemId || u.packetId);
                      const errText = unmatchedActionError(res, tr);
                      if (errText) throw new Error(errText);
                      await loadArchive();
                      await onRefresh();
                    }, { success: tr('toast.restored') })} disabled={busy}>{tr('btn.restore')}</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {assignModal ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('unmatched.assignTitle')}
          open
          onCancel={() => setAssignModal(null)}
          onOk={() => void run(async () => {
            const res = await ConnectorService.AssignID(assignModal.itemId, assignPid);
            const errText = unmatchedActionError(res, tr);
            if (errText) throw new Error(errText);
            if (res.code === 'sent') toast.success(tr('toast.sent'));
            else if (res.code === 'stored') toast.success(tr('toast.stored'));
            setAssignModal(null);
            await onRefresh();
          }, { success: tr('toast.sent') })}
          okDisabled={!pidPreview?.ok || busy}
          okLabel={tr('unmatched.continue')}
        >
          <label>
            {tr('unmatched.idPh')}
            <input value={assignPid} onChange={(e) => setAssignPid(e.target.value)} autoFocus />
          </label>
          {pidPreview ? (
            <p className="muted">
              {tr('idDisplay')}: {pidPreview.display} · {tr('idCanon')}: {pidPreview.canon}
            </p>
          ) : null}
        </DialogFrame>
      ) : null}

      {closeModal ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('unmatched.closeTitle')}
          open
          onCancel={() => setCloseModal(null)}
          onOk={() => void run(async () => {
            const id = closeModal.itemId || closeModal.packetId;
            const res = await ConnectorService.CloseUnmatched(id, closeReason, closeComment);
            const errText = unmatchedActionError(res, tr);
            if (errText) throw new Error(errText);
            setCloseModal(null);
            await onRefresh();
          }, { success: tr('toast.closed') })}
          okDisabled={busy || closeOtherNeedsComment}
          okLabel={tr('btn.close')}
        >
          <label>
            {tr('unmatched.reasonLabel' as MsgKey)}
            <select
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value as (typeof CLOSE_REASONS)[number])}
            >
              {CLOSE_REASONS.map((r) => {
                const k = (r === 'wrong_sample' ? 'closeReason.wrongSample' : `closeReason.${r}`) as MsgKey;
                return (
                  <option key={r} value={r}>
                    {tr(k)}
                  </option>
                );
              })}
            </select>
          </label>
          <label>
            {tr('unmatched.commentLabel' as MsgKey)}
            <textarea value={closeComment} onChange={(e) => setCloseComment(e.target.value)} rows={3} />
          </label>
          {closeOtherNeedsComment ? <p className="muted">{tr('closeReason.otherRequired')}</p> : null}
        </DialogFrame>
      ) : null}
    </section>
  );
}