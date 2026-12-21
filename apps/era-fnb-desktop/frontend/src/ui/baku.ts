const BAKU = "Asia/Baku";

export function bakuClock(now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BAKU,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
}

export function bakuTimeLabel(iso: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BAKU,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}
