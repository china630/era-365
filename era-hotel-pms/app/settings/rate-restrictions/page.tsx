'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DatePicker,
  EraListFilterBar,
  Field,
  MODAL_CHECKBOX_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { useAuth } from '@/hooks/useAuth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { bakuDateShort } from '@era/satellite-kit/time';
import { addHotelDays, hotelDateKey } from '@/lib/hotel-calendar';

type RoomType = { id: string; code: string; name: string };
type RatePlan = { id: string; code: string; name: string };
type Cell = {
  roomTypeId: string;
  ratePlanId: string;
  date: string;
  price: number | null;
  minStayArrival: number | null;
  minStayThrough: number | null;
  maxStay: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
};

type Fields = {
  price?: number | null;
  minStayArrival?: number | null;
  minStayThrough?: number | null;
  maxStay?: number | null;
  closedToArrival?: boolean;
  closedToDeparture?: boolean;
  stopSell?: boolean;
};

const WEEKDAYS = [
  { value: 1, key: 'mon' },
  { value: 2, key: 'tue' },
  { value: 3, key: 'wed' },
  { value: 4, key: 'thu' },
  { value: 5, key: 'fri' },
  { value: 6, key: 'sat' },
  { value: 0, key: 'sun' },
] as const;

function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  if (!from || !to || to < from) return out;
  let cursor = from;
  while (cursor <= to && out.length < 366) {
    out.push(cursor);
    cursor = addHotelDays(cursor, 1);
  }
  return out;
}

function badgeClass(on: boolean) {
  return on
    ? 'rounded bg-rose-100 px-1 py-px text-[0.625rem] font-semibold text-rose-800'
    : 'rounded bg-[#F4F6F7] px-1 py-px text-[0.625rem] text-[#95A5A6]';
}

