import { useState } from "react";
import type { DesktopApi, Snapshot, Ticket } from "../bindings/types";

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
  const pending = Boolean(ticket.hotelPending || ticket.status === "PENDING_HUB");
  const fiscal =
    ticket.fiscalRoute === "VIA_HOTEL_HUB" && pending
      ? tr("pay.hubSent")
      : `${tr("status.fiscal")}: ${ticket.fiscalStatus ?? snap.fiscal}`;

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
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

  return (
    <div>
      <h2>{tr("pay.closed")}</h2>
      <p>{fiscal}</p>
      {pending ? <p>{tr("pay.reception")}</p> : null}
      <ul>
        {(ticket.payments ?? []).map((row) => (
          <li key={row.id}>{`${row.method} ${row.amountAzn.toFixed(2)} ${row.status}`}</li>
        ))}
      </ul>
      {pending ? null : (
        <>
          <label>
            {tr("kiosk.pin")}
            <input aria-label={tr("kiosk.pin")} value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          <label>
            {tr("pay.reason")}
            <input aria-label={tr("pay.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!canClosed(snap, "api:tickets.closed_tender_change") || snap.offline}
            title={!canClosed(snap, "api:tickets.closed_tender_change") ? tr("pay.needRight") : tr("pay.changeTender")}
            onClick={() =>
              void run(() =>
                api.changeTender(ticket.id, JSON.stringify([{ method: "CARD", amount: ticket.totalAzn }]), pin, reason),
              )
            }
          >
            {tr("pay.changeTender")}
          </button>
          <input aria-label={tr("pay.roomQuery")} value={room} onChange={(e) => setRoom(e.target.value)} />
          <button
            type="button"
            disabled={!canClosed(snap, "api:tickets.transfer_paid_to_room") || snap.offline}
            title={!canClosed(snap, "api:tickets.transfer_paid_to_room") ? tr("pay.needRight") : tr("pay.transferRoom")}
            onClick={() => void run(() => api.transferPaidToRoom(ticket.id, room, room, pin, reason))}
          >
            {tr("pay.transferRoom")}
          </button>
          <button
            type="button"
            disabled={!canClosed(snap, "api:tickets.payment_override") || snap.offline}
            title={!canClosed(snap, "api:tickets.payment_override") ? tr("pay.needRight") : tr("pay.refundCash")}
            onClick={() =>
              void run(() => api.refundClosed(ticket.id, ticket.payments?.[0]?.id ?? "", "CASH", pin, reason))
            }
          >
            {tr("pay.refundCash")}
          </button>
          {ticket.fiscalStatus === "PENDING" ? (
            <button
              type="button"
              disabled={!canClosed(snap, "api:tickets.payment_override") || snap.offline}
              onClick={() => void run(() => api.retryFiscal(ticket.id, pin))}
            >
              {tr("pay.retryFiscal")}
            </button>
          ) : null}
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
