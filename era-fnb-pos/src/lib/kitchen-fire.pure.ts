export function desktopUsesServerKitchenFire(appVersion: string | null | undefined): boolean {
  const v = (appVersion ?? "").trim();
  if (!v) return false;
  const parts = v.split(".").map((x) => parseInt(x, 10));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return false;
  if (parts[0] > 0) return true;
  return parts[1] >= 2;
}