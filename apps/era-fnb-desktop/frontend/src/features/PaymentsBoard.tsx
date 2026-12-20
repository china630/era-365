import type { Ticket } from "../bindings/types";

export function PaymentsBoard({
  tickets,
  tr,
  onOpen,
}: {
  tickets: Ticket[];
  tr: (key: string) => string;
  onOpen: (ticket: Ticket) => void;
}) {
  const rows = tickets.filter((ticket) => ticket.status !== "OPEN");
  if (rows.length === 0) return <p>{tr("pay.noClosed")}</p>;
  return (
    <table className="checks-table">
      <thead>
        <tr>
          <th>{tr("checks.table")}</th>
          <th>{tr("checks.total")}</th>
          <th>{tr("checks.status")}</th>
          <th>{tr("status.fiscal")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((ticket) => (
          <tr key={ticket.id}>
            <td>
              <button type="button" onClick={() => onOpen(ticket)}>
                {ticket.tableCode || tr("ticket.quick")}
              </button>
            </td>
            <td>{ticket.totalAzn.toFixed(2)}</td>
            <td>{ticket.hotelPending ? tr("pay.reception") : ticket.status}</td>
            <td>{ticket.fiscalRoute === "VIA_HOTEL_HUB" && ticket.hotelPending ? tr("pay.hubSent") : ticket.fiscalStatus}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
