import type { Ticket } from "../bindings/types";
import { Button, Card } from "../ui/primitives";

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
  if (rows.length === 0) return <p className="text-[#7F8C8D]">{tr("pay.noClosed")}</p>;
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-[#F8FAFC] text-[#475569]">
          <tr>
            <th className="px-4 py-2">{tr("checks.table")}</th>
            <th className="px-4 py-2">{tr("checks.total")}</th>
            <th className="px-4 py-2">{tr("checks.status")}</th>
            <th className="px-4 py-2">{tr("status.fiscal")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((ticket) => (
            <tr key={ticket.id} className="border-t border-[#D5DADF] hover:bg-[#F1F5F9]">
              <td className="px-4 py-2">
                <Button kind="ghost" className="min-h-8" onClick={() => onOpen(ticket)}>
                  {ticket.tableCode || tr("ticket.quick")}
                </Button>
              </td>
              <td className="px-4 py-2 tabular-nums">{ticket.totalAzn.toFixed(2)}</td>
              <td className="px-4 py-2">{ticket.hotelPending ? tr("pay.reception") : ticket.status}</td>
              <td className="px-4 py-2">{ticket.fiscalRoute === "VIA_HOTEL_HUB" && ticket.hotelPending ? tr("pay.hubSent") : ticket.fiscalStatus}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
