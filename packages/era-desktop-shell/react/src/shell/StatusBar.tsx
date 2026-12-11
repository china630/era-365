export type StatusItem = {
  id: string;
  label: string;
  tone: "ok" | "warn" | "bad" | "idle";
  title: string;
  onClick?: () => void;
};

export function StatusBar({ items }: { items: StatusItem[] }) {
  return (
    <footer className="shell-statusbar" role="status">
      {items.map((item) => (
        <button key={item.id} type="button" className="shell-statusbar__item" title={item.title} onClick={item.onClick}>
          <span className={`shell-status-dot shell-status-dot--${item.tone}`} />
          <span>{item.label}</span>
        </button>
      ))}
    </footer>
  );
}

export function VersionBanner({ kind, text }: { kind: "client" | "server"; text: string }) {
  return (
    <div className="shell-version-banner" role="status">
      {text}
      <span className="shell-version-banner__kind">{kind}</span>
    </div>
  );
}
