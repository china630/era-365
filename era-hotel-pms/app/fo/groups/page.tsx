'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { bakuDateDisplay, todayBakuYmd } from '@era/satellite-kit/time';
import {
  CatalogField,
  DatePicker,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  FilterChips,
  LIST_PAGE_SHELL_CLASS,
  ListPaginationFooter,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  useDebouncedValue,
} from '@era/satellite-kit/ui';
import { HotelDataGrid } from '@/components/HotelDataGrid';
import GroupBookingModal from '@/components/GroupBookingModal';
import ReservationCardModal from '@/components/ReservationCardModal';
import { useAuth } from '@/hooks/useAuth';
import { useListPaginationLabels } from '@/hooks/useListPaginationLabels';
import { PERMISSIONS } from '@/lib/auth/permissions';
import {
  GROUP_LIST_QUEUES,
  groupMatchesQueue,
  groupStayOverlapsRange,
  presentGroupRow,
  type GroupListQueue,
  type GroupListSource,
  type GroupListView,
} from '@/lib/group-reservation-list';

const ROW_BG: Record<string, string> = {
  IN_HOUSE: 'bg-amber-50',
  CONFIRMED: 'bg-white',
  OPTION: 'bg-slate-50',
  CHECKED_OUT: 'bg-[#EBEDF0]',
  CANCELLED: 'bg-rose-50/50',
  NO_SHOW: 'bg-rose-50',
};

