"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { showApiError, showSuccess } from "@era/satellite-kit/ui";
import type { ManagerOperationType } from "@/lib/manager-operation-types";
import { operationAlwaysNeedsManagerPin } from "@/lib/manager-operation-types";
import {
  createManagerRequest,
  decideManagerRequest,
  fetchManagerRequests,
  type ManagerConfirmation,
} from "@/lib/api/manager-requests";
import { FnbApiError } from "@/lib/api/client";
import ManagerApprovalChoiceModal from "@/components/new-mode/ManagerApprovalChoiceModal";
import ManagerPinModal, { type ManagerPinSubmit } from "@/components/new-mode/ManagerPinModal";
import {
  findPendingRequestMatch,
  type ManagerRequestRowLike,
} from "@/lib/new-mode/manager-approval-pending";
import {
  apiErrorCode,
  isManagerConfirmationRequiredError,
  rethrowManagerPinError,
} from "@/lib/new-mode/manager-pin-client";
import { managerRequestApprovalErrorMessage } from "@/lib/new-mode/manager-request-client-errors";

export type ManagerApprovalRun = {
  operationType: ManagerOperationType;
  operationLabel: string;
  ticketId: string;
  queueParams: Record<string, unknown>;
  reason?: string;
  /** Employee has permission for this op (may still need manager PIN for IKRAM/Zayi). */
  hasPermission: boolean;
  execute: (confirmation?: ManagerConfirmation) => Promise<void>;
  onSuccess?: () => void;
  onQueued?: () => void;
};

type Ctx = {
  runProtected: (run: ManagerApprovalRun) => Promise<void>;
};

const ManagerApprovalContext = createContext<Ctx | null>(null);

export function useManagerApproval(): Ctx {
  const ctx = useContext(ManagerApprovalContext);
  if (!ctx) {
    throw new Error("useManagerApproval requires ManagerApprovalProvider");
  }
  return ctx;
}

function confirmationFromSubmit(value: ManagerPinSubmit): ManagerConfirmation {
  if (typeof value === "string") {
    return { login: "", pin: value };
  }
  return { login: value.login, pin: value.pin };
}

function isCompleteConfirmation(c: ManagerConfirmation): boolean {
  return c.login.trim().length > 0 && c.pin.trim().length >= 4;
}

export function ManagerApprovalProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("newMode.approval");
  const tc = useTranslations("common");

  const showManagerApprovalError = useCallback(
    (err: unknown) => {
      const body = err instanceof FnbApiError ? err.body : {};
      const localized = managerRequestApprovalErrorMessage(apiErrorCode(err), t);
      if (localized) {
        showApiError({ ...(typeof body === "object" && body ? body : {}), error: localized });
        return;
      }
      showApiError(body, tc("failed"));
    },
    [t, tc],
  );

  const [choiceOpen, setChoiceOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pinRequireLogin, setPinRequireLogin] = useState(true);
  const activeRef = useRef<ManagerApprovalRun | null>(null);

  const pendingCacheRef = useRef<ManagerRequestRowLike[]>([]);

  const loadPending = useCallback(async () => {
    try {
      const { data } = await fetchManagerRequests({ tab: "pending" });
      pendingCacheRef.current = (data.requests as ManagerRequestRowLike[]) ?? [];
    } catch {
      pendingCacheRef.current = [];
    }
    return pendingCacheRef.current;
  }, []);

  const closeAll = useCallback(() => {
    setChoiceOpen(false);
    setPinOpen(false);
    activeRef.current = null;
  }, []);

  const executeWithConfirmation = useCallback(
    async (run: ManagerApprovalRun, confirmation?: ManagerConfirmation) => {
      setBusy(true);
      try {
        const pending = await loadPending();
        const match = findPendingRequestMatch(pending, {
          ticketId: run.ticketId,
          operationType: run.operationType,
          params: run.queueParams,
        });
        if (match && confirmation && isCompleteConfirmation(confirmation)) {
          await decideManagerRequest(match.id, {
            approve: true,
            managerConfirmation: confirmation,
          });
          showSuccess(tc("success"));
          run.onSuccess?.();
          closeAll();
          return;
        }
        await run.execute(confirmation);
        run.onSuccess?.();
        closeAll();
      } catch (err) {
        if (isManagerConfirmationRequiredError(err)) {
          setChoiceOpen(true);
          return;
        }
        const code = apiErrorCode(err);
        if (code === "MANAGER_PIN_REQUIRED") {
          setPinRequireLogin(true);
          setPinOpen(true);
          return;
        }
        if (code === "INVALID_MANAGER_PIN" || code === "PIN_LOCKED") {
          rethrowManagerPinError(err);
        }
        showManagerApprovalError(err);
      } finally {
        setBusy(false);
      }
    },
    [closeAll, loadPending, showManagerApprovalError],
  );

  const runProtected = useCallback(
    async (run: ManagerApprovalRun) => {
      activeRef.current = run;
      const needsPinAlways = operationAlwaysNeedsManagerPin(run.operationType);
      if (!run.hasPermission) {
        setChoiceOpen(true);
        return;
      }
      if (needsPinAlways) {
        try {
          await run.execute();
          run.onSuccess?.();
          activeRef.current = null;
        } catch (err) {
          const code = apiErrorCode(err);
          if (code === "MANAGER_PIN_REQUIRED" || code === "MANAGER_CONFIRMATION_REQUIRED") {
            activeRef.current = run;
            setPinRequireLogin(true);
            setPinOpen(true);
            return;
          }
          if (code === "INVALID_MANAGER_PIN" || code === "PIN_LOCKED") {
            activeRef.current = run;
            setPinRequireLogin(true);
            setPinOpen(true);
            throw err;
          }
          showManagerApprovalError(err);
          activeRef.current = null;
        }
        return;
      }
      await executeWithConfirmation(run);
    },
    [executeWithConfirmation, showManagerApprovalError],
  );

  const onSendToManager = useCallback(async () => {
    const run = activeRef.current;
    if (!run) return;
    setBusy(true);
    try {
      await createManagerRequest({
        ticketId: run.ticketId,
        operationType: run.operationType,
        params: run.queueParams,
        reason: run.reason,
      });
      showSuccess(t("requestSent"));
      run.onQueued?.();
      run.onSuccess?.();
      closeAll();
    } catch (err) {
      showManagerApprovalError(err);
    } finally {
      setBusy(false);
    }
  }, [closeAll, showManagerApprovalError, t]);

  const ctx = useMemo(() => ({ runProtected }), [runProtected]);

  return (
    <ManagerApprovalContext.Provider value={ctx}>
      {children}
      <ManagerApprovalChoiceModal
        open={choiceOpen}
        operationLabel={activeRef.current?.operationLabel ?? ""}
        busy={busy}
        onClose={closeAll}
        onManagerPin={() => {
          setChoiceOpen(false);
          setPinRequireLogin(true);
          setPinOpen(true);
        }}
        onSendToManager={() => void onSendToManager()}
      />
      <ManagerPinModal
        open={pinOpen}
        requireLogin={pinRequireLogin}
        busy={busy}
        onClose={() => {
          setPinOpen(false);
          activeRef.current = null;
        }}
        onSubmit={async (value) => {
          const run = activeRef.current;
          if (!run) return;
          const confirmation =
            typeof value === "string"
              ? undefined
              : { login: value.login.trim(), pin: value.pin.trim() };
          if (confirmation && !confirmation.login) {
            throw Object.assign(new Error("login"), { code: "MANAGER_PIN_REQUIRED" });
          }
          await executeWithConfirmation(run, confirmation);
        }}
      />
    </ManagerApprovalContext.Provider>
  );
}