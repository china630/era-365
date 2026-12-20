import { useState } from "react";
import type { DesktopApi, Snapshot, Ticket } from "../bindings/types";
import { Button, Card, Field, Input, List, ListItem, Modal } from "../ui/primitives";

function canClosed(snap: Snapshot, permission: string): boolean {
  return snap.profile === "MANAGER" || (snap.permissions ?? []).includes(permission);
}

export function ClosedCheckPanel({
  api,
  snap,
  ticket,
  tr,
  onDone,
  onUnbound,
}: {
  api: DesktopApi;
  snap: Snapshot;
  ticket: Ticket;
  tr: (key: string) => string;
  onDone: () => Promise<void>;
  onUnbound: () => void;
}) {
  const [pin, setPin] = useState("");
  const [reason, setReason] = useState("");
  const [room, setRoom] = useState(ticket.roomNumber ?? "");
  const [error, setError] = useState("");
  const [action, setAction] = useState<"tender" | "room" | "refund" | "fiscal" | "reprint" | null>(null);
  const pending = Boolean(ticket.hotelPending || ticket.status === "PENDING_HUB");
  const fiscal =
    ticket.fiscalRoute === "VIA_HOTEL_HUB" && pending
      ? tr("pay.hubSent")
      : `${tr("status.fiscal")}: ${ticket.fiscalStatus ?? snap.fiscal}`;

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      setAction(null);
      await onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : "error";
      if (message === "printer_unbound") {
        await onDone();
        onUnbound();
        return;
      }
      setError(message);
    }
  }

  function confirm() {
    if (action === "tender") void run(() => api.changeTender(ticket.id, JSON.stringify([{ method: "CARD", amount: ticket.totalAzn }]), pin, reason));
    if (action === "room") void run(() => api.transferPaidToRoom(ticket.id, room, room, pin, reason));
    if (action === "refund") void run(() => api.refundClosed(ticket.id, ticket.payments?.[0]?.id ?? "", "CASH", pin, reason));
    if (action === "fiscal") void run(() => api.retryFiscal(ticket.id, pin));
    if (action === "reprint") void run(() => api.reprintKitchen(ticket.id));
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="text-base font-semibold">{tr("pay.closed")}</h2>
      <p>{fiscal}</p>
      {pending ? <p>{tr("pay.reception")}</p> : null}
      <List>
        {(ticket.payments ?? []).map((row) => (
          <ListItem key={row.id}>{`${row.method} ${row.amountAzn.toFixed(2)} ${row.status}`}</ListItem>
        ))}
      </List>
      {pending ? null : (
        <>
          <Button
            kind="secondary"
            disabled={!canClosed(snap, "api:tickets.closed_tender_change") || snap.offline}
            title={!canClosed(snap, "api:tickets.closed_tender_change") ? tr("pay.needRight") : tr("pay.changeTender")}
            onClick={() => setAction("tender")}
          >
            {tr("pay.changeTender")}
          </Button>
          <Field label={tr("pay.roomQuery")}>
            <Input pos aria-label={tr("pay.roomQuery")} value={room} onChange={(e) => setRoom(e.target.value)} />
          </Field>
          <Button
            kind="secondary"
            disabled={!canClosed(snap, "api:tickets.transfer_paid_to_room") || snap.offline}
            title={!canClosed(snap, "api:tickets.transfer_paid_to_room") ? tr("pay.needRight") : tr("pay.transferRoom")}
            onClick={() => setAction("room")}
          >
            {tr("pay.transferRoom")}
          </Button>
          <Button
            kind="danger"
            disabled={!canClosed(snap, "api:tickets.payment_override") || snap.offline}
            title={!canClosed(snap, "api:tickets.payment_override") ? tr("pay.needRight") : tr("pay.refundCash")}
            onClick={() => setAction("refund")}
          >
            {tr("pay.refundCash")}
          </Button>
          {ticket.fiscalStatus === "PENDING" ? (
            <Button kind="secondary" disabled={!canClosed(snap, "api:tickets.payment_override") || snap.offline} onClick={() => setAction("fiscal")}>
              {tr("pay.retryFiscal")}
            </Button>
          ) : null}
          <Button kind="secondary" onClick={() => setAction("reprint")}>
            {tr("kitchen.reprint")}
          </Button>
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
      {action ? (
        <Modal
          title={tr("pay.managerAction")}
          closeLabel={tr("shell.close")}
          onClose={() => setAction(null)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setAction(null)}>
                {tr("shell.cancel")}
              </Button>
              <Button kind="primary" onClick={confirm}>
                {tr("shell.ok")}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label={tr("kiosk.pin")}>
              <Input pos aria-label={tr("kiosk.pin")} value={pin} onChange={(e) => setPin(e.target.value)} />
            </Field>
            <Field label={tr("pay.reason")}>
              <Input pos aria-label={tr("pay.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        </Modal>
      ) : null}
    </Card>
  );
}
