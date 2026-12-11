/**
 * Pure rules for the unified HK / service task engine (ADR D7).
 * Photo bytes never enter these helpers — only @era/storage object keys.
 */

export const SERVICE_TASK_TYPES = ["HOUSEKEEPING", "MAINTENANCE", "GUEST_SERVICE", "INSPECTION"] as const;
export const SERVICE_TASK_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
export const SERVICE_TASK_STATUSES = ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

export type ServiceTaskType = (typeof SERVICE_TASK_TYPES)[number];
export type ServiceTaskPriority = (typeof SERVICE_TASK_PRIORITIES)[number];
export type ServiceTaskStatus = (typeof SERVICE_TASK_STATUSES)[number];

export type ChecklistItem = { id: string; label: string; required: boolean };

const ITEM_ID = /^[A-Za-z0-9_-]{1,40}$/;
const PHOTO_KEY =
  /^attachments\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpe?g|png|webp)$/i;

export function parseChecklistItems(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ChecklistItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const id = String((row as { id?: unknown }).id ?? "").trim();
    const label = String((row as { label?: unknown }).label ?? "").trim();
    const required = Boolean((row as { required?: unknown }).required);
    if (!ITEM_ID.test(id) || !label || label.length > 200) continue;
    items.push({ id, label, required });
  }
  return items;
}

export function parseChecklistState(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (ITEM_ID.test(key)) out[key] = value === true;
  }
  return out;
}

export function parsePhotoKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((key): key is string => typeof key === "string");
}

/** Item ids that are required and still unchecked. */
export function missingRequiredItems(items: ChecklistItem[], state: Record<string, boolean>): string[] {
  return items.filter((item) => item.required && state[item.id] !== true).map((item) => item.id);
}

export function checklistProgress(items: ChecklistItem[], state: Record<string, boolean>): { done: number; total: number } {
  const total = items.length;
  const done = items.filter((item) => state[item.id] === true).length;
  return { done, total };
}

/**
 * Accept only a tenant-scoped @era/storage key produced by uploadSatelliteAttachment.
 * Rejects data URLs, path traversal, and anything that could be raw bytes.
 */
export function isStoragePhotoKey(key: string, organizationId: string): boolean {
  if (typeof key !== "string") return false;
  const trimmed = key.trim();
  if (trimmed !== key || trimmed.length < 20 || trimmed.length > 180) return false;
  if (/\s/.test(trimmed) || trimmed.includes("..") || trimmed.includes("\\")) return false;
  if (/^data:/i.test(trimmed) || /base64/i.test(trimmed)) return false;
  const match = PHOTO_KEY.exec(trimmed);
  if (!match) return false;
  return match[1].toLowerCase() === organizationId.toLowerCase();
}

export function mapHkStatusToUnified(status: string): ServiceTaskStatus {
  if (status === "IN_PROGRESS") return "IN_PROGRESS";
  if (status === "DONE") return "COMPLETED";
  return "OPEN";
}

export function mapUnifiedToHk(status: ServiceTaskStatus): "PENDING" | "IN_PROGRESS" | "DONE" {
  if (status === "OPEN") return "PENDING";
  if (status === "IN_PROGRESS") return "IN_PROGRESS";
  return "DONE";
}

export function mapWoStatusToUnified(status: string): ServiceTaskStatus {
  if (status === "IN_PROGRESS") return "IN_PROGRESS";
  if (status === "DONE") return "COMPLETED";
  if (status === "CANCELLED") return "CANCELLED";
  return "OPEN";
}

export function mapUnifiedToWo(status: ServiceTaskStatus): "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED" {
  if (status === "IN_PROGRESS") return "IN_PROGRESS";
  if (status === "COMPLETED") return "DONE";
  if (status === "CANCELLED") return "CANCELLED";
  return "OPEN";
}

export function computeSlaBreached(input: {
  status: ServiceTaskStatus;
  dueAt: Date | null;
  completedAt: Date | null;
  now?: Date;
}): boolean {
  if (!input.dueAt || input.status === "CANCELLED") return false;
  const end =
    input.status === "COMPLETED" && input.completedAt ? input.completedAt : (input.now ?? new Date());
  return end.getTime() > input.dueAt.getTime();
}

export function dueAtFromSla(slaMinutes: number | null | undefined, from: Date): Date | null {
  if (slaMinutes == null || !Number.isFinite(slaMinutes) || slaMinutes <= 0) return null;
  return new Date(from.getTime() + Math.floor(slaMinutes) * 60_000);
}
