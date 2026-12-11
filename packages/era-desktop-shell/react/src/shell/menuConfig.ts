export type MenuItemDef = {
  id: string;
  key: string;
  accel?: string;
  shortcut?: string;
  separator?: boolean;
  disabled?: boolean;
  disabledReasonKey?: string;
  checked?: boolean;
  children?: MenuItemDef[];
};

export type TopMenuDef = {
  id: string;
  titleKey: string;
  accessKey: string;
  icon?: unknown;
  items: MenuItemDef[];
};

export function leafItems(items: MenuItemDef[]): MenuItemDef[] {
  const out: MenuItemDef[] = [];
  for (const item of items) {
    if (item.separator) continue;
    if (item.children?.length) out.push(...leafItems(item.children));
    else out.push(item);
  }
  return out;
}
