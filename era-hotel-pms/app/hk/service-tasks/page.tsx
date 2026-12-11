'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_SHELL_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  FORM_INPUT_CLASS,
  MODAL_CHECKBOX_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from '@era/satellite-kit/ui';

type TaskType = 'HOUSEKEEPING' | 'MAINTENANCE' | 'GUEST_SERVICE' | 'INSPECTION';
type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

type ChecklistItem = { id: string; label: string; required: boolean };

type TaskRow = {
  id: string;
  type: TaskType;
  title: string;
  description: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: TaskStatus;
  assigneeId: string | null;
  slaBreached: boolean;
  checklistItems: ChecklistItem[];
  checklistState: Record<string, boolean>;
  progress: { done: number; total: number };
  photoKeys: string[];
};

type TemplateRow = {
  id: string;
  code: string;
  name: string;
  taskType: TaskType;
  defaultSlaMinutes: number | null;
  items: ChecklistItem[];
  isActive: boolean;
};

type Metrics = {
  open: number;
  inProgress: number;
  breached: number;
  completedOnTime: number;
  completedLate: number;
};

const TYPES: TaskType[] = ['HOUSEKEEPING', 'MAINTENANCE', 'GUEST_SERVICE', 'INSPECTION'];
const STATUSES: TaskStatus[] = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

