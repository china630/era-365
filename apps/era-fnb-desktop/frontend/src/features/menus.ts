export type NavItem = { id: string; key: string; disabled?: boolean; disabledReasonKey?: string };

export function navFor(profile: string): NavItem[] {
  if (profile === "KDS") return [{ id: "kds", key: "tabs.kds" }];
  const items: NavItem[] = [
    { id: "hall", key: "tabs.hall" },
    { id: "checks", key: "tabs.checks" },
    { id: "payments", key: "tabs.payments" },
    { id: "kds", key: "tabs.kds" },
  ];
  if (profile === "MANAGER" || profile === "CASHIER") items.push({ id: "shift", key: "tabs.shift" });
  items.push({ id: "devices", key: "tabs.devices" });
  return items;
}
