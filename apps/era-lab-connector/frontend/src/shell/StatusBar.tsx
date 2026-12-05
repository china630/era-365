import type { MsgKey } from '../i18n';

export type DeviceDot = { name: string; ok: 'ok' | 'stale' | 'error'; lastAt?: string };

type Props = {
  tr: (k: MsgKey) => string;
  receiveState: 'active' | 'paused' | 'busy' | 'offline';
  devices: DeviceDot[];
  eraState: 'connected' | 'offline' | 'pending' | 'unpaired' | 'serverError';
  eraHint?: string;
  queueN: number;
  queueError?: boolean;
  attentionN: number;
  techMode: boolean;
  userName?: string;
  sessionLeft?: string;
  version: string;
  updateDot?: boolean;
  onClickZone: (z: string) => void;
};

export function StatusBar({
  tr,
  receiveState,
  devices,
  eraState,
  eraHint,
  queueN,
  queueError,
  attentionN,
  techMode,
  userName,
  sessionLeft,
  version,
  updateDot,
  onClickZone,
}: Props) {
  const receiveLabel =
    receiveState === 'paused'
      ? tr('chip_paused')
      : receiveState === 'offline'
        ? tr('chip_offline')
        : receiveState === 'busy'
          ? tr('sb.portBusy' as MsgKey)
          : tr('chip_active');

  const eraKey =
    eraState === 'connected'
      ? ('era.connected' as MsgKey)
      : eraState === 'pending'
        ? ('era.pending' as MsgKey)
        : eraState === 'unpaired'
          ? ('era.unpaired' as MsgKey)
          : eraState === 'serverError'
            ? ('era.serverError' as MsgKey)
            : ('era.offline' as MsgKey);

  return (
    <footer className="shell-statusbar" role="contentinfo">
      <button type="button" className="shell-statusbar__zone" title={receiveLabel} onClick={() => onClickZone('receive')}>
        <i className={`shell-statusbar__dot shell-statusbar__dot--${receiveState === 'active' ? 'ok' : receiveState === 'paused' ? 'stale' : 'error'}`} />
        {receiveLabel}
      </button>
      <button type="button" className="shell-statusbar__zone" title={tr('sb.devices' as MsgKey)} onClick={() => onClickZone('devices')}>
        {devices.length === 0 ? (
          <span className="muted">—</span>
        ) : (
          devices.map((d) => (
            <span key={d.name} title={`${d.name}${d.lastAt ? ` · ${d.lastAt}` : ''}`}>
              <i className={`shell-statusbar__dot shell-statusbar__dot--${d.ok}`} />
            </span>
          ))
        )}
      </button>
      <button type="button" className="shell-statusbar__zone" title={eraHint || tr(eraKey)} onClick={() => onClickZone('era')}>
        ERA · {tr(eraKey)}
      </button>
      <button
        type="button"
        className={`shell-statusbar__zone${queueError ? ' is-warn' : ''}`}
        title={tr('sb.queue' as MsgKey)}
        onClick={() => onClickZone('queue')}
      >
        {tr('sb.queue' as MsgKey)} {queueN}
      </button>
      <button type="button" className="shell-statusbar__zone" title={tr('term.attention')} onClick={() => onClickZone('attention')}>
        {tr('term.attention')} {attentionN}
      </button>
      {techMode ? (
        <span className="shell-statusbar__badge">{tr('techMode' as MsgKey)}</span>
      ) : null}
      {userName ? (
        <span className="shell-statusbar__zone" title={sessionLeft || ''}>
          {userName}
          {sessionLeft ? ` · ${sessionLeft}` : ''}
        </span>
      ) : null}
      <button type="button" className="shell-statusbar__zone" onClick={() => onClickZone('version')} title={tr('menu.help.about' as MsgKey)}>
        v{version}
        {updateDot ? <i className="shell-statusbar__update-dot" /> : null}
      </button>
    </footer>
  );
}
