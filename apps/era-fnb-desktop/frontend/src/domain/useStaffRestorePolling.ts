import { useCallback, useEffect, useRef, useState } from "react";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { nextRestorePollMs, RESTORE_ACTIONS_DELAY_MS } from "./staffRestoreLoop";
import { staffRestorePending, staffSessionReady } from "./staffSession";

type ReloadFn = (opts?: { fromPoll?: boolean }) => Promise<void>;

export function useStaffRestorePolling(
  api: DesktopApi,
  snap: Snapshot,
  reload: ReloadFn,
  onRestored: (next: Snapshot) => void | Promise<void>,
) {
  const [showRestoreActions, setShowRestoreActions] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const attemptRef = useRef(0);
  const syncInFlight = useRef(false);
  const deferredSyncRef = useRef(false);
  const reloadGen = useRef(0);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const onRestoredRef = useRef(onRestored);
  onRestoredRef.current = onRestored;

  const runRestoreSync = useCallback(async () => {
    if (syncInFlight.current) return;
    syncInFlight.current = true;
    setRestoreBusy(true);
    try {
      try {
        await api.syncStaffSession();
      } catch {
        /* transient */
      }
      const gen = ++reloadGen.current;
      await reloadRef.current({ fromPoll: true });
      if (gen !== reloadGen.current) return;
      const next = await api.getSnapshot();
      if (gen !== reloadGen.current) return;
      if (staffSessionReady(next)) {
        setShowRestoreActions(false);
        attemptRef.current = 0;
        await onRestoredRef.current(next);
      } else if (staffRestorePending(next)) {
        setShowRestoreActions(true);
      }
    } finally {
      syncInFlight.current = false;
      setRestoreBusy(false);
      if (deferredSyncRef.current) {
        deferredSyncRef.current = false;
        queueMicrotask(() => {
          void runRestoreSyncRef.current();
        });
      }
    }
  }, [api]);

  const runRestoreSyncRef = useRef(runRestoreSync);
  runRestoreSyncRef.current = runRestoreSync;

  useEffect(() => {
    if (!staffRestorePending(snap)) {
      setShowRestoreActions(false);
      attemptRef.current = 0;
      return;
    }

    let cancelled = false;
    let waitTimer: ReturnType<typeof setTimeout> | undefined;

    const slow = window.setTimeout(() => {
      if (!cancelled) setShowRestoreActions(true);
    }, RESTORE_ACTIONS_DELAY_MS);

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        waitTimer = window.setTimeout(() => {
          waitTimer = undefined;
          resolve();
        }, ms);
      });

    const loop = async () => {
      while (!cancelled) {
        await runRestoreSyncRef.current();
        if (cancelled) break;
        const next = await api.getSnapshot();
        if (cancelled) break;
        if (!staffRestorePending(next)) break;
        const wait = nextRestorePollMs(attemptRef.current);
        attemptRef.current += 1;
        await sleep(wait);
      }
    };
    void loop();

    const onOnline = () => {
      if (cancelled) return;
      attemptRef.current = 0;
      if (syncInFlight.current) deferredSyncRef.current = true;
      else void runRestoreSyncRef.current();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      deferredSyncRef.current = false;
      reloadGen.current += 1;
      window.clearTimeout(slow);
      if (waitTimer !== undefined) window.clearTimeout(waitTimer);
      window.removeEventListener("online", onOnline);
    };
  }, [api, snap.phase, snap.staffRestorePending, snap.staffName, snap.staffRole, snap.baseURL]);

  return { showRestoreActions, restoreBusy, retryRestore: runRestoreSync };
}