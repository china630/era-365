import type { MsgKey } from '../i18n';

type Banner = {
  visible: boolean;
  version?: string;
  mandatory?: boolean;
  notesAz?: string;
  notesRu?: string;
  notesEn?: string;
  status?: string;
  dot?: boolean;
};

type Props = {
  tr: (k: MsgKey) => string;
  lang: string;
  banner: Banner;
  onDismiss: () => void;
  onUpdate: () => void;
  onNotes: () => void;
};

export function UpdateBanner({ tr, lang, banner, onDismiss, onUpdate, onNotes }: Props) {
  if (!banner?.visible) return null;
  const notes =
    lang === 'ru' ? banner.notesRu : lang === 'en' ? banner.notesEn : banner.notesAz;
  return (
    <div className="update-banner" role="status">
      <span className="update-banner-ico" aria-hidden>
        ↑
      </span>
      <span className="update-banner-text">
        {tr('updateAvailable')}: v{banner.version}
        {notes ? <span className="muted"> · {notes.slice(0, 80)}</span> : null}
      </span>
      <button type="button" className="linkish" onClick={onNotes}>
        {tr('updateWhatsNew')}
      </button>
      <button type="button" onClick={onUpdate}>
        {tr('updateNow')}
      </button>
      {!banner.mandatory ? (
        <button type="button" className="icon-x" onClick={onDismiss} aria-label={tr('updateDismiss')}>
          ×
        </button>
      ) : null}
    </div>
  );
}
