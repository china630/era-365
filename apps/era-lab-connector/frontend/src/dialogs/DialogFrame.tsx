import type { ReactNode } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';
import '../shell/shell.css';

export type DialogFrameProps = {
  tr: (k: MsgKey) => string;
  title: string;
  open: boolean;
  children: ReactNode;
  onOk?: () => void;
  onCancel?: () => void;
  onApply?: () => void;
  okLabel?: string;
  cancelLabel?: string;
  applyLabel?: string;
  okDisabled?: boolean;
  applyDisabled?: boolean;
};

export function DialogFrame({
  tr,
  title,
  open,
  children,
  onOk,
  onCancel,
  onApply,
  okLabel,
  cancelLabel,
  applyLabel,
  okDisabled,
  applyDisabled,
}: DialogFrameProps) {
  if (!open) return null;

  const ok = okLabel ?? tr('dlg.ok' as MsgKey);
  const cancel = cancelLabel ?? tr('dlg.cancel' as MsgKey);
  const apply = applyLabel ?? tr('dlg.apply' as MsgKey);

  return (
    <div
      className="shell-dialog-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="shell-dialog" role="dialog" aria-modal="true" aria-labelledby="shell-dialog-title">
        <h2 id="shell-dialog-title" className="shell-dialog__title">
          {title}
        </h2>
        <div className="shell-dialog__body">{children}</div>
        <div className="shell-dialog__footer">
          {onCancel ? (
            <Button type="button" variant="secondary" onClick={() => onCancel()}>
              {cancel}
            </Button>
          ) : null}
          {onApply ? (
            <Button type="button" variant="secondary" disabled={applyDisabled} onClick={() => onApply()}>
              {apply}
            </Button>
          ) : null}
          {onOk ? (
            <Button type="button" variant="primary" disabled={okDisabled} onClick={() => onOk()}>
              {ok}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}