import type { Lang, MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  lang: Lang;
  search: string;
  setSearch: (v: string) => void;
  dateYmd: string;
  setDateYmd: (v: string) => void;
  onRefresh: () => void;
};

export function Toolbar({ tr, lang, search, setSearch, dateYmd, setDateYmd, onRefresh }: Props) {
  return (
    <div className="shell-toolbar desk-toolbar">
      <input
        className="shell-toolbar__input shell-toolbar__input--search search"
        type="search"
        value={search}
        placeholder={tr('searchPh')}
        onChange={(e) => setSearch(e.target.value)}
        aria-label={tr('searchPh')}
      />
      <label className="shell-toolbar__field">
        <span className="shell-toolbar__label">{tr('dateFrom')}</span>
        <input
          className="shell-toolbar__input shell-toolbar__input--date"
          type="date"
          lang={lang}
          value={dateYmd}
          onChange={(e) => setDateYmd(e.target.value)}
          aria-label={tr('dateFrom')}
        />
      </label>
      <Button type="button" className="shell-toolbar__refresh" onClick={onRefresh} title={tr('refresh')} aria-label={tr('refresh')}>
        ⟳
      </Button>
    </div>
  );
}
