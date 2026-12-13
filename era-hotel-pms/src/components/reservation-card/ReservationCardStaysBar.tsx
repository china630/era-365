'use client';

import { useTranslations } from 'next-intl';
import { CHIP_ACTIVE_CLASS, CHIP_CLASS, CHIP_GROUP_CLASS } from '@era/satellite-kit/ui';

export type BookingStaySummary = {
  id: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  roomType: { code: string };
  room: { roomNumber: string } | null;
  guest: { fullName: string };
  paxGuests: Array<{ firstName: string | null; lastName: string | null; isPrimary: boolean }>;
  ratePlan: { code: string };
};

/** Group master chip, then one chip per room stay. */
export function ReservationCardStaysBar({
  stays,
  activeStayId,
  groupActive,
  onSelectGroup,
  onSelectStay,
}: {
  stays: BookingStaySummary[];
  activeStayId?: string | null;
  groupActive?: boolean;
  onSelectGroup?: () => void;
  onSelectStay: (id: string) => void;
}) {
  const t = useTranslations('booking');
  if (stays.length === 0) return null;
  if (!onSelectGroup && stays.length < 2) return null;

  return (
    <div
      className={`${CHIP_GROUP_CLASS} mb-2 max-h-24 shrink-0 overflow-y-auto`}
      data-testid="reservation-family-stays-bar"
      data-mode={stays.length > 1 ? 'multi' : 'single'}
      role="tablist"
      aria-label={t('staysList')}
    >
      {onSelectGroup ? (
        <button
          type="button"
          role="tab"
          aria-selected={Boolean(groupActive)}
          data-testid="group-master-chip"
          className={groupActive ? CHIP_ACTIVE_CLASS : CHIP_CLASS}
          onClick={onSelectGroup}
        >
          {t('groupAll', { count: stays.length })}
        </button>
      ) : null}
      {stays.map((stay) => {
        const primary = stay.paxGuests.find((pax) => pax.isPrimary) ?? stay.paxGuests[0];
        const label =
          primary?.firstName || primary?.lastName
            ? `${primary.firstName ?? ''} ${primary.lastName ?? ''}`.trim()
            : stay.guest.fullName;
        const active = !groupActive && stay.id === activeStayId;
        const roomNo = stay.room?.roomNumber ? `№${stay.room.roomNumber}` : stay.roomType.code;
        return (
          <button
            key={stay.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? CHIP_ACTIVE_CLASS : CHIP_CLASS}
            onClick={() => onSelectStay(stay.id)}
            title={`${label} · ${stay.status}`}
          >
            {roomNo} · {label}
          </button>
        );
      })}
    </div>
  );
}
