import { useEffect, useId, useRef, useState } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Row = {
  itemId?: string;
  packetId?: string;
  patientRaw?: string;
  pidCurrent?: string;
  reason?: string;
  deliveredEra?: boolean;
};

type Props = {
  u: Row;
  tr: (k: MsgKey) => string;
  busy: boolean;
  onAssign: () => void;
  onRecall: () => void;
  onClose: () => void;
  onLinkOrder?: () => void;
};

export function UnmatchedActionsCell({
  u,
  tr,
  busy,
  onAssign,
  onRecall,
  onClose,
  onLinkOrder,
}: Props) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const needsId =
    !u.patientRaw || u.reason === 'no_id' || u.reason === 'bad_id' || u.reason === 'bad_format';
  const primaryLabel = needsId ? tr('btn.enterId') : tr('btn.rebind');
  const canRecall = Boolean((u.pidCurrent || u.patientRaw) && !u.deliveredEra);
  const canLink = Boolean(u.patientRaw && onLinkOrder);

  return (
    <div className="unmatched-actions" ref={wrapRef}>
      <Button
        size="sm"
        variant="primary"
        disabled={!!u.deliveredEra || busy}
        title={u.deliveredEra ? tr('unmatched.deliveredHint') : undefined}
        onClick={onAssign}
      >
        {primaryLabel}
      </Button>
      <div className="unmatched-actions-menu">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          disabled={busy}
          onClick={() => setOpen((v) => !v)}
        >
          ⋯
        </Button>
        {open ? (
          <div id={menuId} className="unmatched-actions-popup" role="menu">
            {canRecall ? (
              <Button
                type="button"
                role="menuitem"
                variant="ghost"
                size="sm"
                className="unmatched-menu-item"
                disabled={busy}
                onClick={() => { setOpen(false); onRecall(); }}
              >
                {tr('act.recall')}
              </Button>
            ) : null}
            {canLink ? (
              <Button
                type="button"
                role="menuitem"
                variant="ghost"
                size="sm"
                className="unmatched-menu-item"
                onClick={() => { setOpen(false); onLinkOrder?.(); }}
              >
                {tr('linkToOrder')}
              </Button>
            ) : null}
            <Button
              type="button"
              role="menuitem"
              variant="danger"
              size="sm"
              className="unmatched-menu-item"
              onClick={() => { setOpen(false); onClose(); }}
            >
              {tr('unmatched.closeRowMenu' as MsgKey)}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}