import { useEffect, useState } from "react";
import type { DesktopApi, PrintJobView, Snapshot } from "../bindings/types";
import { Button, Card, List, ListItem } from "../ui/primitives";

export function PrintQueuePanel({
  api,
  snap,
  tr,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
}) {
  const [jobs, setJobs] = useState<PrintJobView[]>([]);
  useEffect(() => {
    void api.listPrintJobs().then(setJobs);
  }, [api]);
  const printers = snap.printers ?? [];
  return (
    <Card className="flex flex-col gap-3 p-4">
      <h3 className="text-base font-semibold">{tr("shell.devices.queue")}</h3>
      {jobs.length === 0 ? <p>{tr("queue.empty")}</p> : null}
      <List>
        {jobs.map((job) => (
          <ListItem key={job.clientPrintJobId} className="rounded-lg border border-[#D5DADF] p-3">
            <p>{`${job.documentType || "PRINT"} ${job.status} ${job.lastError}`}</p>
            {job.status === "ERROR" ? (
              <Button kind="secondary" onClick={() => void api.retryPrintJob(job.clientPrintJobId).then(() => api.listPrintJobs().then(setJobs))}>
                {tr("queue.retry")}
              </Button>
            ) : null}
            {job.status === "UNKNOWN" ? (
              <>
                <span>{tr("print.unknown")}</span>
                {job.ticketId ? (
                  <Button kind="secondary" onClick={() => void api.reprintKitchen(job.ticketId ?? "").then(() => api.listPrintJobs().then(setJobs))}>
                    {tr("kitchen.reprint")}
                  </Button>
                ) : null}
              </>
            ) : null}
            {job.status === "ERROR" || job.status === "UNKNOWN" ? (
              <>
                <Button
                  kind="secondary"
                  onClick={() => void api.redirectPrintJob(job.clientPrintJobId, printers[0]?.id ?? "").then(() => api.listPrintJobs().then(setJobs))}
                >
                  {tr("kitchen.redirect")}
                </Button>
                <Button kind="secondary" onClick={() => void api.sendPrintJobToKds(job.clientPrintJobId).then(() => api.listPrintJobs().then(setJobs))}>
                  {tr("kitchen.kds")}
                </Button>
              </>
            ) : null}
          </ListItem>
        ))}
      </List>
    </Card>
  );
}

export function PrintQueueDialog({
  api,
  snap,
  tr,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  onClose: () => void;
}) {
  return <PrintQueuePanel api={api} snap={snap} tr={tr} />;
}
