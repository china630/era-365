import type { FloorView, TableView } from "../bindings/types";

export function HallBoard({
  floor,
  tr,
  onOpen,
}: {
  floor: FloorView;
  tr: (key: string) => string;
  onOpen: (table: TableView) => void;
}) {
  return (
    <div>
      {floor.halls.map((hall) => (
        <section key={hall.id}>
          <h2>{hall.name}</h2>
          <div className="hall-grid">
            {floor.tables
              .filter((table) => table.hallId === hall.id)
              .map((table) => (
                <button
                  key={table.id}
                  type="button"
                  className={`hall-tile hall-tile--${table.status.toLowerCase()}`}
                  style={{ minWidth: 56, minHeight: 56 }}
                  onClick={() => onOpen(table)}
                >
                  <strong>{table.code}</strong>
                  <span>{tr(`table.${table.status}`)}</span>
                  {table.ticketId ? <span>{`${table.guests} · ${table.waiter}`}</span> : null}
                  {table.openedAt ? <span>{table.openedAt.slice(11, 16)}</span> : null}
                </button>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
