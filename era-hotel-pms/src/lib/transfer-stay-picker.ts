/** Rank for the transfer stay picker: in-house guests before future bookings. */
export function transferPickerStatusRank(status: string): number {
  if (status === "IN_HOUSE") return 0;
  if (status === "CONFIRMED") return 1;
  if (status === "OPTION") return 2;
  return 9;
}

export function compareTransferPickerStays(
  a: { status: string; checkInDate?: string | Date | null },
  b: { status: string; checkInDate?: string | Date | null },
): number {
  const rank = transferPickerStatusRank(a.status) - transferPickerStatusRank(b.status);
  if (rank !== 0) return rank;
  const at = a.checkInDate ? new Date(a.checkInDate).getTime() : 0;
  const bt = b.checkInDate ? new Date(b.checkInDate).getTime() : 0;
  if (at !== bt) return at - bt;
  return 0;
}

export type TransferPickerPax = {
  guestId?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  departedAt?: string | Date | null;
  guest?: { fullName?: string | null } | null;
};

export function transferStayOption(row: {
  id: string;
  status: string;
  guest?: { fullName?: string | null } | null;
  room?: { roomNumber?: string | null } | null;
  paxGuests?: TransferPickerPax[] | null;
}): { value: string; label: string; keywords: string } {
  const primary = row.guest?.fullName?.trim() || "";
  const active = (row.paxGuests ?? []).filter((pax) => !pax.departedAt);
  const extraNames = active
    .map(
      (pax) =>
        [pax.firstName, pax.lastName].filter(Boolean).join(" ").trim() ||
        pax.guest?.fullName?.trim() ||
        "",
    )
    .filter((name) => name && name.toLowerCase() !== primary.toLowerCase());
  const names = [primary, ...extraNames].filter(Boolean).join(", ") || "Guest";
  const room = row.room?.roomNumber?.trim() || "—";
  const keywords = [
    primary,
    room === "—" ? "" : room,
    row.status,
    ...(row.paxGuests ?? []).flatMap((pax) => [pax.firstName, pax.lastName, pax.guest?.fullName]),
  ]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ");
  return {
    value: row.id,
    label: `${names} · ${room} · ${row.status}`,
    keywords,
  };
}

/** Primary guest or any ReservationGuest on the stay. */
export function reservationPartyGuestWhere(guestId: string) {
  return {
    OR: [{ guestId }, { paxGuests: { some: { guestId } } }],
  };
}

/** Each whitespace token must match room, primary name, or any party guest. */
export function transferPickerTextWhere(q: string) {
  const tokens = q.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return undefined;
  return {
    AND: tokens.map((token) => ({
      OR: [
        { guest: { fullName: { contains: token, mode: "insensitive" as const } } },
        { room: { roomNumber: { contains: token, mode: "insensitive" as const } } },
        { paxGuests: { some: { firstName: { contains: token, mode: "insensitive" as const } } } },
        { paxGuests: { some: { lastName: { contains: token, mode: "insensitive" as const } } } },
        {
          paxGuests: {
            some: { guest: { fullName: { contains: token, mode: "insensitive" as const } } },
          },
        },
      ],
    })),
  };
}

/** Transfer board opened from a guest card: primary, passenger, or any stay occupant. */
export function transferOrderGuestWhere(guestId: string) {
  return {
    passengers: {
      some: {
        cancelledAt: null,
        OR: [
          { guestId },
          { reservationGuest: { guestId } },
          { reservation: { guestId } },
          { reservation: { paxGuests: { some: { guestId } } } },
        ],
      },
    },
  };
}

function manifestGuestKey(guest: {
  reservationGuestId?: string | null;
  guestId?: string | null;
  name?: string | null;
}): string {
  return `${guest.reservationGuestId ?? ""}:${guest.guestId ?? ""}:${guest.name ?? ""}`;
}

/** Adds a stay, or marks that stay's guests selected when it is already on the form. */
export function appendManifestStay<
  T extends {
    reservationId: string;
    guests: Array<{
      selected?: boolean;
      reservationGuestId?: string | null;
      guestId?: string | null;
      name?: string | null;
    }>;
  },
>(stays: T[], stay: T): T[] {
  const index = stays.findIndex((row) => row.reservationId === stay.reservationId);
  if (index < 0) return [...stays, stay];
  const existing = stays[index]!;
  const guests = existing.guests.map((guest) => ({ ...guest }));
  for (const guest of stay.guests) {
    const key = manifestGuestKey(guest);
    const found = guests.findIndex((row) => manifestGuestKey(row) === key);
    if (found < 0) guests.push({ ...guest, selected: true });
    else guests[found] = { ...guests[found]!, selected: true };
  }
  const next = stays.slice();
  next[index] = { ...existing, guests };
  return next;
}

export function removeManifestGuest<
  T extends { reservationId: string; guests: Array<{ selected?: boolean }> },
>(stays: T[], reservationId: string, guestIndex: number): T[] {
  return stays.flatMap((stay) => {
    if (stay.reservationId !== reservationId) return [stay];
    const guests = stay.guests.map((guest, index) =>
      index === guestIndex ? { ...guest, selected: false } : guest,
    );
    if (guests.every((guest) => guest.selected === false)) return [];
    return [{ ...stay, guests }];
  });
}
