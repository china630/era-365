import { useEffect, useState } from "react";
import { DialogFrame } from "@era/desktop-shell/dialogs/DialogFrame";
import type { DesktopApi, PrintJobView, Snapshot } from "../bindings/types";

export function PrintQueueDialog({
  api,
  snap,
  tr,
  onClose,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  onClose: () => void;
}) {
  const [jobs, setJobs] = useState<PrintJobView[]>([]);
  useEffect(() => {
    void api.listPrintJobs().then(setJobs);
  }, [api]);
  const printers = snap.printers ?? [];
  return (
    <DialogFrame title={tr("shell.devices.queue")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={onClose}>
      {jobs.length === 0 ? <p>{tr("queue.empty")}</p> : null}
      <ul>
        {jobs.map((job) => (
          <li key={job.clientPrintJobId}>
            {`${job.documentType || "PRINT"} ${job.status} ${job.lastError}`}
            {job.status === "ERROR" ? (
              <button type="button" className="shell-btn" onClick={() => void api.retryPrintJob(job.clientPrintJobId).then(() => api.listPrintJobs().then(setJobs))}>
                {tr("queue.retry")}
              </button>
            ) : null}
            {job.status === "UNKNOWN" ? (
              <>
                <span>{tr("print.unknown")}</span>
                {job.ticketId ? (
                  <button type="button" className="shell-btn" onClick={() => void api.reprintKitchen(job.ticketId ?? "").then(() => api.listPrintJobs().then(setJobs))}>
                    {tr("kitchen.reprint")}
                  </button>
                ) : null}
              </>
            ) : null}
            {job.status === "ERROR" || job.status === "UNKNOWN" ? (
              <>
                <button
                  type="button"
                  className="shell-btn"
                  onClick={() => void api.redirectPrintJob(job.clientPrintJobId, printers[0]?.id ?? "").then(() => api.listPrintJobs().then(setJobs))}
                >
                  {tr("kitchen.redirect")}
                </button>
                <button type="button" className="shell-btn" onClick={() => void api.sendPrintJobToKds(job.clientPrintJobId).then(() => api.listPrintJobs().then(setJobs))}>
                  {tr("kitchen.kds")}
                </button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </DialogFrame>
  );
}
