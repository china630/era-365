import { useMemo, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { Lang, MsgKey } from '../i18n';
import { DialogFrame } from '../dialogs/DialogFrame';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { formatLabDisplay } from '../lib/labValueDisplay';
import {
  analyteCountFilled,
  canSendPanel,
  collectSendableRawIds,
  panelTitle,
  panelsPartial,
  panelsReadyToSend,
  sortPanels,
  type BoardAnalyteRow,
  type BoardPanel,
} from '../lib/boardPanels';

type BoardDetail = {
  patient?: { refCode?: string; fullName?: string };
  panels?: BoardPanel[];
  unordered?: BoardPanel[];
  rawResults?: unknown[];
};

type Props = {
  tr: (k: MsgKey) => string;
  lang: Lang;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  patientRef: string;
  board: BoardDetail;
  onSent: () => void;
  onOpenUnmatched?: () => void;
};

async function enqueueSendPanel(patientRef: string, body: Record<string, unknown>) {
  const svc = ConnectorService as typeof ConnectorService & {
    EnqueueSendPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
    EnqueueCorrectPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
  };
  if (!svc.EnqueueSendPanelJSON) throw new Error('EnqueueSendPanelJSON missing (regenerate bindings)');
  return svc.EnqueueSendPanelJSON(patientRef, JSON.stringify(body));
}

async function enqueueCorrect(patientRef: string, body: Record<string, unknown>) {
  const svc = ConnectorService as typeof ConnectorService & {
    EnqueueCorrectPanelJSON?: (ref: string, json: string) => Promise<{ ok?: boolean; message?: string; code?: string }>;
  };
  if (!svc.EnqueueCorrectPanelJSON) throw new Error('EnqueueCorrectPanelJSON missing');
  return svc.EnqueueCorrectPanelJSON(patientRef, JSON.stringify(body));
}

function statusBadgeKey(status: string | undefined): MsgKey {
  const map: Record<string, MsgKey> = {
    WAITING: 'board.itemStatus.waiting',
    PARTIAL: 'board.itemStatus.partial',
    READY: 'board.itemStatus.ready',
    SENT: 'board.itemStatus.sent',
    SENT_PARTIAL: 'board.itemStatus.sentPartial',
  };
  return map[String(status || '')] || ('board.itemStatus.waiting' as MsgKey);
}

function analyteLabel(a: BoardAnalyteRow, lang: Lang): string {
  if (lang === 'az' && a.labelAz) return a.labelAz;
  if (lang === 'ru' && a.labelRu) return a.labelRu;
  return a.labelEn || a.code || '—';
}

function hasConflict(a: BoardAnalyteRow): a is BoardAnalyteRow & {
  conflict: { incoming?: { rawResultId?: string } };
} {
  return Boolean(a.conflict && typeof a.conflict === 'object');
}

function valueCell(
  a: BoardAnalyteRow,
  lang: Lang,
  tr: (k: MsgKey) => string,
): { text: string; warn?: string; locked: boolean } {
  const locked = Boolean(a.labResultId);
  const labDisp = formatLabDisplay(
    { valueRaw: a.valueRaw ?? a.value ?? '', unitRaw: a.unitDisplay, decimals: null },
    lang,
    tr,
  );
  if (labDisp.warn) {
    return { text: '—', warn: tr('board.valueMissingDevice' as MsgKey), locked };
  }
  const unit = labDisp.unit ? ` ${labDisp.unit}` : '';
  return { text: `${labDisp.displayValue}${unit}`, locked };
}

export function BoardPanelDetail({ tr, lang, tz, fmtLocal, patientRef, board, onSent, onOpenUnmatched }: Props) {
  const panels = useMemo(() => sortPanels(board.panels || []), [board.panels]);
  const unordered = board.unordered || [];
  const [partialPanel, setPartialPanel] = useState<BoardPanel | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [includePartial, setIncludePartial] = useState(false);
  const [correctTarget, setCorrectTarget] = useState<{ analyte: BoardAnalyteRow; panel: BoardPanel } | null>(null);
  const [correctReason, setCorrectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const sendOne = async (panel: BoardPanel, allowPartial: boolean) => {
    const ids = collectSendableRawIds(panel);
    if (!ids.length || !panel.orderItemId) return;
    setBusy(true);
    setErr('');
    try {
      const res = await enqueueSendPanel(patientRef, {
        allowPartial,
        items: [{ labOrderItemId: panel.orderItemId, rawResultIds: ids }],
      });
      if (!res?.ok) throw new Error(res?.message || res?.code || 'send failed');
      onSent();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
      setPartialPanel(null);
    }
  };

  const sendBulk = async () => {
    const ready = panelsReadyToSend(panels);
    const partial = includePartial ? panelsPartial(panels) : [];
    const items = [...ready, ...partial]
      .map((p) => ({
        labOrderItemId: p.orderItemId,
        rawResultIds: collectSendableRawIds(p),
      }))
      .filter((it) => it.labOrderItemId && it.rawResultIds.length);
    if (!items.length) return;
    setBusy(true);
    setErr('');
    try {
      const res = await enqueueSendPanel(patientRef, { allowPartial: includePartial, items });
      if (!res?.ok) throw new Error(res?.message || res?.code || 'send failed');
      onSent();
      setBulkOpen(false);
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const submitCorrect = async () => {
    if (!correctTarget || !hasConflict(correctTarget.analyte)) return;
    const incoming = correctTarget.analyte.conflict.incoming;
    if (!incoming?.rawResultId || !correctTarget.analyte.labResultId) return;
    if (correctReason.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await enqueueCorrect(patientRef, {
        rawResultId: incoming.rawResultId,
        labResultId: correctTarget.analyte.labResultId,
        reason: correctReason.trim(),
      });
      if (!res?.ok) throw new Error(res?.message || res?.code || 'correct failed');
      setCorrectTarget(null);
      setCorrectReason('');
      onSent();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!panels.length && !unordered.length) {
    return <p className="muted">{tr('emptyBoardDay')}</p>;
  }

  return (
    <div className="board-panels">
      {err ? <p className="warn">{err}</p> : null}
      {panels.some((p) => p.itemStatus === 'READY') ? (
        <div className="row" style={{ marginBottom: 8 }}>
          <Button type="button" variant="primary" disabled={busy} onClick={() => setBulkOpen(true)}>
            {tr('board.sendAllReady' as MsgKey)}
          </Button>
        </div>
      ) : null}

      {panels.map((panel) => {
        const { filled, total } = analyteCountFilled(panel);
        const ambiguousRows = (panel.analytes || []).filter((a) => a.ambiguous);
        return (
          <section key={panel.key || panel.orderItemId || panel.serviceCode} className="board-panel-group">
            <header className="board-panel-group__head">
              <div>
                <strong>{panelTitle(panel, lang)}</strong>
                {panel.orderCreatedAt ? (
                  <span className="muted"> · {fmtLocal(panel.orderCreatedAt, tz)}</span>
                ) : null}
                {panel.isRepeat || (panel.instanceNo ?? 0) > 1 ? (
                  <span className="badge"> #{panel.instanceNo ?? 2}</span>
                ) : null}
                <span className={`badge badge--${panel.itemStatus || 'WAITING'}`}>
                  {tr(statusBadgeKey(String(panel.itemStatus)))}
                </span>
                <span className="muted">
                  {' '}
                  {filled}/{total}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busy || !canSendPanel(panel)}
                onClick={() => {
                  if (panel.itemStatus === 'PARTIAL' || panel.itemStatus === 'SENT_PARTIAL') {
                    setPartialPanel(panel);
                  } else {
                    void sendOne(panel, false);
                  }
                }}
              >
                {tr('board.sendPanel' as MsgKey)}
              </Button>
            </header>
            {ambiguousRows.length ? (
              <p className="warn">
                {tr('board.choiceRequired' as MsgKey)}
              </p>
            ) : null}
            <table className="data-table fixed-cols board-panel-table">
              <tbody>
                {(panel.analytes || []).map((a) => {
                  const cell = valueCell(a, lang, tr);
                  const correction = hasConflict(a);
                  return (
                    <tr key={a.code} className="board-panel-row">
                      <td>{analyteLabel(a, lang)}</td>
                      <td className="board-panel-row__value" title={cell.warn || cell.text}>
                        {cell.text}
                        {cell.warn ? (
                          <span className="board-panel-warn" title={cell.warn}>
                            ⚠
                          </span>
                        ) : null}
                      </td>
                      <td>{cell.locked ? '🔒' : correction ? tr('board.correction' as MsgKey) : ''}</td>
                      <td>
                        {correction ? (
                          <Button type="button" size="sm" onClick={() => setCorrectTarget({ analyte: a, panel })}>
                            {tr('board.sendCorrection' as MsgKey)}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}

      {unordered.length ? (
        <section className="board-panel-group board-panel-group--unordered">
          <header>
            <strong>{tr('board.unordered' as MsgKey)}</strong>
            <p className="muted">{tr('board.unorderedHint' as MsgKey)}</p>
            {onOpenUnmatched ? (
              <Button type="button" size="sm" variant="ghost" onClick={onOpenUnmatched}>
                {tr('board.openUnmatched' as MsgKey)}
              </Button>
            ) : null}
          </header>
        </section>
      ) : null}

      {partialPanel ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.partialConfirmTitle' as MsgKey)}
          open
          onCancel={() => setPartialPanel(null)}
          onOk={() => void sendOne(partialPanel, true)}
          okLabel={tr('board.sendPanel' as MsgKey)}
        >
          <p>
            {tr('board.partialConfirmBody' as MsgKey).replace(
              '{codes}',
              (partialPanel.missingCodes || []).join(', ') || '—',
            )}
          </p>
        </DialogFrame>
      ) : null}

      {bulkOpen ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.sendAllReady' as MsgKey)}
          open
          onCancel={() => setBulkOpen(false)}
          onOk={() => void sendBulk()}
          okLabel={tr('act.confirm' as MsgKey)}
        >
          <p>{tr('board.bulkReadyList' as MsgKey)}</p>
          <ul>
            {panelsReadyToSend(panels).map((p) => (
              <li key={p.key}>{panelTitle(p, lang)}</li>
            ))}
          </ul>
          <Checkbox
            label={tr('board.bulkIncludePartial' as MsgKey)}
            checked={includePartial}
            onCheckedChange={setIncludePartial}
          />
        </DialogFrame>
      ) : null}

      {correctTarget ? (
        <DialogFrame
          tr={tr}
          variant="compact"
          title={tr('board.correctionTitle' as MsgKey)}
          open
          onCancel={() => setCorrectTarget(null)}
          onOk={() => void submitCorrect()}
          okDisabled={correctReason.trim().length < 3 || busy}
          okLabel={tr('board.sendCorrection' as MsgKey)}
        >
          <label>
            {tr('board.correctionReason' as MsgKey)}
            <textarea rows={3} value={correctReason} onChange={(e) => setCorrectReason(e.target.value)} />
          </label>
        </DialogFrame>
      ) : null}
    </div>
  );
}