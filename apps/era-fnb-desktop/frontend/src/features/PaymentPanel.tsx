import { useMemo, useState } from "react";
import type { DesktopApi, GuestHit, PayLine, PaymentMethod, Snapshot, Ticket } from "../bindings/types";
import { allowCombo, changeFromCash, paidTotal } from "../domain/pay";
import { Button, Card, Check, Field, Input, List, ListItem, Select } from "../ui/primitives";
import { SignaturePad } from "./SignaturePad";

type SplitMode = "FULL" | "EQUAL" | "SEAT" | "ITEMS" | "AMOUNT";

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
  const [split, setSplit] = useState<SplitMode>("FULL");
  const [lines, setLines] = useState<PayLine[]>([{ method: "CASH", amount: ticket.totalAzn, cashTendered: ticket.totalAzn }]);
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [roomQuery, setRoomQuery] = useState("");
  const [guests, setGuests] = useState<GuestHit[]>([]);
  const [guest, setGuest] = useState<GuestHit | null>(null);
  const [signature, setSignature] = useState("");
  const [paper, setPaper] = useState(false);
  const change = useMemo(() => changeFromCash(lines), [lines]);
  const remaining = Math.max(0, ticket.totalAzn - paidTotal(lines));

  function update(index: number, patch: Partial<PayLine>) {
    setLines(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function applySplit(mode: SplitMode) {
    setSplit(mode);
    if (mode === "FULL") setLines([{ method: "CASH", amount: ticket.totalAzn, cashTendered: ticket.totalAzn }]);
    if (mode === "EQUAL") {
      const half = Math.round((ticket.totalAzn / 2) * 100) / 100;
      setLines([
        { method: "CASH", amount: half, cashTendered: half },
        { method: "CARD", amount: Math.round((ticket.totalAzn - half) * 100) / 100 },
      ]);
    }
    if (mode === "AMOUNT") setLines([{ method: "CASH", amount: ticket.totalAzn, cashTendered: ticket.totalAzn }]);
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
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">{tr("pay.title")}</h2>
      <p className="text-xl font-semibold tabular-nums">{`${tr("ticket.total")}: ${ticket.totalAzn.toFixed(2)}`}</p>
      <p className="text-[13px] text-[#7F8C8D]">{`${tr("pay.remaining")}: ${remaining.toFixed(2)}`}</p>
      {(ticket.payments ?? []).length > 0 ? (
        <List>
          {(ticket.payments ?? []).map((row) => (
            <ListItem key={row.id} className="flex justify-between rounded-lg border border-[#D5DADF] px-3 py-2">
              <span>{`${row.method} ${row.amountAzn.toFixed(2)}`}</span>
            </ListItem>
          ))}
        </List>
      ) : null}
      {hub ? (
        <Button kind="primary" onClick={() => void api.deferToHub(ticket.id).then(onDone)}>
          {tr("pay.deferHub")}
        </Button>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["FULL", "pay.splitFull"],
                ["EQUAL", "pay.splitEqual"],
                ["SEAT", "pay.splitSeat"],
                ["ITEMS", "pay.splitItems"],
                ["AMOUNT", "pay.splitAmount"],
              ] as const
            ).map(([mode, key]) => (
              <button
                key={mode}
                type="button"
                className={`min-h-14 rounded-lg px-3 text-[13px] font-semibold ${split === mode ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white"}`}
                onClick={() => applySplit(mode)}
              >
                {tr(key)}
              </button>
            ))}
          </div>
          {lines.map((line, index) => (
            <Card key={index} className="flex flex-col gap-2 p-3">
              <Field label={tr("pay.method")}>
                <Select aria-label={tr("pay.method")} value={line.method} onChange={(e) => update(index, { method: e.target.value })}>
                  {methods.map((method: PaymentMethod) => (
                    <option key={method.code} value={method.code}>
                      {method.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={tr("pay.amount")}>
                <Input pos aria-label={tr("pay.amount")} value={String(line.amount)} onChange={(e) => update(index, { amount: Number(e.target.value) || 0 })} />
              </Field>
              {line.method === "CASH" ? (
                <Field label={tr("pay.tendered")}>
                  <Input pos aria-label={tr("pay.tendered")} value={String(line.cashTendered ?? "")} onChange={(e) => update(index, { cashTendered: Number(e.target.value) || 0 })} />
                </Field>
              ) : null}
              {line.method === "CARD" && bankOn ? (
                <>
                  <Field label={tr("pay.rrn")}>
                    <Input pos aria-label={tr("pay.rrn")} value={line.rrn ?? ""} onChange={(e) => update(index, { rrn: e.target.value })} />
                  </Field>
                  <Field label={tr("pay.auth")}>
                    <Input pos aria-label={tr("pay.auth")} value={line.authCode ?? ""} onChange={(e) => update(index, { authCode: e.target.value })} />
                  </Field>
                </>
              ) : null}
              {lines.length > 1 ? (
                <Button kind="ghost" onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                  {tr("pay.removeTender")}
                </Button>
              ) : null}
            </Card>
          ))}
          <Button kind="secondary" onClick={() => setLines([...lines, { method: "CARD", amount: 0 }])}>
            {tr("pay.addTender")}
          </Button>
          <p>{`${tr("pay.change")}: ${change.toFixed(2)}`}</p>
          <Button kind="primary" onClick={() => void pay()}>
            {tr("pay.close")}
          </Button>
        </>
      )}
      {error === "terminal_driver_missing" ? (
        <div>
          <p role="alert">{tr("pay.terminalMissing")}</p>
          <Button kind="secondary" onClick={() => setManual(true)}>
            {tr("pay.manualTender")}
          </Button>
        </div>
      ) : null}
      {error && error !== "terminal_driver_missing" ? <p role="alert">{error === "split_not_allowed" ? tr("pay.splitBlocked") : error}</p> : null}
      {snap.fiscalWarning ? <p role="status">{tr("pay.fiscalWarn")}</p> : null}
      <h3 className="text-[13px] font-semibold">{tr("pay.room")}</h3>
      <Field label={tr("pay.roomQuery")}>
        <Input pos aria-label={tr("pay.roomQuery")} value={roomQuery} onChange={(e) => setRoomQuery(e.target.value)} disabled={snap.offline} />
      </Field>
      <Button
        kind="secondary"
        disabled={snap.offline}
        title={snap.offline ? tr("pay.offlineRoom") : tr("pay.room")}
        onClick={() => void api.searchInHouse(roomQuery).then(setGuests).catch((err: unknown) => setError(err instanceof Error ? err.message : "error"))}
      >
        {tr("pay.searchRoom")}
      </Button>
      {snap.offline ? <p>{tr("pay.offlineRoom")}</p> : null}
      <List>
        {guests.map((row) => (
          <ListItem key={row.reservationId}>
            <Button kind="secondary" disabled={!row.allowRoomCharge} onClick={() => setGuest(row)}>
              {`${row.roomNumber} ${row.guestName}`}
            </Button>
            {row.creditLimit != null ? <span>{`${tr("pay.credit")}: ${row.creditLimit}`}</span> : null}
            {row.denyReason ? <span>{row.denyReason}</span> : null}
          </ListItem>
        ))}
      </List>
      {guest ? (
        <div className="flex flex-col gap-2">
          <p>{`${guest.roomNumber} ${guest.guestName}`}</p>
          <SignaturePad label={tr("pay.signature")} onChange={setSignature} />
          <Check label={tr("pay.paperSign")} checked={paper} onChange={setPaper} />
          <Button kind="primary" disabled={snap.offline || (!paper && !signature)} onClick={() => void chargeRoom()}>
            {tr("pay.room")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
