import { useMemo, useState } from "react";
import type { DesktopApi, GuestHit, PayLine, PaymentMethod, Snapshot, Ticket } from "../bindings/types";
import { allowCombo, changeFromCash, paidTotal } from "../domain/pay";
import { SignaturePad } from "./SignaturePad";

export function PaymentPanel({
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
  const methods = snap.paymentMethods?.length ? snap.paymentMethods : [{ code: "CASH", label: "CASH", fiscalHint: "CASH" }, { code: "CARD", label: "CARD", fiscalHint: "CARD" }];
  const bankOn = (snap.switches["payments.bankRefFieldsEnabled"] ?? "false") === "true";
  const allowed = snap.switches["payments.allowedSplitCombos"] ?? "ALL";
  const hub = snap.fiscal === "VIA_HOTEL_HUB";
  const [lines, setLines] = useState<PayLine[]>([{ method: "CASH", amount: ticket.totalAzn, cashTendered: ticket.totalAzn }]);
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [roomQuery, setRoomQuery] = useState("");
  const [guests, setGuests] = useState<GuestHit[]>([]);
  const [guest, setGuest] = useState<GuestHit | null>(null);
  const [signature, setSignature] = useState("");
  const [paper, setPaper] = useState(false);
  const change = useMemo(() => changeFromCash(lines), [lines]);

  function update(index: number, patch: Partial<PayLine>) {
    setLines(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  async function pay() {
    try {
      if (!allowCombo(allowed, lines) || paidTotal(lines) + 0.001 < ticket.totalAzn) {
        setError("split_not_allowed");
        return;
      }
      for (const line of lines) {
        if (line.method === "CARD" && !manual) {
          await api.prepareCard(line.amount);
        }
      }
      const payload = manual ? JSON.stringify({ lines, manualTender: true }) : JSON.stringify(lines);
      await api.payAndClose(ticket.id, payload);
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

  async function chargeRoom() {
    if (!guest) return;
    try {
      await api.roomCharge(ticket.id, guest.reservationId, guest.roomNumber, guest.guestName, signature, paper);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "error");
    }
  }

  return (
    <div>
      <h2>{tr("pay.title")}</h2>
      <p>{`${tr("ticket.total")}: ${ticket.totalAzn.toFixed(2)}`}</p>
      {hub ? (
        <button type="button" className="shell-btn shell-btn--primary" onClick={() => void api.deferToHub(ticket.id).then(onDone)}>
          {tr("pay.deferHub")}
        </button>
      ) : (
        <>
          {lines.map((line, index) => (
            <div key={index}>
              <label>
                {tr("pay.method")}
                <select aria-label={tr("pay.method")} value={line.method} onChange={(e) => update(index, { method: e.target.value })}>
                  {methods.map((method: PaymentMethod) => (
                    <option key={method.code} value={method.code}>
                      {method.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("pay.amount")}
                <input aria-label={tr("pay.amount")} value={String(line.amount)} onChange={(e) => update(index, { amount: Number(e.target.value) || 0 })} />
              </label>
              {line.method === "CASH" ? (
                <label>
                  {tr("pay.tendered")}
                  <input aria-label={tr("pay.tendered")} value={String(line.cashTendered ?? "")} onChange={(e) => update(index, { cashTendered: Number(e.target.value) || 0 })} />
                </label>
              ) : null}
              {line.method === "CARD" && bankOn ? (
                <>
                  <label>
                    {tr("pay.rrn")}
                    <input aria-label={tr("pay.rrn")} value={line.rrn ?? ""} onChange={(e) => update(index, { rrn: e.target.value })} />
                  </label>
                  <label>
                    {tr("pay.auth")}
                    <input aria-label={tr("pay.auth")} value={line.authCode ?? ""} onChange={(e) => update(index, { authCode: e.target.value })} />
                  </label>
                </>
              ) : null}
            </div>
          ))}
          <button type="button" onClick={() => setLines([...lines, { method: "CARD", amount: 0 }])}>
            {tr("pay.addTender")}
          </button>
          <p>{`${tr("pay.change")}: ${change.toFixed(2)}`}</p>
          <button type="button" className="shell-btn shell-btn--primary" onClick={() => void pay()}>
            {tr("pay.close")}
          </button>
        </>
      )}
      {error === "terminal_driver_missing" ? (
        <div>
          <p role="alert">{tr("pay.terminalMissing")}</p>
          <button type="button" onClick={() => setManual(true)}>
            {tr("pay.manualTender")}
          </button>
        </div>
      ) : null}
      {error && error !== "terminal_driver_missing" ? <p role="alert">{error === "split_not_allowed" ? tr("pay.splitBlocked") : error}</p> : null}
      {snap.fiscalWarning ? <p role="status">{tr("pay.fiscalWarn")}</p> : null}
      <h3>{tr("pay.room")}</h3>
      <button
        type="button"
        disabled={snap.offline}
        title={snap.offline ? tr("pay.offlineRoom") : tr("pay.room")}
        onClick={() => void api.searchInHouse(roomQuery).then(setGuests).catch((err: unknown) => setError(err instanceof Error ? err.message : "error"))}
      >
        {tr("pay.searchRoom")}
      </button>
      {snap.offline ? <p>{tr("pay.offlineRoom")}</p> : null}
      <input aria-label={tr("pay.roomQuery")} value={roomQuery} onChange={(e) => setRoomQuery(e.target.value)} disabled={snap.offline} />
      <ul>
        {guests.map((row) => (
          <li key={row.reservationId}>
            <button type="button" disabled={!row.allowRoomCharge} onClick={() => setGuest(row)}>
              {`${row.roomNumber} ${row.guestName}`}
            </button>
            {row.creditLimit != null ? <span>{`${tr("pay.credit")}: ${row.creditLimit}`}</span> : null}
            {row.denyReason ? <span>{row.denyReason}</span> : null}
          </li>
        ))}
      </ul>
      {guest ? (
        <div>
          <p>{`${guest.roomNumber} ${guest.guestName}`}</p>
          <SignaturePad label={tr("pay.signature")} onChange={setSignature} />
          <label>
            <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} />
            {tr("pay.paperSign")}
          </label>
          <button type="button" disabled={snap.offline || (!paper && !signature)} onClick={() => void chargeRoom()}>
            {tr("pay.room")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
