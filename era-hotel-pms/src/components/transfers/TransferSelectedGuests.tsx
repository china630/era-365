import { X } from 'lucide-react';

export type TransferSelectedGuestRow = {
  reservationId: string;
  roomNumber: string | null;
  status: string;
  guests: Array<{ name: string }>;
};

/**
 * Compact passenger list for the transfer form.
 * One row per guest: name, room, status, and a sized remove icon.
 */
export function TransferSelectedGuests({
  stays,
  passengersLabel,
  removeLabel,
  onRemove,
}: {
  stays: TransferSelectedGuestRow[];
  passengersLabel: string;
  removeLabel: string;
  onRemove: (reservationId: string, guestIndex: number) => void;
}) {
  const rows = stays.flatMap((stay) =>
    stay.guests.map((guest, guestIndex) => ({
      key: `${stay.reservationId}:${guestIndex}:${guest.name}`,
      name: guest.name,
      room: stay.roomNumber ?? '—',
      status: stay.status,
      reservationId: stay.reservationId,
      guestIndex,
    })),
  );
  if (rows.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <div className="text-[0.8125rem] font-medium text-[#34495E]">{passengersLabel}</div>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex items-center gap-2 rounded-md border border-[#E5E7EB] px-2 py-1 text-[0.8125rem] text-[#34495E]"
          >
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="shrink-0 text-[#7F8C8D]">{row.room}</span>
            <span className="shrink-0 text-[#7F8C8D]">{row.status}</span>
            <button
              type="button"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#C0392B] hover:bg-[#FDEDEC]"
              aria-label={removeLabel}
              onClick={() => onRemove(row.reservationId, row.guestIndex)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
