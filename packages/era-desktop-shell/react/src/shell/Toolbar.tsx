export type ToolbarItem = { id: string; label: string; shortcut?: string; disabled?: boolean; reason?: string; onClick: () => void };

export function Toolbar({ items }: { items: ToolbarItem[] }) {
  return (
    <div className="shell-toolbar">
      {items.map((item) => (
        <button key={item.id} type="button" className="shell-toolbar__btn" disabled={item.disabled} title={item.reason ?? item.shortcut} onClick={item.onClick}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
