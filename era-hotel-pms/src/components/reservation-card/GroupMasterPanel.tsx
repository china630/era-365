'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { bakuDateDisplay } from '@era/satellite-kit/time';
import {
  CatalogField,
  DANGER_BUTTON_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_SCROLL_FILL_CLASS,
  DATA_TABLE_SHELL_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DatePicker,
  Field,
  FieldPanel,
  FieldTextarea,
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { BookerGuestField } from '@/components/BookerGuestField';
import { EraModal, EraModalFooter } from '@/components/EraModal';
import { hotelDateKey, stayNights } from '@/lib/hotel-calendar';
import { bookerGuestsFromPayload, type BookerGuestOption } from '@/lib/booker-guest-quick-create';
import {
  cancelableRoomIds,
  defaultBulkDateRoomIds,
  GROUP_CLOSED_STATUSES,
  groupDatePatch,
  groupSharedMetadataPatch,
  isPreArrivalStatus,
  type GroupHeaderBaseline,
} from '@/lib/group-booking-patch';

type RoomRow = {
  id: string;
  status: string;
  checkInDate?: string;
  checkOutDate?: string;
  booker?: string | null;
  bookerGuestId?: string | null;
  bookerGuest?: { id?: string; fullName?: string | null } | null;
  company?: { id?: string; code?: string; name?: string | null } | null;
  companyId?: string | null;
  guest?: { fullName?: string | null };
  room?: { roomNumber?: string | null } | null;
  balance?: number;
};

type GroupPayload = {
  id: string;
  code?: string;
  name?: string | null;
  notes?: string | null;
  agencyId?: string | null;
  checkInDate?: string | null;
  checkOutDate?: string | null;
  agency?: { id?: string; code?: string; name?: string | null } | null;
  reservations?: RoomRow[];
};

type BulkResult = {
  updated?: Array<{ reservationId: string; roomNumber?: string | null; guestName?: string | null; checkInKept?: boolean }>;
  skipped?: Array<{ reservationId: string; roomNumber?: string | null; guestName?: string | null; reason?: string; detail?: string }>;
  notSelected?: number;
};

function ymd(value: string | null | undefined): string {
  if (!value) return '';
  return hotelDateKey(value);
}

function apiError(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const body = data as { error?: unknown; message?: unknown };
  if (typeof body.error === 'string' && body.error !== 'Bad Request') return body.error;
  if (typeof body.message === 'string') return body.message;
  return '';
}

function roomLabel(row: { roomNumber?: string | null; guestName?: string | null }): string {
  const room = row.roomNumber ? `№${row.roomNumber}` : '—';
  return row.guestName ? `${room} · ${row.guestName}` : room;
}

export function GroupMasterPanel({
  groupId,
  canWrite,
  canCancel,
  onOpenStay,
  onChanged,
}: {
  groupId: string;
  canWrite: boolean;
  canCancel: boolean;
  onOpenStay: (reservationId: string) => void;
  onChanged: () => void;
}) {
  const t = useTranslations('groupDesk');
  const tBook = useTranslations('groupBooking');
  const tRes = useTranslations('reservationStatus');
  const tc = useTranslations('common');
  const [group, setGroup] = useState<GroupPayload | null>(null);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [agencyId, setAgencyId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [bookerGuestId, setBookerGuestId] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState<BookerGuestOption[]>([]);
  const [agencies, setAgencies] = useState<Array<{ value: string; label: string }>>([]);
  const [companies, setCompanies] = useState<Array<{ value: string; label: string }>>([]);
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [preview, setPreview] = useState<BulkResult | null>(null);
  const [summary, setSummary] = useState<BulkResult | null>(null);
  const [baseline, setBaseline] = useState<(GroupHeaderBaseline & { checkIn: string; checkOut: string }) | null>(null);

  const rooms = useMemo(() => group?.reservations ?? [], [group]);
  const eligibleIds = useMemo(() => defaultBulkDateRoomIds(rooms), [rooms]);
  const cancelIds = useMemo(() => cancelableRoomIds(rooms, checked), [rooms, checked]);
  const selectableIds = cancelOpen
    ? rooms.filter((row) => isPreArrivalStatus(row.status)).map((row) => row.id)
    : eligibleIds;

  function applyPayload(payload: GroupPayload) {
    const nextName = payload.name ?? '';
    const nextNotes = payload.notes ?? '';
    const nextAgency = payload.agencyId ?? payload.agency?.id ?? '';
    const openStay =
      (payload.reservations ?? []).find((row) => !GROUP_CLOSED_STATUSES.has(row.status)) ??
      payload.reservations?.[0];
    const nextCompany = openStay?.companyId ?? openStay?.company?.id ?? '';
    const booker = (payload.reservations ?? []).find((row) => row.bookerGuest?.id || row.bookerGuestId);
    const nextBooker = booker?.bookerGuest?.id ?? booker?.bookerGuestId ?? '';
    const nextIn = ymd(payload.checkInDate) || ymd(openStay?.checkInDate);
    const nextOut = ymd(payload.checkOutDate) || ymd(openStay?.checkOutDate);
    setGroup(payload);
    setName(nextName);
    setNotes(nextNotes);
    setAgencyId(nextAgency);
    setCompanyId(nextCompany);
    setBookerGuestId(nextBooker);
    setCheckIn(nextIn);
    setCheckOut(nextOut);
    setBaseline({
      name: nextName,
      notes: nextNotes,
      agencyId: nextAgency,
      companyId: nextCompany,
      bookerGuestId: nextBooker,
      checkIn: nextIn,
      checkOut: nextOut,
    });
    setChecked(defaultBulkDateRoomIds(payload.reservations ?? []));
  }

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch(`/api/reservation-groups/${groupId}`).then((res) => res.json()),
      fetch('/api/guests').then((res) => (res.ok ? res.json() : [])),
      fetch('/api/agencies').then((res) => (res.ok ? res.json() : [])),
      fetch('/api/companies').then((res) => (res.ok ? res.json() : [])),
    ]).then(([payload, guestPayload, agencyPayload, companyPayload]) => {
      if (cancelled) return;
      if (payload && typeof payload === 'object' && !payload.error) applyPayload(payload as GroupPayload);
      setGuests(bookerGuestsFromPayload(guestPayload));
      if (Array.isArray(agencyPayload)) {
        setAgencies(
          agencyPayload.map((row: { id: string; code?: string; name?: string }) => ({
            value: row.id,
            label: row.name ? `${row.code ?? ''} — ${row.name}`.replace(/^ — /, '') : row.code ?? row.id,
          })),
        );
      }
      if (Array.isArray(companyPayload)) {
        setCompanies(
          companyPayload.map((row: { id: string; code?: string; name?: string }) => ({
            value: row.id,
            label: row.name ? `${row.code ?? ''} — ${row.name}`.replace(/^ — /, '') : row.code ?? row.id,
          })),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  function knownError(code: string): string {
    if (code === 'DATE_REQUIRED') return t('dateRequired');
    if (code === 'NOTHING_SELECTED') return t('nothingSelected');
    if (code === 'BOOKING_NAME_REQUIRED') return t('nameRequired');
    if (code === 'GUEST_NOT_FOUND') return t('guestNotFound');
    if (code === 'GROUP_NOT_FOUND') return t('groupNotFound');
    if (code === 'CANCEL_REASON_REQUIRED') return t('cancelReason');
    if (code === 'DATES_UNCHANGED') return t('datesUnchanged');
    if (
      code === 'AGENCY_REQUIRED_FOR_PAYER' ||
      code === 'COMPANY_REQUIRED_FOR_PAYER' ||
      code === 'CONTRACT_REQUIRED_FOR_PAYER' ||
      code === 'COMMERCIAL_AMEND_REQUIRED' ||
      code === 'CANCEL_NOT_PRE_ARRIVAL' ||
      code === 'IN_HOUSE' ||
      code === 'NOT_PRE_ARRIVAL'
    ) {
      return t(`skip.${code}` as 'skip.FAILED');
    }
    return code;
  }

  function fail(data: unknown) {
    const code = apiError(data);
    showApiError({ error: code ? knownError(code) : tc('failed') }, tc('failed'));
  }

  async function reload() {
    const res = await fetch(`/api/reservation-groups/${groupId}`);
    const payload = await res.json();
    if (!res.ok) {
      fail(payload);
      return;
    }
    applyPayload(payload as GroupPayload);
    onChanged();
  }

  async function saveMeta() {
    if (!baseline) return;
    const patch = groupSharedMetadataPatch(baseline, {
      name,
      notes,
      agencyId,
      companyId,
      bookerGuestId,
    });
    if (Object.keys(patch).length === 0) {
      showSuccess(t('saved'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/reservation-groups/${groupId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const payload = (await res.json()) as BulkResult & { error?: string };
      if (!res.ok) {
        fail(payload);
        return;
      }
      if ((payload.skipped?.length ?? 0) > 0) setSummary(payload);
      showSuccess(t('saved'));
      await reload();
    } finally {
      setBusy(false);
    }
  }

  async function runDates(apply: boolean) {
    if (checked.length === 0) {
      showApiError({ error: t('nothingSelected') }, tc('failed'));
      return;
    }
    const dates = baseline ? groupDatePatch(baseline, { checkIn, checkOut }) : {};
    if (!dates.checkInDate && !dates.checkOutDate) {
      showApiError({ error: t('datesUnchanged') }, tc('failed'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        apply ? `/api/reservation-groups/${groupId}/dates` : `/api/reservation-groups/${groupId}/dates/preview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...dates,
            reservationIds: checked,
          }),
        },
      );
      const payload = (await res.json()) as BulkResult & { error?: string };
      if (!res.ok) {
        fail(payload);
        return;
      }
      if (apply) {
        setPreview(null);
        setSummary(payload);
        showSuccess(t('saved'));
        await reload();
      } else {
        setPreview(payload);
        setDatesOpen(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function runCancel() {
    if (cancelIds.length === 0) {
      showApiError({ error: t('nothingSelected') }, tc('failed'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/reservation-groups/${groupId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason.trim(), reservationIds: cancelIds }),
      });
      const payload = (await res.json()) as BulkResult;
      if (!res.ok) {
        fail(payload);
        return;
      }
      setSummary(payload);
      showSuccess(t('saved'));
      await reload();
    } finally {
      setBusy(false);
    }
  }

  const allEligibleChecked = selectableIds.length > 0 && selectableIds.every((id) => checked.includes(id));
  const nights = checkIn && checkOut ? stayNights(checkIn, checkOut) : 0;

  function resultLines(result: BulkResult) {
    const skipped = result.skipped ?? [];
    return (
      <div className="space-y-2 text-[0.8125rem] text-[#34495E]">
        <p className="m-0">{t('summaryUpdated', { count: result.updated?.length ?? 0 })}</p>
        <p className="m-0">{t('summarySkipped', { count: skipped.length })}</p>
        {(result.notSelected ?? 0) > 0 ? (
          <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('summaryNotSelected', { count: result.notSelected ?? 0 })}</p>
        ) : null}
        {skipped.length > 0 ? (
          <ul className="m-0 list-disc space-y-1 pl-4">
            {skipped.map((row) => (
              <li key={row.reservationId}>
                {roomLabel(row)}
                {' — '}
                {row.reason ? t(`skip.${row.reason}` as 'skip.CHECKED_OUT') : t('skip.FAILED')}
                {row.detail ? ` (${row.detail})` : ''}
              </li>
            ))}
          </ul>
        ) : null}
        {(result.updated ?? []).some((row) => row.checkInKept) ? (
          <p className={`m-0 ${TEXT_MUTED_CLASS}`}>{t('checkInKept')}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      data-testid="group-master-panel"
    >
      <div className="min-h-0 overflow-auto">
        <FieldPanel title={t('parameters')} badge={group?.code}>
          <Field
            label={t('groupName')}
            preset="shortText"
            value={name}
            disabled={!canWrite || busy}
            onChange={(event) => setName(event.target.value)}
          />
          <BookerGuestField
            label={tBook('bookerGuest')}
            hint={tBook('bookerGuestHint')}
            value={bookerGuestId}
            onChange={setBookerGuestId}
            options={guests}
            onOptionsChange={setGuests}
            disabled={!canWrite || busy}
          />
          <CatalogField
            kind="SEARCHABLE"
            label={t('agency')}
            value={agencyId}
            disabled={!canWrite || busy}
            onChange={(value) => setAgencyId(String(Array.isArray(value) ? (value[0] ?? '') : value))}
            options={agencies}
            emptyLabel={tc('select')}
          />
          <CatalogField
            kind="SEARCHABLE"
            label={t('company')}
            value={companyId}
            disabled={!canWrite || busy}
            onChange={(value) => setCompanyId(String(Array.isArray(value) ? (value[0] ?? '') : value))}
            options={companies}
            emptyLabel={tc('select')}
          />
          <div className="grid grid-cols-2 gap-2">
            <DatePicker
              label={t('checkIn')}
              value={checkIn}
              onChange={setCheckIn}
              placeholder={tc('datePlaceholder')}
              openCalendarLabel={tc('openCalendar')}
            />
            <DatePicker
              label={t('checkOut')}
              value={checkOut}
              onChange={setCheckOut}
              placeholder={tc('datePlaceholder')}
              openCalendarLabel={tc('openCalendar')}
            />
          </div>
          <p className={`m-0 ${TEXT_MUTED_CLASS}`}>
            {t('datesApplyHint', { nights: String(nights) })}
          </p>
          <FieldTextarea
            label={t('notes')}
            value={notes}
            disabled={!canWrite || busy}
            rows={3}
            onChange={(event) => setNotes(event.target.value)}
          />
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void saveMeta()}>
                {t('save')}
              </button>
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void runDates(false)}>
                {t('changeDates')}
              </button>
            </div>
          ) : null}
          {canCancel ? (
            <button
              type="button"
              className={DANGER_BUTTON_CLASS}
              disabled={busy}
              onClick={() => {
                if (cancelIds.length === 0) {
                  showApiError({ error: t('nothingSelected') }, tc('failed'));
                  return;
                }
                setCancelReason('');
                setSummary(null);
                setCancelOpen(true);
              }}
            >
              {t('cancelGroup')}
            </button>
          ) : null}
        </FieldPanel>
      </div>

      <div className={`${DATA_TABLE_SHELL_CLASS} flex min-h-0 min-w-0 flex-col`}>
        <div className={DATA_TABLE_SCROLL_FILL_CLASS}>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>
                  <input
                    type="checkbox"
                    className={MODAL_CHECKBOX_CLASS}
                    checked={allEligibleChecked}
                    aria-label={t('selectAll')}
                    onChange={() => {
                      if (!cancelOpen) {
                        setChecked(allEligibleChecked ? [] : eligibleIds);
                        return;
                      }
                      const cancelable = selectableIds;
                      const keptForDates = checked.filter((id) => !cancelable.includes(id));
                      setChecked(allEligibleChecked ? keptForDates : [...keptForDates, ...cancelable]);
                    }}
                  />
                </th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('room')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('guest')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('checkIn')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('checkOut')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('status')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('balance')}</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((row) => {
                const guest = row.guest?.fullName?.trim() || '—';
                const roomNo = row.room?.roomNumber ? `№${row.room.roomNumber}` : '—';
                const closed = GROUP_CLOSED_STATUSES.has(row.status);
                const cancelLocked = cancelOpen && !isPreArrivalStatus(row.status);
                return (
                  <tr
                    key={row.id}
                    className={DATA_TABLE_TR_CLASS}
                    data-testid="group-room-row"
                    onClick={() => onOpenStay(row.id)}
                  >
                    <td className={DATA_TABLE_TD_CLASS}>
                      <input
                        type="checkbox"
                        className={MODAL_CHECKBOX_CLASS}
                        checked={checked.includes(row.id) && !(cancelOpen && !isPreArrivalStatus(row.status))}
                        disabled={closed || cancelLocked}
                        aria-label={t('selectRoom', { room: roomNo })}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => {
                          if (closed || cancelLocked) return;
                          setChecked((prev) =>
                            prev.includes(row.id) ? prev.filter((id) => id !== row.id) : [...prev, row.id],
                          );
                        }}
                      />
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} whitespace-nowrap`}>{roomNo}</td>
                    <td className={`${DATA_TABLE_TD_CLASS} max-w-[12rem] truncate`}>{guest}</td>
                    <td className={`${DATA_TABLE_TD_CLASS} whitespace-nowrap`}>
                      {row.checkInDate ? bakuDateDisplay(ymd(row.checkInDate)) : '—'}
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} whitespace-nowrap`}>
                      {row.checkOutDate ? bakuDateDisplay(ymd(row.checkOutDate)) : '—'}
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} whitespace-nowrap`}>
                      {tRes(row.status as 'CONFIRMED')}
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} whitespace-nowrap tabular-nums`}>
                      {row.balance != null ? row.balance.toFixed(2) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <EraModal
        open={datesOpen}
        title={t('datesTitle')}
        overlayZClass="z-[260]"
        onClose={() => {
          if (busy) return;
          setDatesOpen(false);
          setPreview(null);
        }}
        footer={
          <EraModalFooter
            onCancel={() => {
              setDatesOpen(false);
              setPreview(null);
            }}
            busy={busy}
            submitLabel={t('apply')}
            onSubmit={() => void runDates(true)}
          />
        }
      >
        {preview ? resultLines(preview) : null}
      </EraModal>

      <EraModal
        open={cancelOpen}
        title={t('cancelTitle')}
        overlayZClass="z-[260]"
        onClose={() => {
          if (busy) return;
          setCancelOpen(false);
        }}
        footer={
          summary ? (
            <EraModalFooter
              onCancel={() => {
                setCancelOpen(false);
                setSummary(null);
              }}
              busy={false}
              submitLabel={t('close')}
              onSubmit={() => {
                setCancelOpen(false);
                setSummary(null);
              }}
            />
          ) : (
            <EraModalFooter
              onCancel={() => setCancelOpen(false)}
              busy={busy}
              submitLabel={t('confirmCancel')}
              onSubmit={() => void runCancel()}
            />
          )
        }
      >
        {summary ? (
          resultLines(summary)
        ) : (
          <div className="space-y-3">
            <p className="m-0 text-[0.8125rem] text-[#34495E]">{t('cancelHint', { count: cancelIds.length })}</p>
            <FieldTextarea
              label={t('cancelReason')}
              value={cancelReason}
              rows={3}
              onChange={(event) => setCancelReason(event.target.value)}
            />
          </div>
        )}
      </EraModal>

      <EraModal
        open={Boolean(summary) && !cancelOpen}
        title={t('resultTitle')}
        overlayZClass="z-[260]"
        onClose={() => setSummary(null)}
        footer={
          <EraModalFooter onCancel={() => setSummary(null)} busy={false} submitLabel={t('close')} onSubmit={() => setSummary(null)} />
        }
      >
        {summary ? resultLines(summary) : null}
      </EraModal>
    </div>
  );
}