export default function GroupReservationsPage() {
  const { can } = useAuth();
  const t = useTranslations('groupReservations');
  const tRes = useTranslations('reservationStatus');
  const tn = useTranslations('nav');
  const tc = useTranslations('common');
  const paginationLabels = useListPaginationLabels();
  const searchParams = useSearchParams();
  const qFromUrl = searchParams.get('q') ?? '';
  const [rows, setRows] = useState<GroupListSource[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [cardId, setCardId] = useState<string | null>(null);
  const [q, setQ] = useState(qFromUrl);
  const [agency, setAgency] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [queue, setQueue] = useState<GroupListQueue>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [sortKey, setSortKey] = useState('stay');
  const [sortDir, setSortDir] = useState<'asc' | 'desc' | ''>('asc');
  const debouncedQ = useDebouncedValue(q, 300);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/reservation-groups');
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc('loadError'));
        return;
      }
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      showApiError({ error: e instanceof Error ? e.message : tc('loadError') });
    }
  }, [tc]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setQ(qFromUrl);
  }, [qFromUrl]);

  const agencyOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of rows) {
      if (!row.agency?.code) continue;
      seen.set(row.agency.code, row.agency.name || row.agency.code);
    }
    return [...seen.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, name]) => ({ value: code, label: name === code ? code : `${code} — ${name}` }));
  }, [rows]);

  const filtered = useMemo(() => {
    const today = todayBakuYmd();
    const needle = debouncedQ.trim().toLowerCase();
    const views = rows
      .filter((row) => {
        if (agency && row.agency?.code !== agency) return false;
        if (!groupMatchesQueue(row, queue, today)) return false;
        return true;
      })
      .map((row) => presentGroupRow(row))
      .filter((view) => groupStayOverlapsRange(view, dateFrom, dateTo))
      .filter((view) => !needle || view.search.includes(needle));
    if (!sortKey || !sortDir) return views;
    const dir = sortDir === 'asc' ? 1 : -1;
    const value = (view: GroupListView): string | number => {
      if (sortKey === 'responsible') return view.responsible ?? '';
      if (sortKey === 'party') return view.party;
      if (sortKey === 'stay') return view.checkIn;
      if (sortKey === 'rooms') return view.rooms;
      if (sortKey === 'status') return view.status;
      if (sortKey === 'balance') return view.balance ?? 0;
      return view.title;
    };
    return [...views].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (typeof left === 'number' && typeof right === 'number') return (left - right) * dir;
      return String(left).localeCompare(String(right)) * dir;
    });
  }, [rows, debouncedQ, agency, dateFrom, dateTo, queue, sortKey, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, agency, dateFrom, dateTo, queue]);

  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  if (!can(PERMISSIONS.RESERVATIONS_READ)) {
    return <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tc('accessDenied')}</p>;
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <div className="mb-4 shrink-0">
        <PageHeader
          title={t('title')}
          actions={
            can(PERMISSIONS.RESERVATIONS_WRITE) ? (
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                {tn('groupBooking')}
              </button>
            ) : undefined
          }
        />
      </div>
      <div className="mb-3 shrink-0">
        <FilterChips
          ariaLabel={t('queues')}
          value={queue}
          onChange={(code) => setQueue(code as GroupListQueue)}
          items={GROUP_LIST_QUEUES.map((code) => ({
            id: code,
            label: t(`queue.${code}`),
          }))}
        />
      </div>
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc('filterReset')}
            onReset={() => {
              setQ('');
              setAgency('');
              setDateFrom('');
              setDateTo('');
              setQueue('all');
            }}
          >
            <Field label={tc('search')} preset="longText" value={q} onChange={(e) => setQ(e.target.value)} />
            <CatalogField
              kind="SEARCHABLE"
              label={t('agency')}
              value={agency}
              onChange={(v) => setAgency(String(Array.isArray(v) ? (v[0] ?? '') : v))}
              options={agencyOptions}
              emptyLabel={tc('all')}
            />
            <DatePicker
              label={tc('from')}
              value={dateFrom}
              onChange={setDateFrom}
              placeholder={tc('datePlaceholder')}
              openCalendarLabel={tc('openCalendar')}
            />
            <DatePicker
              label={tc('to')}
              value={dateTo}
              onChange={setDateTo}
              placeholder={tc('datePlaceholder')}
              openCalendarLabel={tc('openCalendar')}
            />
          </EraListFilterBar>
        }
        table={
          <div className="flex min-h-0 flex-1 flex-col">
            <HotelDataGrid<GroupListView & Record<string, unknown>>
              columns={[
                {
                  key: 'group',
                  header: t('group'),
                  sortable: true,
                  sortValue: (row) => row.title,
                  render: (row) => (
                    <span className="inline-flex min-w-0 max-w-[18rem] items-baseline gap-2">
                      <span className="truncate font-medium">{row.title}</span>
                      {row.codeLine ? (
                        <span className={`shrink-0 font-mono text-[0.6875rem] ${TEXT_MUTED_CLASS}`}>{row.codeLine}</span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'responsible',
                  header: t('responsible'),
                  sortable: true,
                  sortValue: (row) => row.responsible ?? '',
                  className: 'max-w-[14rem] truncate whitespace-nowrap',
                  render: (row) => (
                    <span data-testid="group-responsible" className="truncate">
                      {row.responsible ?? '—'}
                    </span>
                  ),
                },
                {
                  key: 'party',
                  header: t('party'),
                  sortable: true,
                  sortValue: (row) => row.party,
                  className: 'max-w-[16rem] truncate whitespace-nowrap',
                  render: (row) => row.party || '—',
                },
                {
                  key: 'stay',
                  header: t('stay'),
                  sortable: true,
                  sortValue: (row) => row.checkIn,
                  className: 'whitespace-nowrap',
                  render: (row) =>
                    row.checkIn ? (
                      <span>
                        {bakuDateDisplay(row.checkIn)}
                        {' – '}
                        {bakuDateDisplay(row.checkOut || row.checkIn)}
                        <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{t('nights', { count: row.nights })}</span>
                      </span>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'rooms',
                  header: t('rooms'),
                  sortable: true,
                  sortValue: (row) => row.rooms,
                  className: 'whitespace-nowrap tabular-nums',
                  render: (row) => <span data-testid="group-rooms-count">{String(row.rooms)}</span>,
                },
                {
                  key: 'status',
                  header: t('status'),
                  sortable: true,
                  sortValue: (row) => row.status,
                  className: 'whitespace-nowrap',
                  render: (row) => tRes(row.status),
                },
                {
                  key: 'balance',
                  header: t('balance'),
                  sortable: true,
                  sortValue: (row) => row.balance ?? 0,
                  className: 'whitespace-nowrap tabular-nums',
                  render: (row) => (
                    <span>
                      {row.balance != null ? row.balance.toFixed(2) : '—'}
                      {row.total != null ? (
                        <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{row.total.toFixed(2)}</span>
                      ) : null}
                    </span>
                  ),
                },
              ]}
              rows={pageRows as (GroupListView & Record<string, unknown>)[]}
              rowKey={(row) => row.id}
              sort={sortKey && sortDir ? { key: sortKey, dir: sortDir } : null}
              onSortChange={(next) => {
                setSortKey(next.key);
                setSortDir(next.dir);
              }}
              onRowClick={(row) => {
                if (row.openStayId) setCardId(row.openStayId);
              }}
              emptyMessage={tc('empty')}
              pagination={false}
              paginationMode="server"
              embedded
              rowClassName={(row) => ROW_BG[row.status] ?? ''}
            />
          </div>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            labels={paginationLabels}
          />
        }
      />
      <GroupBookingModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={({ firstStayId }) => {
          void load();
          if (firstStayId) setCardId(firstStayId);
        }}
      />
      <ReservationCardModal
        open={Boolean(cardId)}
        reservationId={cardId}
        initialGroupMaster
        onBookingChanged={() => void load()}
        onClose={() => {
          setCardId(null);
          void load();
        }}
      />
    </div>
  );
}
