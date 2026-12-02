import { ConnectorService } from '../bindings/era/lab-connector/internal/app';

export async function fetchLabOrders(filter: {
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
  room?: string;
  modality?: string;
  criticalOnly?: boolean;
  status?: string;
}): Promise<{ data: any[]; total: number; page: number; pageSize: number; offline?: boolean; cachedAt?: string; error?: string }> {
  const raw = await ConnectorService.ListLabOrdersJSON(JSON.stringify({
    page: filter.page || 1,
    pageSize: filter.pageSize || 25,
    dateFrom: filter.dateFrom || '',
    dateTo: filter.dateTo || '',
    q: filter.q || '',
    room: filter.room || '',
    modality: filter.modality || '',
    criticalOnly: !!filter.criticalOnly,
    status: filter.status === 'all' ? '' : (filter.status || ''),
  }));
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (parsed?.error && !Array.isArray(parsed?.data)) {
    return { data: [], total: 0, page: 1, pageSize: 25, offline: true, error: String(parsed.error) };
  }
  const data = Array.isArray(parsed?.data) ? parsed.data : [];
  return {
    data,
    total: parsed?.total ?? data.length,
    page: parsed?.page ?? 1,
    pageSize: parsed?.pageSize ?? 25,
    offline: !!parsed?.offline,
    cachedAt: parsed?.cachedAt,
  };
}

export async function fetchLabs(): Promise<any[]> {
  const raw = await ConnectorService.ListLabs();
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return parsed?.connectors || parsed?.data || [];
}

export { ConnectorService };
