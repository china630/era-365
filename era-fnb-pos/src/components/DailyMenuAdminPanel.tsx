'use client';

import { bakuCivilUtcDate, todayBakuYmd } from '@era/satellite-kit/time';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { DatePicker, FieldRow } from '@era/satellite-kit/ui';
import { MODAL_INPUT_CLASS } from '@/lib/design-system';

type MenuItem = { id: string; plu: string; name: string; category: { name: string } };
type OutletRow = { id: string; code: string; name: string };

export default function DailyMenuAdminPanel() {
  const t = useTranslations('admin.dailyMenu');
  const tc = useTranslations('common');

  const [date, setDate] = useState(todayBakuYmd);
  const [outlets, setOutlets] = useState<OutletRow[]>([]);
  const [outletCode, setOutletCode] = useState('');
  const [allItems, setAllItems] = useState<MenuItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const outletsRes = await fetch('/api/outlets');
    const outletsData = await outletsRes.json().catch(() => ({}));
    const list = Array.isArray(outletsData.outlets) ? (outletsData.outlets as OutletRow[]) : [];
    setOutlets(list);
    const code =
      outletCode ||
      list.find((o) => o.id === outletsData.selectedOutletId)?.code ||
      list[0]?.code ||
      '';
    if (code && code !== outletCode) setOutletCode(code);
    if (!code) {
      setAllItems([]);
      setSelected(new Set());
      return;
    }
    const qs = new URLSearchParams({ date });
    qs.set('outletCode', code);
    const [menuRes, boardRes] = await Promise.all([
      fetch(`/api/menu?outletCode=${encodeURIComponent(code)}`),
      fetch(`/api/admin/daily-menu?${qs.toString()}`),
    ]);
    const menu = await menuRes.json();
    const board = await boardRes.json();
    const flat: MenuItem[] = [];
    if (Array.isArray(menu)) {
      for (const cat of menu) {
        for (const item of cat.items ?? []) {
          flat.push({ ...item, category: { name: cat.name } });
        }
      }
    }
    setAllItems(flat);
    setSelected(new Set((board.entries ?? []).map((e: { menuItemId: string }) => e.menuItemId)));
  }, [date, outletCode]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setMsg(null);
    try {
      const res = await fetch('/api/admin/daily-menu', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, outletCode, menuItemIds: [...selected] }),
      });
      const json = await res.json();
      setMsg(
        res.ok
          ? t('saved', { count: json.count })
          : json.error ?? tc('error'),
      );
    } catch (e) {
      setMsg(tc('error'));
    }
  }

  async function copyYesterday() {
    setMsg(null);
    try {
      const y = bakuCivilUtcDate(date);
      y.setUTCDate(y.getUTCDate() - 1);
      const res = await fetch('/api/admin/daily-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outletCode,
          fromDate: y.toISOString().slice(0, 10),
          toDate: date,
        }),
      });
      const json = await res.json();
      setMsg(res.ok ? t('copied', { copied: json.copied }) : json.error ?? tc('error'));
      await load();
    } catch {
      setMsg(tc('error'));
    }
  }

  return (
    <div className="space-y-4">
      <FieldRow cols={2} className="items-end">
        <DatePicker
          label={t('date')}
          value={date}
          onChange={setDate}
          placeholder={tc('datePlaceholder')}
        />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#7F8C8D]">{t('outlet')}</span>
          <select
            className={MODAL_INPUT_CLASS}
            value={outletCode}
            onChange={(e) => setOutletCode(e.target.value)}
          >
            {outlets.map((o) => (
              <option key={o.id} value={o.code}>
                {o.name} ({o.code})
              </option>
            ))}
          </select>
        </label>
      </FieldRow>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded bg-[#2980B9] px-3 py-1 text-white text-sm" onClick={() => void save()}>
          {t('saveBoard')}
        </button>
        <button type="button" className="rounded border px-3 py-1 text-sm" onClick={() => void copyYesterday()}>
          {t('copyYesterday')}
        </button>
        <a className="text-sm text-[#2980B9] underline self-center" href="/menu/today" target="_blank" rel="noreferrer">
          {t('guestQrMenu')}
        </a>
      </div>
      {msg ? <p className="text-sm text-[#2C3E50]">{msg}</p> : null}
      <ul className="max-h-[60vh] overflow-auto border rounded divide-y">
        {allItems.map((item) => (
          <li key={item.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={selected.has(item.id)}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) next.add(item.id);
                else next.delete(item.id);
                setSelected(next);
              }}
            />
            <span className="text-[#7F8C8D]">{item.category.name}</span>
            <span>{item.name}</span>
            <span className="text-[#7F8C8D]">{item.plu}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}