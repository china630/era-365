import type { Ticket } from "../bindings/types";

export function ChecksTable({
  tickets,
  hall,
  waiter,
  status,
  query,
  tr,
  onOpen,
}: {
  tickets: Ticket[];
  hall: string;
  waiter: string;
  status: string;
  query: string;
  tr: (key: string) => string;
  onOpen: (ticket: Ticket) => void;
}) {
  const rows = tickets.filter((ticket) => {
    if (ticket.status !== "OPEN") return false;
    if (hall && ticket.hallId !== hall) return false;
    if (waiter && ticket.waiter !== waiter) return false;
    if (status === "PRECHECK" && !ticket.precheck) return false;
    if (status === "OCCUPIED" && ticket.precheck) return false;
    if (query && !`${ticket.tableCode} ${ticket.waiter}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });
  return (
    <table className="checks-table">
      <thead>
        <tr>
          <th>{tr("checks.table")}</th>
          <th>{tr("checks.waiter")}</th>
          <th>{tr("checks.guests")}</th>
          <th>{tr("checks.total")}</th>
          <th>{tr("checks.status")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((ticket) => (
          <tr key={ticket.id} onClick={() => onOpen(ticket)}>
            <td>{ticket.tableCode || tr("ticket.quick")}</td>
            <td>{ticket.waiter}</td>
            <td>{ticket.guests}</td>
            <td>{ticket.totalAzn.toFixed(2)}</td>
            <td>{ticket.precheck ? tr("table.PRECHECK") : tr("table.OCCUPIED")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
