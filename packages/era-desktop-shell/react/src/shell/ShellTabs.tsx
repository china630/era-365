export type ShellTab = { id: string; label: string; count?: number };

export function ShellTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: ShellTab[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="shell-tabs" role="tablist">
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          className="shell-tabs__tab"
          aria-selected={tab.id === active}
          aria-controls={`panel-${tab.id}`}
          tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count != null ? <span className="shell-tabs__count">{tab.count}</span> : null}
          <span className="shell-tabs__hint">{index < 9 ? `Ctrl+${index + 1}` : ""}</span>
        </button>
      ))}
    </div>
  );
}