async function readJson(res: Response) {
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export default function ServiceTasksPage() {
  const t = useTranslations('serviceTasks');
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [slaFilter, setSlaFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('HOUSEKEEPING');
  const [roomId, setRoomId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [photoKey, setPhotoKey] = useState('');
  const [tplCode, setTplCode] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplType, setTplType] = useState<TaskType>('HOUSEKEEPING');
  const [tplLabel, setTplLabel] = useState('');
  const [tplRequired, setTplRequired] = useState(true);
  const [tplItems, setTplItems] = useState<ChecklistItem[]>([]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (typeFilter) params.set('type', typeFilter);
    if (slaFilter) params.set('slaBreached', slaFilter);
    const query = params.toString();
    const [board, summary, catalog] = await Promise.all([
      fetch(`/api/service-tasks${query ? `?${query}` : ''}`),
      fetch('/api/service-tasks/metrics'),
      fetch('/api/service-tasks/templates'),
    ]);
    const boardBody = await readJson(board);
    const summaryBody = await readJson(summary);
    const catalogBody = await readJson(catalog);
    if (!board.ok) showApiError(boardBody.json, t('title'));
    else setTasks(Array.isArray(boardBody.json) ? boardBody.json : []);
    if (summary.ok) setMetrics(summaryBody.json as Metrics);
    if (catalog.ok) setTemplates(Array.isArray(catalogBody.json) ? catalogBody.json : []);
  }, [slaFilter, t, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = tasks.find((row) => row.id === selectedId) ?? null;

  async function createTask() {
    const res = await fetch('/api/service-tasks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: taskType,
        title,
        roomId: roomId || null,
        templateId: templateId || null,
      }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    setTitle('');
    await load();
  }

  async function setStatus(id: string, status: TaskStatus) {
    const res = await fetch(`/api/service-tasks/${id}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    await load();
  }

  async function toggleItem(id: string, itemId: string, done: boolean) {
    const res = await fetch(`/api/service-tasks/${id}/checklist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ itemId, done }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    await load();
  }

  async function attachPhoto(id: string) {
    const res = await fetch(`/api/service-tasks/${id}/photos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: photoKey }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    setPhotoKey('');
    await load();
  }

  async function syncNow() {
    const res = await fetch('/api/service-tasks/sync', { method: 'POST' });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    await load();
  }

  async function saveTemplate() {
    const res = await fetch('/api/service-tasks/templates', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code: tplCode,
        name: tplName,
        taskType: tplType,
        items: tplItems,
      }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      showApiError(body.json, t('title'));
      return;
    }
    setTplCode('');
    setTplName('');
    setTplItems([]);
    await load();
  }

  async function retireTemplate(id: string) {
    const res = await fetch(`/api/service-tasks/templates/${id}`, { method: 'DELETE' });
    const body = await readJson(res);
    if (!res.ok) showApiError(body.json, t('title'));
    else await load();
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t('title')} subtitle={t('hint')} />
      {metrics ? (
        <div className={`${CARD_CONTAINER_CLASS} flex flex-wrap gap-4 p-4 text-sm`}>
          <span>{t('metricsOpen')}: {metrics.open}</span>
          <span>{t('metricsProgress')}: {metrics.inProgress}</span>
          <span>{t('metricsBreached')}: {metrics.breached}</span>
          <span>{t('metricsOnTime')}: {metrics.completedOnTime}</span>
          <span>{t('metricsLate')}: {metrics.completedLate}</span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          {t('type')}
          <select className={FORM_INPUT_CLASS} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">{t('typeAll')}</option>
            {TYPES.map((value) => (
              <option key={value} value={value}>{t(`type${value}`)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          {t('filterSla')}
          <select className={FORM_INPUT_CLASS} value={slaFilter} onChange={(e) => setSlaFilter(e.target.value)}>
            <option value="">{t('filterAllSla')}</option>
            <option value="true">{t('slaBreached')}</option>
            <option value="false">{t('slaOk')}</option>
          </select>
        </label>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void syncNow()}>
          {t('sync')}
        </button>
      </div>
      <div className={`${CARD_CONTAINER_CLASS} grid gap-3 p-4 md:grid-cols-4`}>
        <input className={FORM_INPUT_CLASS} value={title} placeholder={t('titleField')} onChange={(e) => setTitle(e.target.value)} />
        <select className={FORM_INPUT_CLASS} value={taskType} onChange={(e) => setTaskType(e.target.value as TaskType)}>
          {TYPES.map((value) => (
            <option key={value} value={value}>{t(`type${value}`)}</option>
          ))}
        </select>
        <input className={FORM_INPUT_CLASS} value={roomId} placeholder={t('room')} onChange={(e) => setRoomId(e.target.value)} />
        <select className={FORM_INPUT_CLASS} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">{t('noChecklist')}</option>
          {templates.filter((row) => row.isActive && row.taskType === taskType).map((row) => (
            <option key={row.id} value={row.id}>{row.name}</option>
          ))}
        </select>
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={!title.trim()} onClick={() => void createTask()}>
          {t('create')}
        </button>
      </div>
      <div className={DATA_TABLE_SHELL_CLASS}>
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('titleField')}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('type')}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('status')}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t('checklist')}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>SLA</th>
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 ? (
              <tr className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS} colSpan={5}>{t('empty')}</td>
              </tr>
            ) : tasks.map((row) => (
              <tr key={row.id} className={DATA_TABLE_TR_CLASS} onClick={() => setSelectedId(row.id)}>
                <td className={DATA_TABLE_TD_CLASS}>{row.title}</td>
                <td className={DATA_TABLE_TD_CLASS}>{t(`type${row.type}`)}</td>
                <td className={DATA_TABLE_TD_CLASS}>{t(`status${row.status}`)}</td>
                <td className={DATA_TABLE_TD_CLASS}>{t('checklistProgress', row.progress)}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.slaBreached ? t('slaBreached') : t('slaOk')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected ? (
        <div className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
          <h2 className="text-base font-semibold">{selected.title}</h2>
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((value) => (
              <button key={value} type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void setStatus(selected.id, value)}>
                {t(`status${value}`)}
              </button>
            ))}
          </div>
          <div>
            <h3 className="text-sm font-medium">{t('checklist')}</h3>
            {selected.checklistItems.length === 0 ? <p className="text-sm">{t('noChecklist')}</p> : selected.checklistItems.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={selected.checklistState[item.id] === true}
                  onChange={(e) => void toggleItem(selected.id, item.id, e.target.checked)}
                />
                <span>{item.label}{item.required ? ' *' : ''}</span>
              </label>
            ))}
          </div>
          <div>
            <h3 className="text-sm font-medium">{t('photos')}</h3>
            {selected.photoKeys.length === 0 ? <p className="text-sm">{t('noPhotos')}</p> : (
              <ul className="text-sm">
                {selected.photoKeys.map((key) => <li key={key}>{key}</li>)}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <input className={FORM_INPUT_CLASS} value={photoKey} placeholder={t('photoKey')} onChange={(e) => setPhotoKey(e.target.value)} />
              <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={!photoKey.trim()} onClick={() => void attachPhoto(selected.id)}>
                {t('addPhoto')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <h2 className="text-base font-semibold">{t('templates')}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <input className={FORM_INPUT_CLASS} value={tplCode} placeholder={t('templateCode')} onChange={(e) => setTplCode(e.target.value.toUpperCase())} />
          <input className={FORM_INPUT_CLASS} value={tplName} placeholder={t('templateName')} onChange={(e) => setTplName(e.target.value)} />
          <select className={FORM_INPUT_CLASS} value={tplType} onChange={(e) => setTplType(e.target.value as TaskType)}>
            {TYPES.map((value) => (
              <option key={value} value={value}>{t(`type${value}`)}</option>
            ))}
          </select>
          <input className={FORM_INPUT_CLASS} value={tplLabel} placeholder={t('templateItem')} onChange={(e) => setTplLabel(e.target.value)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className={MODAL_CHECKBOX_CLASS} checked={tplRequired} onChange={(e) => setTplRequired(e.target.checked)} />
            {t('templateRequired')}
          </label>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              const label = tplLabel.trim();
              if (!label) return;
              setTplItems((items) => [...items, { id: `item-${items.length + 1}`, label, required: tplRequired }]);
              setTplLabel('');
            }}
          >
            {t('addItem')}
          </button>
        </div>
        <ul className="text-sm">
          {tplItems.map((item) => <li key={item.id}>{item.label}{item.required ? ' *' : ''}</li>)}
        </ul>
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={!tplCode || !tplName} onClick={() => void saveTemplate()}>
          {t('createTemplate')}
        </button>
        <ul className="text-sm">
          {templates.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-1">
              <span>{row.code} — {row.name} ({t(`type${row.taskType}`)}) {row.isActive ? t('active') : t('inactive')}</span>
              {row.isActive ? (
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void retireTemplate(row.id)}>
                  {t('retire')}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
