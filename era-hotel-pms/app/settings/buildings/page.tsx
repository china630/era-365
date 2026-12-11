'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  Field,
  FieldRow,
  FieldSelect,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { EraModal, EraModalFooter } from '@/components/EraModal';

type Building = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  floorsCount: number | null;
  address: string | null;
  photoUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  serviceStatus: 'ACTIVE' | 'OOS' | 'OOO';
  statusReason: string | null;
  statusFrom: string | null;
  statusTo: string | null;
};

type StatusResult = {
  building: Building;
  updatedRooms: number;
  occupied: Array<{ roomNumber: string }>;
  skippedManual: Array<{ roomNumber: string }>;
};

const emptyForm = {
  code: '',
  name: '',
  description: '',
  floorsCount: '',
  address: '',
  photoUrl: '',
  sortOrder: '0',
};

function ymd(value: string | null): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export default function BuildingsPage() {
  const t = useTranslations('buildings');
  const [rows, setRows] = useState<Building[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Building | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState<'ACTIVE' | 'OOS' | 'OOO'>('ACTIVE');
  const [reason, setReason] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/buildings');
    const data = await res.json().catch(() => []);
    if (!res.ok) {
      showApiError(data, t('loadFailed'));
      return;
    }
    setRows(Array.isArray(data) ? data : []);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setStatus('ACTIVE');
    setReason('');
    setFrom('');
    setTo('');
    setNotice('');
    setOpen(true);
  }

  function openEdit(row: Building) {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      description: row.description ?? '',
      floorsCount: row.floorsCount == null ? '' : String(row.floorsCount),
      address: row.address ?? '',
      photoUrl: row.photoUrl ?? '',
      sortOrder: String(row.sortOrder ?? 0),
    });
    setStatus(row.serviceStatus);
    setReason(row.statusReason ?? '');
    setFrom(ymd(row.statusFrom));
    setTo(ymd(row.statusTo));
    setNotice('');
    setOpen(true);
  }

  async function saveProfile() {
    setBusy(true);
    try {
      const body = {
        code: form.code,
        name: form.name,
        description: form.description || null,
        floorsCount: form.floorsCount ? Number(form.floorsCount) : null,
        address: form.address || null,
        photoUrl: form.photoUrl || null,
        sortOrder: Number(form.sortOrder || 0),
      };
      const res = await fetch(editing ? `/api/admin/buildings/${editing.id}` : '/api/admin/buildings', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t('saveFailed'));
        return;
      }
      showSuccess(t('saved'));
      setOpen(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveStatus() {
    if (!editing) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/buildings/${editing.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceStatus: status,
          statusReason: reason || null,
          statusFrom: from || null,
          statusTo: to || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as StatusResult & { error?: string };
      if (!res.ok) {
        showApiError(data, t('statusFailed'));
        return;
      }
      const occupied = data.occupied?.map((row) => row.roomNumber).join(', ');
      const skipped = data.skippedManual?.map((row) => row.roomNumber).join(', ');
      setNotice(
        [
          t('statusApplied', { count: data.updatedRooms ?? 0 }),
          occupied ? t('occupiedWarning', { rooms: occupied }) : '',
          skipped ? t('manualSkipped', { rooms: skipped }) : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      showSuccess(t('statusSaved'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function retire(row: Building) {
    const res = await fetch(`/api/admin/buildings/${row.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t('saveFailed'));
      return;
    }
    showSuccess(t('retired'));
    await load();
  }

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <section className={`${CARD_CONTAINER_CLASS} p-4`}>
        <div className="mb-3 flex justify-end">
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openNew}>
            {t('add')}
          </button>
        </div>
        <div className={DATA_TABLE_VIEWPORT_CLASS}>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('code')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('name')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('floors')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('status')}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{row.code}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.floorsCount ?? '—'}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <span className="rounded bg-[#F4F6F7] px-2 py-0.5 text-[12px]">{t(`status_${row.serviceStatus}`)}</span>
                    {!row.isActive ? <span className="ml-2 text-[#7F8C8D]">{t('inactive')}</span> : null}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => openEdit(row)}>
                      {t('edit')}
                    </button>
                    {row.isActive ? (
                      <button type="button" className={`${SECONDARY_BUTTON_CLASS} ml-2`} onClick={() => void retire(row)}>
                        {t('retire')}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <EraModal
        open={open}
        title={editing ? t('edit') : t('add')}
        onClose={() => setOpen(false)}
        footer={<EraModalFooter onCancel={() => setOpen(false)} busy={busy} submitLabel={t('close')} onSubmit={() => setOpen(false)} />}
      >
        <div className={FORM_STACK_CLASS}>
          <FieldRow cols={2}>
            <Field label={t('code')} preset="code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            <Field label={t('name')} preset="shortText" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </FieldRow>
          <Field label={t('description')} preset="longText" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <FieldRow cols={3}>
            <Field label={t('floors')} preset="count" type="number" value={form.floorsCount} onChange={(e) => setForm({ ...form, floorsCount: e.target.value })} />
            <Field label={t('sort')} preset="count" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
            <Field label={t('photo')} preset="longText" value={form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })} />
          </FieldRow>
          <Field label={t('address')} preset="longText" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void saveProfile()}>
            {t('save')}
          </button>
          {editing ? (
            <div className="space-y-2 border-t border-[#E5E8E8] pt-3">
              <FieldSelect label={t('status')} preset="selectWide" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="ACTIVE">{t('status_ACTIVE')}</option>
                <option value="OOS">{t('status_OOS')}</option>
                <option value="OOO">{t('status_OOO')}</option>
              </FieldSelect>
              <Field label={t('reason')} preset="longText" value={reason} onChange={(e) => setReason(e.target.value)} />
              <FieldRow cols={2}>
                <Field label={t('from')} preset="shortText" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                <Field label={t('to')} preset="shortText" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </FieldRow>
              <p className="text-[12px] text-[#7F8C8D]">{t('statusHint')}</p>
              {notice ? <p className="text-[13px] text-[#34495E]">{notice}</p> : null}
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={() => void saveStatus()}>
                {t('applyStatus')}
              </button>
            </div>
          ) : null}
        </div>
      </EraModal>
    </>
  );
}
