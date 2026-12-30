/**
 * Client-side offline queue for pay/fire actions (IndexedDB).
 * Replay via POST /api/offline/replay when back online.
 */

import { openOfflineDb } from "@/lib/offline/offline-idb";

const STORE = "actions";

export type OfflineActionKind =
  | "pay"
  | "fire"
  | "close"
  | "defer"
  | "payment";

export type OfflineAction = {
  id: string;
  kind: OfflineActionKind;
  ticketId: string;
  clientOpId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export async function enqueueOfflineAction(
  action: Omit<OfflineAction, "id" | "createdAt">,
): Promise<string> {
  const id = crypto.randomUUID();
  const row: OfflineAction = {
    ...action,
    id,
    createdAt: new Date().toISOString(),
  };
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(row);
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineActions(): Promise<OfflineAction[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as OfflineAction[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineAction(id: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}