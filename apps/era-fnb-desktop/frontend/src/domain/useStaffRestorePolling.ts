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
  const reloadGen = useRef(0);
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
      await reload({ fromPoll: true });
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
    }
  }, [api, reload]);

  useEffect(() => {
    if (!staffRestorePending(snap)) {
      setShowRestoreActions(false);
      attemptRef.current = 0;
      return;
    }

    let cancelled = false;
    const slow = window.setTimeout(() => {
      if (!cancelled) setShowRestoreActions(true);
    }, RESTORE_ACTIONS_DELAY_MS);

    const loop = async () => {
      while (!cancelled) {
        await runRestoreSync();
        if (cancelled) break;
        const next = await api.getSnapshot();
        if (!staffRestorePending(next)) break;
        const wait = nextRestorePollMs(attemptRef.current);
        attemptRef.current += 1;
        await new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), wait);
        });
      }
    };
    void loop();

    const onOnline = () => {
      attemptRef.current = 0;
      void runRestoreSync();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.clearTimeout(slow);
      window.removeEventListener("online", onOnline);
    };
  }, [api, runRestoreSync, snap.phase, snap.staffRestorePending, snap.staffName, snap.staffRole, snap.baseURL]);

  return { showRestoreActions, restoreBusy, retryRestore: runRestoreSync };
}