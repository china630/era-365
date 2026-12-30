/**
 * IndexedDB catalog cache (menu, tables, reasons, settings) — Stage1 F10.
 * Snapshot is scoped to one outlet so duplicate PLUs in other outlets never appear offline.
 */

import { openOfflineDb } from "@/lib/offline/offline-idb";

const STORE = "catalog";
const KEY_PREFIX = "snapshot:";

export type CatalogSnapshot = {
  version: string;
  outletId?: string;
  fetchedAt: string;
  categories: unknown[];
  tables: unknown[];
  reasons: unknown[];
  settings: Record<string, unknown>;
};

function snapshotKey(outletId: string) {
  return `${KEY_PREFIX}${outletId}`;
}

export async function saveCatalogSnapshot(outletId: string, snapshot: CatalogSnapshot): Promise<void> {
  const db = await openOfflineDb();
  const key = snapshotKey(outletId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ key, outletId, ...snapshot });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCatalogSnapshot(outletId: string): Promise<CatalogSnapshot | null> {
  const db = await openOfflineDb();
  const key = snapshotKey(outletId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => {
      const row = req.result as (CatalogSnapshot & { key?: string; outletId?: string }) | undefined;
      if (!row) {
        resolve(null);
        return;
      }
      const { key: _k, ...rest } = row;
      resolve(rest as CatalogSnapshot);
    };
    req.onerror = () => reject(req.error);
  });
}

async function resolveSelectedOutletId(): Promise<string | null> {
  try {
    const res = await fetch("/api/outlets");
    if (!res.ok) return null;
    const data = (await res.json()) as { selectedOutletId?: string };
    return typeof data.selectedOutletId === "string" && data.selectedOutletId.trim()
      ? data.selectedOutletId.trim()
      : null;
  } catch {
    return null;
  }
}

export async function refreshCatalogSnapshotFromNetwork(): Promise<CatalogSnapshot | null> {
  const outletId = await resolveSelectedOutletId();
  if (!outletId) return null;
  try {
    const res = await fetch(`/api/catalog/snapshot?outletId=${encodeURIComponent(outletId)}`);
    if (!res.ok) return loadCatalogSnapshot(outletId);
    const data = (await res.json()) as CatalogSnapshot;
    if (!data?.version) return loadCatalogSnapshot(outletId);
    await saveCatalogSnapshot(outletId, data);
    return data;
  } catch {
    return loadCatalogSnapshot(outletId);
  }
}