export default function RateRestrictionsPage() {
  const { can } = useAuth();
  const t = useTranslations('rateRestrictions');
  const tc = useTranslations('common');
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [ratePlans, setRatePlans] = useState<RatePlan[]>([]);
  const [cells, setCells] = useState<Cell[]>([]);
  const [from, setFrom] = useState(hotelDateKey());
  const [to, setTo] = useState(() => addHotelDays(hotelDateKey(), 13));
  const [roomTypeId, setRoomTypeId] = useState('');
  const [ratePlanId, setRatePlanId] = useState('');
  const [busy, setBusy] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ from, to });
      if (roomTypeId) q.set('roomTypeId', roomTypeId);
      if (ratePlanId) q.set('ratePlanId', ratePlanId);
      const res = await fetch(`/api/master/rate-restrictions?${q}`);
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc('loadError'));
        return;
      }
      setRoomTypes(data.roomTypes ?? []);
      setRatePlans(data.ratePlans ?? []);
      setCells(data.cells ?? []);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : tc('loadError') });
    }
  }, [from, to, roomTypeId, ratePlanId, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  const dates = useMemo(() => eachDate(from, to), [from, to]);
  const rows = useMemo(
    () =>
      roomTypes.flatMap((room) =>
        ratePlans.map((plan) => ({
          key: `${room.id}|${plan.id}`,
          room,
          plan,
        })),
      ),
    [roomTypes, ratePlans],
  );
  const cellMap = useMemo(() => {
    const map = new Map<string, Cell>();
    for (const cell of cells) map.set(`${cell.roomTypeId}|${cell.ratePlanId}|${cell.date}`, cell);
    return map;
  }, [cells]);

  async function writeCell(roomId: string, planId: string, date: string, fields: Fields) {
    try {
      const res = await fetch('/api/master/rate-restrictions/cell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomTypeId: roomId, ratePlanId: planId, date, fields }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, tc('failed'));
        return;
      }
      showSuccess(t('saved'));
      await load();
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : tc('failed') });
    }
  }

  if (!can(PERMISSIONS.RATES_ADMIN)) {
    return <p className="text-[0.8125rem] text-[#7F8C8D]">{tc('noPermission')}</p>;
  }

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setBulkOpen(true)}>
            {t('bulkEdit')}
          </button>
        }
      />
      <EraListFilterBar
        resetLabel={tc('filterReset')}
        onReset={() => {
          const today = hotelDateKey();
          setFrom(today);
          setTo(addHotelDays(today, 13));
          setRoomTypeId('');
          setRatePlanId('');
        }}
        actionsExtra={
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void load()}>
            {t('refresh')}
          </button>
        }
      >
        <DatePicker label={t('from')} value={from} onChange={setFrom} preset="date" placeholder={tc('datePlaceholder')} />
        <DatePicker label={t('to')} value={to} onChange={setTo} preset="date" placeholder={tc('datePlaceholder')} />
        <CatalogField
          kind="ENTITY_REF"
          label={t('roomType')}
          value={roomTypeId}
          onChange={(value) => setRoomTypeId(String(value ?? ''))}
          options={[
            { value: '', label: t('allRoomTypes') },
            ...roomTypes.map((room) => ({ value: room.id, label: `${room.code} — ${room.name}` })),
          ]}
          emptyLabel={null}
        />
        <CatalogField
          kind="ENTITY_REF"
          label={t('ratePlan')}
          value={ratePlanId}
          onChange={(value) => setRatePlanId(String(value ?? ''))}
          options={[
            { value: '', label: t('allRatePlans') },
            ...ratePlans.map((plan) => ({ value: plan.id, label: `${plan.code} — ${plan.name}` })),
          ]}
          emptyLabel={null}
        />
      </EraListFilterBar>

      {rows.length === 0 ? (
        <p className={`${CARD_CONTAINER_CLASS} p-4 text-[0.8125rem] text-[#7F8C8D]`}>{t('empty')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#D5DADF]">
          <table className="min-w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr className="bg-[#F8FAFC]">
                <th className="sticky left-0 z-10 bg-[#F8FAFC] p-2 text-left">{t('roomType')}</th>
                {dates.map((date) => (
                  <th key={date} className="whitespace-nowrap p-2 text-left">
                    {bakuDateShort(date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-[#ECEFF1]">
                  <td className="sticky left-0 z-10 bg-white p-2 align-top">
                    <div className="font-medium">{row.room.code}</div>
                    <div className="text-[#7F8C8D]">{row.plan.code}</div>
                  </td>
                  {dates.map((date) => {
                    const cell = cellMap.get(`${row.room.id}|${row.plan.id}|${date}`);
                    const minSet = cell?.minStayArrival != null || cell?.minStayThrough != null;
                    return (
                      <td key={date} className="min-w-[7.5rem] border-t border-[#ECEFF1] p-1 align-top">
                        <input
                          aria-label={t('price')}
                          type="number"
                          min={0}
                          step="0.01"
                          className="w-full rounded border border-[#D5DADF] px-1 py-0.5 text-right"
                          defaultValue={cell?.price ?? ''}
                          key={`${row.key}|${date}|price|${cell?.price ?? ''}`}
                          onBlur={(event) => {
                            const raw = event.target.value.trim();
                            const next = raw === '' ? null : Number(raw);
                            if (next != null && !Number.isFinite(next)) return;
                            if (next === (cell?.price ?? null)) return;
                            void writeCell(row.room.id, row.plan.id, date, { price: next });
                          }}
                        />
                        <div className="mt-1 flex gap-1">
                          <input
                            aria-label={t('minArrival')}
                            title={t('minArrival')}
                            type="number"
                            min={1}
                            className="w-10 rounded border border-[#D5DADF] px-1 py-px text-right"
                            placeholder={t('badgeMin')}
                            defaultValue={cell?.minStayArrival ?? ''}
                            key={`${row.key}|${date}|mina|${cell?.minStayArrival ?? ''}`}
                            onBlur={(event) => {
                              const raw = event.target.value.trim();
                              const next = raw === '' ? null : Number(raw);
                              if (next === (cell?.minStayArrival ?? null)) return;
                              void writeCell(row.room.id, row.plan.id, date, { minStayArrival: next });
                            }}
                          />
                          <input
                            aria-label={t('minThrough')}
                            title={t('minThrough')}
                            type="number"
                            min={1}
                            className="w-10 rounded border border-[#D5DADF] px-1 py-px text-right"
                            placeholder="T"
                            defaultValue={cell?.minStayThrough ?? ''}
                            key={`${row.key}|${date}|mint|${cell?.minStayThrough ?? ''}`}
                            onBlur={(event) => {
                              const raw = event.target.value.trim();
                              const next = raw === '' ? null : Number(raw);
                              if (next === (cell?.minStayThrough ?? null)) return;
                              void writeCell(row.room.id, row.plan.id, date, { minStayThrough: next });
                            }}
                          />
                          <input
                            aria-label={t('maxStay')}
                            title={t('maxStay')}
                            type="number"
                            min={1}
                            className="w-10 rounded border border-[#D5DADF] px-1 py-px text-right"
                            placeholder={t('badgeMax')}
                            defaultValue={cell?.maxStay ?? ''}
                            key={`${row.key}|${date}|max|${cell?.maxStay ?? ''}`}
                            onBlur={(event) => {
                              const raw = event.target.value.trim();
                              const next = raw === '' ? null : Number(raw);
                              if (next === (cell?.maxStay ?? null)) return;
                              void writeCell(row.room.id, row.plan.id, date, { maxStay: next });
                            }}
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap gap-0.5">
                          <span className={badgeClass(minSet)} title={t('minThrough')}>
                            {t('badgeMin')}
                            {cell?.minStayThrough != null ? ` ${cell.minStayThrough}` : ''}
                          </span>
                          <button
                            type="button"
                            className={badgeClass(Boolean(cell?.closedToArrival))}
                            title={t('cta')}
                            onClick={() =>
                              void writeCell(row.room.id, row.plan.id, date, {
                                closedToArrival: !cell?.closedToArrival,
                              })
                            }
                          >
                            {t('badgeCta')}
                          </button>
                          <button
                            type="button"
                            className={badgeClass(Boolean(cell?.closedToDeparture))}
                            title={t('ctd')}
                            onClick={() =>
                              void writeCell(row.room.id, row.plan.id, date, {
                                closedToDeparture: !cell?.closedToDeparture,
                              })
                            }
                          >
                            {t('badgeCtd')}
                          </button>
                          <button
                            type="button"
                            className={badgeClass(Boolean(cell?.stopSell))}
                            title={t('stop')}
                            onClick={() =>
                              void writeCell(row.room.id, row.plan.id, date, {
                                stopSell: !cell?.stopSell,
                              })
                            }
                          >
                            {t('badgeStop')}
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <BulkEditModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        roomTypes={roomTypes}
        ratePlans={ratePlans}
        from={from}
        to={to}
        busy={busy}
        onSubmit={async (body) => {
          setBusy(true);
          try {
            const res = await fetch('/api/master/rate-restrictions/bulk', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              showApiError(data, tc('failed'));
              return;
            }
            showSuccess(t('bulkSaved', { count: data.updated ?? 0 }));
            setBulkOpen(false);
            await load();
          } catch (e) {
            showApiError({ error: e instanceof Error ? e.message : tc('failed') });
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}

function BulkEditModal(props: {
  open: boolean;
  onClose: () => void;
  roomTypes: RoomType[];
  ratePlans: RatePlan[];
  from: string;
  to: string;
  busy: boolean;
  onSubmit: (body: {
    from: string;
    to: string;
    weekdays: number[];
    roomTypeIds: string[];
    ratePlanIds: string[];
    fields: Fields;
  }) => Promise<void>;
}) {
  const t = useTranslations('rateRestrictions');
  const tc = useTranslations('common');
  const [from, setFrom] = useState(props.from);
  const [to, setTo] = useState(props.to);
  const [weekdays, setWeekdays] = useState<number[]>(WEEKDAYS.map((day) => day.value));
  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [applyPrice, setApplyPrice] = useState(false);
  const [price, setPrice] = useState('');
  const [applyMinA, setApplyMinA] = useState(false);
  const [minA, setMinA] = useState('');
  const [clearMinA, setClearMinA] = useState(false);
  const [applyMinT, setApplyMinT] = useState(false);
  const [minT, setMinT] = useState('');
  const [clearMinT, setClearMinT] = useState(false);
  const [applyMax, setApplyMax] = useState(false);
  const [maxStay, setMaxStay] = useState('');
  const [clearMax, setClearMax] = useState(false);
  const [applyCta, setApplyCta] = useState(false);
  const [cta, setCta] = useState(false);
  const [applyCtd, setApplyCtd] = useState(false);
  const [ctd, setCtd] = useState(false);
  const [applyStop, setApplyStop] = useState(false);
  const [stop, setStop] = useState(false);

  useEffect(() => {
    if (!props.open) return;
    setFrom(props.from);
    setTo(props.to);
    setRoomIds(props.roomTypes.map((room) => room.id));
    setPlanIds(props.ratePlans.map((plan) => plan.id));
    setWeekdays(WEEKDAYS.map((day) => day.value));
  }, [props.open, props.from, props.to, props.roomTypes, props.ratePlans]);

  function toggle(list: string[], id: string, setList: (next: string[]) => void) {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  function numberOrNull(raw: string, clear: boolean): number | null | undefined {
    if (clear || raw.trim() === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
  }

  return (
    <ModalShell
      open={props.open}
      title={t('bulkEdit')}
      onClose={props.onClose}
      closeLabel={tc('close')}
      footer={
        <ModalFooter
          onCancel={props.onClose}
          onSubmit={() => {
            const fields: Fields = {};
            if (applyPrice && price.trim() !== '') fields.price = Number(price);
            if (applyMinA) fields.minStayArrival = numberOrNull(minA, clearMinA);
            if (applyMinT) fields.minStayThrough = numberOrNull(minT, clearMinT);
            if (applyMax) fields.maxStay = numberOrNull(maxStay, clearMax);
            if (applyCta) fields.closedToArrival = cta;
            if (applyCtd) fields.closedToDeparture = ctd;
            if (applyStop) fields.stopSell = stop;
            void props.onSubmit({
              from,
              to,
              weekdays,
              roomTypeIds: roomIds,
              ratePlanIds: planIds,
              fields,
            });
          }}
          busy={props.busy}
          cancelLabel={tc('cancel')}
          submitLabel={tc('save')}
        />
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <DatePicker label={t('from')} value={from} onChange={setFrom} preset="date" placeholder={tc('datePlaceholder')} />
        <DatePicker label={t('to')} value={to} onChange={setTo} preset="date" placeholder={tc('datePlaceholder')} />
      </div>
      <fieldset className="mt-3 border-0 p-0">
        <legend className="mb-1 text-[0.8125rem] font-medium text-[#34495E]">{t('weekdays')}</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => (
            <label key={day.value} className="flex items-center gap-1 text-[0.8125rem]">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={weekdays.includes(day.value)}
                onChange={() =>
                  setWeekdays((current) =>
                    current.includes(day.value)
                      ? current.filter((value) => value !== day.value)
                      : [...current, day.value],
                  )
                }
              />
              {t(day.key)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <fieldset className="border-0 p-0">
          <legend className="mb-1 text-[0.8125rem] font-medium text-[#34495E]">{t('roomType')}</legend>
          <div className="max-h-36 space-y-1 overflow-auto">
            {props.roomTypes.map((room) => (
              <label key={room.id} className="flex items-center gap-2 text-[0.8125rem]">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={roomIds.includes(room.id)}
                  onChange={() => toggle(roomIds, room.id, setRoomIds)}
                />
                {room.code} — {room.name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="border-0 p-0">
          <legend className="mb-1 text-[0.8125rem] font-medium text-[#34495E]">{t('ratePlan')}</legend>
          <div className="max-h-36 space-y-1 overflow-auto">
            {props.ratePlans.map((plan) => (
              <label key={plan.id} className="flex items-center gap-2 text-[0.8125rem]">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={planIds.includes(plan.id)}
                  onChange={() => toggle(planIds, plan.id, setPlanIds)}
                />
                {plan.code} — {plan.name}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <fieldset className="mt-3 space-y-2 border-0 p-0">
        <legend className="mb-1 text-[0.8125rem] font-medium text-[#34495E]">{t('fields')}</legend>
        <label className="flex items-center gap-2 text-[0.8125rem]">
          <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={applyPrice} onChange={(e) => setApplyPrice(e.target.checked)} />
          {t('price')}
          <Field label={t('price')} hideLabel preset="amount" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <LimitRow
          label={t('minArrival')}
          apply={applyMinA}
          onApply={setApplyMinA}
          value={minA}
          onValue={setMinA}
          clear={clearMinA}
          onClear={setClearMinA}
          clearLabel={t('clearValue')}
        />
        <LimitRow
          label={t('minThrough')}
          apply={applyMinT}
          onApply={setApplyMinT}
          value={minT}
          onValue={setMinT}
          clear={clearMinT}
          onClear={setClearMinT}
          clearLabel={t('clearValue')}
        />
        <LimitRow
          label={t('maxStay')}
          apply={applyMax}
          onApply={setApplyMax}
          value={maxStay}
          onValue={setMaxStay}
          clear={clearMax}
          onClear={setClearMax}
          clearLabel={t('clearValue')}
        />
        <BoolRow label={t('cta')} apply={applyCta} onApply={setApplyCta} value={cta} onValue={setCta} />
        <BoolRow label={t('ctd')} apply={applyCtd} onApply={setApplyCtd} value={ctd} onValue={setCtd} />
        <BoolRow label={t('stop')} apply={applyStop} onApply={setApplyStop} value={stop} onValue={setStop} />
      </fieldset>
    </ModalShell>
  );
}

function LimitRow(props: {
  label: string;
  apply: boolean;
  onApply: (value: boolean) => void;
  value: string;
  onValue: (value: string) => void;
  clear: boolean;
  onClear: (value: boolean) => void;
  clearLabel: string;
}) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
      <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={props.apply} onChange={(e) => props.onApply(e.target.checked)} />
      {props.label}
      <input
        type="number"
        min={1}
        className="w-16 rounded border border-[#D5DADF] px-1 py-0.5"
        value={props.value}
        onChange={(e) => props.onValue(e.target.value)}
        disabled={props.clear}
      />
      <span className="inline-flex items-center gap-1">
        <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={props.clear} onChange={(e) => props.onClear(e.target.checked)} />
        {props.clearLabel}
      </span>
    </label>
  );
}

function BoolRow(props: {
  label: string;
  apply: boolean;
  onApply: (value: boolean) => void;
  value: boolean;
  onValue: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[0.8125rem]">
      <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={props.apply} onChange={(e) => props.onApply(e.target.checked)} />
      {props.label}
      <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={props.value} onChange={(e) => props.onValue(e.target.checked)} />
    </label>
  );
}
