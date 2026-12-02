import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { WML } from '@wailsio/runtime';
import { ConnectorService } from '../bindings/era/lab-connector/internal/app';
import { OrderWorkflowModal } from './components/OrderWorkflowModal';
import { fetchLabOrders, fetchLabs } from './api';
import type { Lang, MsgKey } from './i18n';
import { t } from './i18n';
import { UpdateBanner } from './components/UpdateBanner';
import { UpdateConfirmModal } from './components/UpdateConfirmModal';
import { AnalysesEra } from './screens/AnalysesEra';
import { AuditScreen } from './screens/Audit';
import { LabScreen } from './screens/Lab';
import { LoginScreen } from './screens/LoginScreen';
import { QueueScreen } from './screens/Queue';
import './ui/tokens.css';

type Screen = 'analyses' | 'unmatched' | 'devices' | 'settings' | 'service' | 'capture';

function todayYmd(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function fmtLocal(iso: string, tz: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d).replace(',', '');
  } catch {
    return iso;
  }
}

function App() {
  const [lang, setLang] = useState<Lang>('az');
  const [tz, setTz] = useState('Asia/Baku');
  const [screen, setScreen] = useState<Screen>('analyses');
  const [version, setVersion] = useState('0.4.0');
  const [updateBanner, setUpdateBanner] = useState<any>({ visible: false });
  const [updateModal, setUpdateModal] = useState(false);
  const [updateToast, setUpdateToast] = useState('');
  const [service, setService] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [sessionReady, setSessionReady] = useState(false);
  /** When true, user skipped ERA login and uses capture-only UI (receive still works). */
  const [captureOnly, setCaptureOnly] = useState(false);
  const [loginForm, setLoginForm] = useState({ login: '', password: '', orgNo: '' });
  const [pairCode, setPairCode] = useState('');
  const [newLabName, setNewLabName] = useState('');
  const [eraOrders, setEraOrders] = useState<any[]>([]);
  const [eraDevices, setEraDevices] = useState<Array<{ id: string; name: string }>>([]);
  const [summary, setSummary] = useState<{ state?: string; listening?: number; total?: number; paused?: boolean }>({});
  const [patients, setPatients] = useState<any[]>([]);
  const [page, setPage] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [modal, setModal] = useState<any | null>(null);
  const [pauseDialog, setPauseDialog] = useState(false);
  const [pinForm, setPinForm] = useState({ open: false as false | 'change' | 'remove', current: '', next: '', repeat: '' });
  const [unmatched, setUnmatched] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [captureCfg, setCaptureCfg] = useState<any>(null);
  const [packets, setPackets] = useState<any[]>([]);
  const [logTail, setLogTail] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [device, setDevice] = useState('');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [room, setRoom] = useState('');
  const [modality, setModality] = useState('');
  const [dateFrom, setDateFrom] = useState(() => todayYmd('Asia/Baku'));
  const [dateTo, setDateTo] = useState(() => todayYmd('Asia/Baku'));
  const [idTrial, setIdTrial] = useState({ raw: '', canon: '', status: '', display: '' });
  const [msg, setMsg] = useState('');
  const [queryLive, setQueryLive] = useState('');
  const [queueCount, setQueueCount] = useState(0);
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [auditItems, setAuditItems] = useState<any[]>([]);
  const [auditFilter, setAuditFilter] = useState({ dateFrom: '', user: '', orderId: '' });
  const [deletePin, setDeletePin] = useState('');
  const [workflowOrderId, setWorkflowOrderId] = useState<string | null>(null);
  const [eraOffline, setEraOffline] = useState(false);
  const [eraCachedAt, setEraCachedAt] = useState('');
  const [orderBadges, setOrderBadges] = useState<Record<string, string>>({});
  const [showCaptureList, setShowCaptureList] = useState(false);
  const [labs, setLabs] = useState<any[]>([]);

  const tr = useCallback((k: MsgKey) => t(lang, k), [lang]);
  const isLoggedIn = !!(session && (session.loggedIn === true || (session as any).LoggedIn === true));

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(queryLive), 250);
    return () => window.clearTimeout(id);
  }, [queryLive]);

  const pinMsg = (code?: string) => {
    if (code === 'wrong_pin') return tr('pinWrong');
    if (code === 'pin_locked') return tr('pinLocked');
    if (code === 'pin_mismatch') return tr('pinMismatch');
    if (code === 'invalid_pin') return tr('pinInvalid');
    return code || '';
  };

  const askPause = () => {
    if (summary.paused) {
      void ConnectorService.ResumeReceiving().then(() => refresh());
      return;
    }
    setPauseDialog(true);
  };

  const resolvePause = (confirmed: boolean) => {
    setPauseDialog(false);
    void ConnectorService.ResolvePauseConfirm(confirmed).then(() => refresh());
  };

  const refresh = useCallback(async () => {
    try {
      // Session first so login gate never waits on slower list calls.
      let sess: any = { loggedIn: false };
      try {
        sess = (await ConnectorService.Session()) ?? { loggedIn: false };
      } catch {
        sess = { loggedIn: false };
      }
      setSession(sess);
      setSessionReady(true);
      if (sess?.loggedIn) setCaptureOnly(false);

      const [sum, st, cfg, act, pinOn, pausePend, qsum] = await Promise.all([
        ConnectorService.GetStatusSummary(),
        ConnectorService.GetSettings(),
        ConnectorService.GetCaptureConfig(),
        ConnectorService.ServiceActive(),
        ConnectorService.HasServicePIN(),
        ConnectorService.PauseConfirmPending(),
        ConnectorService.QueueSummary().catch(() => ({ pending: 0 })),
      ]);
      setSummary(sum ?? {});
      setHasPin(!!pinOn);
      setQueueCount((qsum as any)?.pending ?? 0);
      if (sess && !loginForm.login) {
        setLoginForm((f) => ({
          ...f,
          login: (st as any)?.era?.login || f.login,
          orgNo: sess.orgNo || (st as any)?.era?.orgNo || f.orgNo,
        }));
      }
      if (pausePend) setPauseDialog(true);
      if (st) {
        setSettings(st);
        if (st.language) setLang(st.language as Lang);
        if (st.timezone) setTz(st.timezone);
        if (st.listPageSize) setPage((p) => ({ ...p, pageSize: st.listPageSize }));
        if ((st as any)?.era?.login || (st as any)?.era?.orgNo) {
          setLoginForm((f) => ({
            ...f,
            login: f.login || (st as any).era?.login || '',
            orgNo: f.orgNo || (st as any).era?.orgNo || '',
          }));
        }
      }
      if (sess?.loggedIn) {
        try {
          const pageRes = await fetchLabOrders({
            page: page.page,
            pageSize: page.pageSize || 25,
            dateFrom,
            dateTo,
            q: query,
            room,
            modality,
            criticalOnly,
            status: status === 'all' ? '' : status,
          });
          setEraOrders(pageRes.data);
          setEraOffline(!!pageRes.offline);
          setEraCachedAt(pageRes.cachedAt || '');
          setPage((p) => ({
            ...p,
            page: pageRes.page,
            total: pageRes.total,
            totalPages: Math.max(1, Math.ceil((pageRes.total || 0) / (pageRes.pageSize || p.pageSize || 25))),
            pageSize: pageRes.pageSize || p.pageSize,
          }));
        } catch {
          setEraOffline(true);
        }
      }
      if (sess?.paired) {
        try {
          const cfgRaw = await ConnectorService.GetEraConfigCachedJSON();
          const cfg = typeof cfgRaw === 'string' ? JSON.parse(cfgRaw) : cfgRaw;
          const raw = cfg?.raw && (typeof cfg.raw === 'string' ? JSON.parse(cfg.raw) : cfg.raw);
          const devices = raw?.devices || cfg?.devices || [];
          if (Array.isArray(devices)) {
            setEraDevices(devices.map((d: any) => ({ id: d.id, name: d.name || d.id })));
          }
        } catch {
          /* ignore */
        }
      }
      setCaptureCfg(cfg);
      setService(!!act);
      const filter = {
        query,
        status: status === 'all' ? '' : status,
        dateFrom,
        dateTo,
        device,
        criticalOnly,
        page: page.page,
        pageSize: page.pageSize,
        timezone: st?.timezone || tz,
      };
      const pg = await ConnectorService.ListPatients(filter as any);
      setPatients(pg?.items ?? []);
      if (!sess?.loggedIn) {
        setPage((p) => ({
          ...p,
          page: pg?.page ?? 1,
          total: pg?.total ?? 0,
          totalPages: pg?.totalPages ?? 1,
          pageSize: pg?.pageSize ?? p.pageSize,
        }));
      }
      const um = await ConnectorService.ListUnmatched();
      setUnmatched(um?.items ?? []);
      setDevices((await ConnectorService.ListDevices()) ?? []);
      if (act) {
        setPackets((await ConnectorService.ListPackets()) ?? []);
        setLogTail((await ConnectorService.TailLog(20000)) ?? '');
      }
    } catch {
      /* Still force login gate: Session may have failed if old exe / bindings. */
      setSessionReady(true);
      setSession((prev: any) => prev ?? { loggedIn: false });
    }
  }, [query, status, dateFrom, dateTo, device, criticalOnly, room, modality, page.page, page.pageSize, tz]);

  useEffect(() => {
    ConnectorService.Version().then(setVersion).catch(() => undefined);
    WML.Reload();
    void refresh();
    const pullUpdate = () => {
      void (ConnectorService as any).GetUpdateBanner?.().then((b: any) => setUpdateBanner(b ?? { visible: false })).catch(() => undefined);
      void (ConnectorService as any).GetUpdateToastJSON?.().then((raw: any) => {
        try {
          const j = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (j?.toast === 'installed') setUpdateToast(`${tr('updateInstalled')} v${j.version || ''}`);
          if (j?.toast === 'rolled_back') setUpdateToast(tr('updateRolledBack'));
        } catch { /* ignore */ }
      }).catch(() => undefined);
    };
    pullUpdate();
    const fast = window.setInterval(() => {
      void ConnectorService.GetStatusSummary().then((sum) => setSummary(sum ?? {}));
      void ConnectorService.QueueSummary().then((q) => setQueueCount((q as any)?.pending ?? 0)).catch(() => undefined);
      void ConnectorService.PauseConfirmPending().then((p) => { if (p) setPauseDialog(true); }).catch(() => undefined);
      pullUpdate();
    }, 2000);
    const orders = window.setInterval(() => {
      if (isLoggedIn) void refresh();
    }, 30000);
    return () => {
      window.clearInterval(fast);
      window.clearInterval(orders);
    };
  }, [refresh, isLoggedIn, tr]);

  useEffect(() => {
    if (screen !== 'settings' || !session?.paired) return;
    void ConnectorService.RefreshEraConfig()
      .then(() => ConnectorService.GetEraConfigCachedJSON())
      .then((cfgRaw) => {
        const cfg = typeof cfgRaw === 'string' ? JSON.parse(cfgRaw) : cfgRaw;
        const raw = cfg?.raw && (typeof cfg.raw === 'string' ? JSON.parse(cfg.raw) : cfg.raw);
        const devices = raw?.devices || [];
        if (Array.isArray(devices)) {
          setEraDevices(devices.map((d: any) => ({ id: d.id, name: d.name || d.id })));
        }
      })
      .catch(() => undefined);
  }, [screen, session?.paired]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
        if (pauseDialog) resolvePause(false);
        setPinForm({ open: false, current: '', next: '', repeat: '' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pauseDialog]);

  const chip = useMemo(() => {
    if (summary.paused) return tr('chip_paused');
    if (summary.state === 'degraded' || summary.state === 'error') return tr('chip_error');
    return tr('chip_active');
  }, [summary, tr]);

  const resetFilters = () => {
    const d = todayYmd(tz);
    setQuery('');
    setQueryLive('');
    setStatus('all');
    setDevice('');
    setCriticalOnly(false);
    setRoom('');
    setModality('');
    setDateFrom(d);
    setDateTo(d);
    setPage((p) => ({ ...p, page: 1 }));
  };

  const openPanel = async (patientId: string, panelCode: string, receivedAt: string) => {
    const day = receivedAt ? fmtLocal(receivedAt, tz).slice(0, 10).split('.').reverse().join('-') : '';
    // backend expects YYYY-MM-DD in timezone — derive via ISO day helper
    let ymd = '';
    try {
      ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(receivedAt));
    } catch {
      ymd = day;
    }
    const detail = await ConnectorService.GetPanelDetail(patientId, panelCode, ymd);
    setModal(detail);
  };

  const saveSettings = async () => {
    if (!settings || !captureCfg) return;
    if (service) {
      for (const l of captureCfg.listeners || []) {
        if (l?.name) {
          try {
            await ConnectorService.MarkListenerOverride(l.name);
          } catch { /* ignore */ }
        }
      }
    }
    const res = await ConnectorService.SaveSettings(settings, captureCfg);
    setMsg(res.ok ? tr('save') : JSON.stringify(res.errors));
    if (res.ok) await refresh();
  };

  const nav: { id: Screen; key: MsgKey; badge?: number }[] = [
    { id: 'analyses', key: 'nav_analyses' },
    { id: 'unmatched', key: 'nav_unmatched', badge: unmatched.length },
    { id: 'devices', key: 'nav_devices' },
    { id: 'settings', key: 'nav_settings' },
  ];

  useEffect(() => {
    if (!isLoggedIn || !eraOrders.length) {
      setOrderBadges({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      for (const o of eraOrders) {
        const ref = o.patientRef?.refCode || '';
        const local = patients.find((p) => p.displayCode === ref || p.patientId === ref.replace(/^P-/i, ''));
        if (local) next[o.id] = tr('fromDevice');
      }
      try {
        const raw = await ConnectorService.ListQueueJSON();
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        for (const q of parsed?.items || []) {
          const id = q.labOrderId;
          if (!id) continue;
          if (q.status === 'DELIVERED') next[id] = tr('badgeSent');
          else if (q.status === 'HELD') next[id] = tr('badgeHeld');
          else if (q.status === 'PENDING' || q.status === 'SENDING') next[id] = tr('badgeQueued');
        }
      } catch { /* ignore */ }
      if (!cancelled) setOrderBadges(next);
    })();
    return () => { cancelled = true; };
  }, [eraOrders, patients, isLoggedIn, tr, queueCount]);

  useEffect(() => {
    if (screen !== 'settings' || !isLoggedIn) return;
    void fetchLabs().then(setLabs).catch(() => setLabs([]));
  }, [screen, isLoggedIn]);

  const showLogin = !isLoggedIn && !captureOnly;
  if (showLogin) {
    return (
      <LoginScreen
        tr={tr}
        version={version}
        loading={!sessionReady}
        loginForm={loginForm}
        setLoginForm={setLoginForm}
        msg={msg}
        onLogin={async () => {
          try {
            const res = await ConnectorService.Login(loginForm.login, loginForm.password, loginForm.orgNo);
            setLoginForm({ ...loginForm, password: '' });
            if (res?.ok) {
              setCaptureOnly(false);
              await refresh();
            } else {
              setMsg(res?.message || res?.code || 'error');
            }
          } catch (e: any) {
            setMsg(String(e?.message || e || 'login failed'));
          }
        }}
        onClearOrg={() => {
          void ConnectorService.ClearOrgPref();
          setLoginForm({ ...loginForm, orgNo: '' });
        }}
        onCaptureOnly={() => setCaptureOnly(true)}
      />
    );
  }

  return (
    <div className="shell">
      <aside className="nav">
        <div className="brand">{tr('appTitle')}</div>
        <div className="badge-ro">{tr('receiveOnly')}</div>
        {session?.fullName ? <div className="muted" style={{ fontSize: 12 }}>{session.fullName}<br />{session.role}</div> : null}
        {nav.map((n) => (
          <button key={n.id} type="button" className={screen === n.id ? 'active' : ''} onClick={() => setScreen(n.id)}>
            {tr(n.key)}
            {n.badge ? <span className="badge">{n.badge}</span> : null}
          </button>
        ))}
        <div className="nav-bottom">
          <button
            type="button"
            onClick={async () => {
              const first = await ConnectorService.ServiceUnlock('');
              if (first?.ok) {
                setService(true);
                setScreen('service');
                return;
              }
              const pin = window.prompt(tr('pinPrompt')) || '';
              const res = await ConnectorService.ServiceUnlock(pin);
              if (res?.ok) {
                setService(true);
                setScreen('service');
              } else {
                setMsg(pinMsg(res?.code));
              }
            }}
          >
            {tr('nav_service')}
          </button>
          {isLoggedIn ? (
            <button type="button" onClick={async () => { await ConnectorService.Logout(); setCaptureOnly(false); setMsg(''); await refresh(); }}>{tr('signOut')}</button>
          ) : (
            <button type="button" onClick={() => setCaptureOnly(false)}>{tr('signIn')}</button>
          )}
          <div className="ver">v{version}{service ? ` · ${tr('serviceBadge')}` : ''}{session?.paired ? ' · lab' : ''}{queueCount ? ` · ${tr('queueCount')}: ${queueCount}` : ''}</div>
        </div>
      </aside>
      <main className="main">
        <UpdateBanner
          tr={tr}
          lang={lang}
          banner={updateBanner}
          onDismiss={() => { void (ConnectorService as any).DismissUpdateBanner?.().then(() => setUpdateBanner((b: any) => ({ ...b, visible: false }))); }}
          onUpdate={() => setUpdateModal(true)}
          onNotes={() => {
            const n = lang === 'ru' ? updateBanner.notesRu : lang === 'en' ? updateBanner.notesEn : updateBanner.notesAz;
            window.alert(n || updateBanner.version || '');
          }}
        />
        {updateToast ? <p className="toast ok">{updateToast}</p> : null}
        <UpdateConfirmModal
          tr={tr}
          version={updateBanner.version || ''}
          open={updateModal}
          onClose={() => setUpdateModal(false)}
          onApplied={() => { setUpdateModal(false); setUpdateToast(tr('updateApplying')); }}
        />
        {summary.paused ? (
          <div className="pause-banner" role="status">
            <span>{tr('pauseBanner')}</span>
            <button type="button" onClick={() => void ConnectorService.ResumeReceiving().then(() => refresh())}>{tr('resume')}</button>
          </div>
        ) : null}
        <header className="top">
          <h1>{tr(screen === 'analyses' ? 'nav_analyses' : screen === 'unmatched' ? 'nav_unmatched' : screen === 'devices' ? 'nav_devices' : screen === 'settings' ? 'nav_settings' : 'nav_service')}</h1>
          <div className="top-right">
            <div className="lang">
              {(['az', 'ru', 'en'] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={lang === l ? 'on' : ''}
                  onClick={async () => {
                    setLang(l);
                    await ConnectorService.SetLanguage(l);
                    if (settings) {
                      const next = { ...settings, language: l };
                      setSettings(next);
                      await ConnectorService.SaveSettings(next, captureCfg ?? { listeners: [] });
                    }
                  }}
                >
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <span className={`chip st-${summary.state || 'running'}`}>{chip}</span>
            {queueCount ? <span className="chip">{tr('queueCount')}: {queueCount}</span> : null}
            <span className="badge-ro">{tr('receiveOnly')}</span>
            <button type="button" onClick={() => void refresh()}>{tr('refresh')}</button>
          </div>
        </header>

        {screen === 'analyses' && isLoggedIn ? (
          <>
            <AnalysesEra
              tr={tr}
              orders={eraOrders}
              offline={eraOffline}
              cachedAt={eraCachedAt}
              queryLive={queryLive}
              setQueryLive={setQueryLive}
              room={room}
              setRoom={setRoom}
              modality={modality}
              setModality={setModality}
              status={status}
              setStatus={setStatus}
              dateFrom={dateFrom}
              setDateFrom={setDateFrom}
              dateTo={dateTo}
              setDateTo={setDateTo}
              criticalOnly={criticalOnly}
              setCriticalOnly={setCriticalOnly}
              onReset={resetFilters}
              onOpen={(id) => setWorkflowOrderId(id)}
              onRefresh={() => void refresh()}
              page={page}
              setPage={setPage}
              badges={orderBadges}
              fmtLocal={fmtLocal}
              tz={tz}
            />
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" onClick={() => setShowCaptureList((v) => !v)}>
                {showCaptureList ? '▾' : '▸'} {tr('receiveOnly')}
              </button>
            </div>
          </>
        ) : null}

        {screen === 'analyses' && (!isLoggedIn || showCaptureList) ? (
          <section className="card">
            {!isLoggedIn ? <p className="muted">{tr('captureOnlyLink')}</p> : null}
            <div className="filters">
              <input value={queryLive} onChange={(e) => setQueryLive(e.target.value)} placeholder={tr('searchPh')} />
              <select value={device} onChange={(e) => setDevice(e.target.value)}>
                <option value="">{tr('deviceAll')}</option>
                <option value="mindray">Mindray BS</option>
                <option value="mythic">Mythic 18</option>
                <option value="finecare">Finecare FS-114</option>
              </select>
              <button type="button" onClick={resetFilters}>{tr('reset')}</button>
            </div>
            {patients.length === 0 ? (
              <p className="empty">{tr('emptyAnalyses')}</p>
            ) : (
              <table className="grid">
                <thead>
                  <tr>
                    <th />
                    <th>{tr('col_patient')}</th>
                    <th>{tr('col_panels')}</th>
                    <th>{tr('col_date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((p) => (
                    <Fragment key={p.patientId}>
                      <tr className="patient" onClick={() => setExpanded((e) => ({ ...e, [p.patientId]: !e[p.patientId] }))}>
                        <td>{expanded[p.patientId] ? '▾' : '▸'}</td>
                        <td title={tr('nameHint')}>
                          <strong>{p.fullName || p.displayCode}</strong>
                          {p.fullName ? <span className="muted"> {p.displayCode}</span> : null}
                          {p.hasCritical ? <span className="dot red" /> : null}
                        </td>
                        <td>{p.panelCount}</td>
                        <td>{fmtLocal(p.lastAt, tz)}</td>
                      </tr>
                      {expanded[p.patientId]
                        ? (p.panels || []).map((pan: any) => (
                            <tr key={`${p.patientId}-${pan.panelCode}-${pan.receivedAt}`} className="panel-row" onClick={() => void openPanel(p.patientId, pan.panelCode, pan.receivedAt)}>
                              <td />
                              <td colSpan={1}>
                                {pan.panelTitle} <span className="muted">{pan.accepted}/{pan.total}</span>
                                {pan.hasRepeat ? <span className="tag">{tr('repeat')}</span> : null}
                              </td>
                              <td>
                                <span className="dot yellow" /> {tr('statusReceived')}
                              </td>
                              <td>
                                {(pan.devices || []).join(', ')} · {fmtLocal(pan.receivedAt, tz)}
                                <button type="button" className="icon" aria-label={tr('eyeOpen')} title={tr('eyeOpen')} onClick={(e) => { e.stopPropagation(); void openPanel(p.patientId, pan.panelCode, pan.receivedAt); }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2980B9" strokeWidth="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                </button>
                              </td>
                            </tr>
                          ))
                        : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ) : null}

        {screen === 'unmatched' && (
          <section className="card">
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('col_date')}</th>
                  <th>{tr('col_device')}</th>
                  <th>{tr('col_status')}</th>
                  <th>ID</th>
                  <th>{tr('reviewed')}</th>
                </tr>
              </thead>
              <tbody>
                {unmatched.map((u) => (
                  <tr key={`${u.packetId}-${u.rawName || ''}`}>
                    <td>{fmtLocal(u.receivedAt, tz)}</td>
                    <td>{u.device}</td>
                    <td>
                      {u.reason === 'no_id' ? tr('noId') : u.reason === 'bad_format' ? tr('badId') : `${tr('unknownTest')}: ${u.rawName || ''}`}
                    </td>
                    <td>{u.patientRaw || '—'}</td>
                    <td>
                      <label className="chk">
                        <input
                          type="checkbox"
                          checked={!!u.reviewed}
                          onChange={(e) => void ConnectorService.MarkReviewed(u.packetId, e.target.checked).then(() => refresh())}
                        />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {screen === 'devices' && (
          <div className="cards">
            {['mindray', 'mythic', 'finecare'].map((dev) => {
              const list = devices.filter((d) => String(d.device).toLowerCase().includes(dev));
              if (!list.length) return null;
              const title = dev === 'mindray' ? 'Mindray BS' : dev === 'mythic' ? 'Mythic 18' : 'Finecare FS-114';
              return (
                <div key={dev} className="card device">
                  <h3>{title}</h3>
                  {list.map((d) => (
                    <div key={d.name} className="dev-line">
                      <span className={`dot ${d.status === 'error' ? 'red' : d.status === 'paused' ? 'yellow' : 'green'}`} />
                      {d.name} · {d.addr} · {d.status}
                      {d.clockSuspect ? ` · ${tr('clockSuspect')}` : ''}
                      <div className="muted">{d.lastError || ''}</div>
                    </div>
                  ))}
                  <div className="row">
                    <button type="button" onClick={askPause}>
                      {summary.paused ? tr('resume') : tr('pause')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {screen === 'settings' && settings && (
          <section className="card settings">
            {!hasPin ? <p className="warn">{tr('pinLess')}</p> : <p className="muted">{tr('pinConfigured')}</p>}
            <div className="row">
              <button type="button" onClick={() => setPinForm({ open: 'change', current: '', next: '', repeat: '' })}>{tr('changePin')}</button>
              {hasPin ? (
                <button type="button" onClick={() => setPinForm({ open: 'remove', current: '', next: '', repeat: '' })}>{tr('removePin')}</button>
              ) : null}
            </div>
            <LabScreen
              tr={tr}
              session={session}
              pairCode={pairCode}
              setPairCode={setPairCode}
              newLabName={newLabName}
              setNewLabName={setNewLabName}
              labs={labs}
              onRefresh={() => {
                void fetchLabs().then(setLabs).catch(() => setLabs([]));
                void refresh();
              }}
              setMsg={setMsg}
            />
            {eraOrders.length ? <p className="muted">{tr('eraOrdersLoaded')}: {eraOrders.length}</p> : null}
            <h3>{tr('general')}</h3>
            <label>{tr('language')}
              <select value={settings.language} onChange={(e) => setSettings({ ...settings, language: e.target.value })}>
                <option value="az">AZ</option><option value="ru">RU</option><option value="en">EN</option>
              </select>
            </label>
            <label>{tr('timezone')}
              <input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
            </label>
            <label className="chk"><input type="checkbox" checked={!!settings.autostart} onChange={(e) => setSettings({ ...settings, autostart: e.target.checked })} />{tr('autostart')}</label>
            <label className="chk"><input type="checkbox" checked={!!settings.startMinimized} onChange={(e) => setSettings({ ...settings, startMinimized: e.target.checked })} />{tr('startMin')}</label>
            <h3>{tr('listeners')}</h3>
            <p className="muted">{tr('serverManaged')}</p>
            <table className="grid">
              <thead>
                <tr><th>name</th><th>device</th><th>addr</th><th>allow</th><th>{tr('eraDeviceId')}</th></tr>
              </thead>
              <tbody>
                {(captureCfg?.listeners ?? []).map((l: any, idx: number) => (
                  <tr key={l.name || idx}>
                    <td>{l.name}</td>
                    <td>{l.device}</td>
                    <td>
                      <input
                        value={l.addr || ''}
                        readOnly={!service}
                        disabled={!service}
                        onChange={(e) => {
                          if (!service) return;
                          const listeners = [...(captureCfg.listeners || [])];
                          listeners[idx] = { ...listeners[idx], addr: e.target.value };
                          setCaptureCfg({ ...captureCfg, listeners });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        value={(l.allow || []).join(', ')}
                        readOnly={!service}
                        disabled={!service}
                        onChange={(e) => {
                          if (!service) return;
                          const listeners = [...(captureCfg.listeners || [])];
                          listeners[idx] = {
                            ...listeners[idx],
                            allow: e.target.value.split(',').map((x: string) => x.trim()).filter(Boolean),
                          };
                          setCaptureCfg({ ...captureCfg, listeners });
                        }}
                      />
                    </td>
                    <td>
                      <select
                        value={l.eraDeviceId || ''}
                        onChange={(e) => {
                          const id = e.target.value;
                          void ConnectorService.BindDevice(l.name, id).then(() => refresh());
                        }}
                      >
                        <option value="">—</option>
                        {eraDevices.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row">
              <button
                type="button"
                onClick={() =>
                  void (async () => {
                    if (service) {
                      for (const l of captureCfg?.listeners || []) {
                        if (l?.name) {
                          try {
                            await ConnectorService.MarkListenerOverride(l.name);
                          } catch { /* ignore */ }
                        }
                      }
                    }
                    await ConnectorService.ApplyListeners();
                    await refresh();
                  })()
                }
              >
                {tr('applyRx')}
              </button>
              <button type="button" onClick={() => void ConnectorService.RestartApp()}>{tr('restartApp')}</button>
            </div>
            <h3>{tr('eraApi')}</h3>
            <label>{tr('eraApi')}
              <input
                placeholder="https://clinic.era-365.online"
                value={settings.era?.apiUrl || ''}
                onChange={(e) => setSettings({ ...settings, era: { ...settings.era, apiUrl: e.target.value } })}
              />
            </label>
            <p className="muted">{session?.loggedIn ? `${session.fullName || ''} · ${session.organizationName || session.orgNo || ''}` : tr('notPaired')}</p>
            <div className="row">
              <button
                type="button"
                onClick={() =>
                  void ConnectorService.RefreshEraConfig().then(async (r) => {
                    setMsg(r?.ok ? (r.message || tr('save')) : (r?.message || r?.code || ''));
                    await refresh();
                  })
                }
              >
                {tr('checkConn')}
              </button>
              <button
                type="button"
                onClick={() =>
                  void ConnectorService.ImportLocalListenersToServer().then(async (r) => {
                    setMsg(r?.ok ? tr('importListeners') : (r?.message || r?.code || ''));
                    await refresh();
                  })
                }
              >
                {tr('importListeners')}
              </button>
            </div>
            <h3>{tr('sendMode')}</h3>
            <p className="muted">{tr('serverManaged')}</p>
            <label className="chk">
              <input
                type="checkbox"
                checked={settings.era?.exactMatchOnly !== false}
                onChange={(e) => setSettings({
                  ...settings,
                  era: { ...settings.era, exactMatchOnly: e.target.checked },
                })}
              />
              {tr('exactMatchOnly')}
            </label>
            <table className="grid">
              <thead>
                <tr><th>name</th><th>server</th><th>local</th></tr>
              </thead>
              <tbody>
                {(captureCfg?.listeners ?? []).map((l: any) => (
                  <tr key={l.name}>
                    <td>{l.name}</td>
                    <td>{l.serverSendMode || '—'}</td>
                    <td>
                      <select
                        value={l.localSendMode || ''}
                        onChange={(e) => {
                          void ConnectorService.SetLocalSendMode(l.name, e.target.value).then(() => refresh());
                        }}
                      >
                        <option value="">(server)</option>
                        <option value="AUTO_SEND">auto</option>
                        <option value="TECH_REVIEW">manual</option>
                        <option value="CAPTURE_ONLY">capture only</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>{tr('idRule')}</h3>
            <label>digits <input type="number" value={settings.idRule?.digits ?? 6} onChange={(e) => setSettings({ ...settings, idRule: { ...settings.idRule, digits: Number(e.target.value) } })} /></label>
            <label className="chk"><input type="checkbox" checked={settings.idRule?.acceptPrefix !== false} onChange={(e) => setSettings({ ...settings, idRule: { ...settings.idRule, acceptPrefix: e.target.checked } })} />P / P-</label>
            <div className="row">
              <input value={idTrial.raw} onChange={(e) => setIdTrial({ ...idTrial, raw: e.target.value })} placeholder="p-002683" />
              <button type="button" onClick={async () => {
                const r = await ConnectorService.NormalizeIDTrial(idTrial.raw);
                setIdTrial({ ...idTrial, ...r });
              }}>{tr('trialBtn')}</button>
              <span>{idTrial.display || idTrial.canon} ({idTrial.status})</span>
            </div>
            <h3>{tr('paths')}</h3>
            <button type="button" onClick={() => void ConnectorService.OpenFolder('data')}>{tr('openFolder')} data</button>
            <button type="button" onClick={() => void ConnectorService.OpenFolder('logs')}>{tr('openFolder')} logs</button>
            <h3>{tr('about')}</h3>
            <p>v{version}{updateBanner?.dot ? ' · ●' : ''}</p>
            <button
              type="button"
              onClick={() => {
                void (ConnectorService as any).CheckForUpdates?.().then(() => setMsg(tr('updateChecking')));
              }}
            >
              {tr('updateCheck')}
            </button>
            <div className="row">
              <button type="button" className="primary" onClick={() => void saveSettings()}>{tr('save')}</button>
              <button type="button" onClick={() => void refresh()}>{tr('cancel')}</button>
            </div>
            {msg ? <p>{msg}</p> : null}
          </section>
        )}

        {screen === 'service' && service && (
          <section className="card">
            <h3>{tr('packets')}</h3>
            <p>{packets.length} packets</p>
            <button type="button" onClick={async () => setMsg(await ConnectorService.ExportCapture())}>{tr('export')}</button>
            <QueueScreen
              tr={tr}
              items={queueItems}
              setItems={setQueueItems}
              deletePin={deletePin}
              setDeletePin={setDeletePin}
              onRefresh={() => void refresh()}
              setMsg={setMsg}
            />
            <AuditScreen
              tr={tr}
              items={auditItems}
              setItems={setAuditItems}
              filter={auditFilter}
              setFilter={setAuditFilter}
              setMsg={setMsg}
            />
            <h3>{tr('diagnostics')}</h3>
            <pre className="mono log">{logTail}</pre>
            <h3>{tr('testMap')}</h3>
            <p className="muted">Map unknown tests via SaveTestMapRule (service).</p>
            <h3>{tr('journal')}</h3>
            <button type="button" onClick={() => void ConnectorService.OpenFolder('logs')}>{tr('openFolder')}</button>
          </section>
        )}
      </main>

      {pauseDialog ? (
        <div className="modal-backdrop" onClick={() => resolvePause(false)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <p>{tr('pauseConfirm')}</p>
            <div className="row">
              <button type="button" className="primary" onClick={() => resolvePause(true)}>{tr('pauseConfirmOk')}</button>
              <button type="button" onClick={() => resolvePause(false)}>{tr('cancel')}</button>
            </div>
          </div>
        </div>
      ) : null}

      {pinForm.open ? (
        <div className="modal-backdrop" onClick={() => setPinForm({ open: false, current: '', next: '', repeat: '' })}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{pinForm.open === 'remove' ? tr('removePin') : tr('changePin')}</h3>
            {hasPin || pinForm.open === 'remove' ? (
              <label>{tr('pinCurrent')}
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pinForm.current}
                  onChange={(e) => setPinForm({ ...pinForm, current: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                />
              </label>
            ) : null}
            {pinForm.open === 'change' ? (
              <>
                <label>{tr('pinNew')}
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pinForm.next}
                    onChange={(e) => setPinForm({ ...pinForm, next: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  />
                </label>
                <label>{tr('pinRepeat')}
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pinForm.repeat}
                    onChange={(e) => setPinForm({ ...pinForm, repeat: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  />
                </label>
              </>
            ) : null}
            <div className="row">
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  const res = pinForm.open === 'remove'
                    ? await ConnectorService.RemoveServicePIN(pinForm.current)
                    : await ConnectorService.ChangeServicePIN(pinForm.current, pinForm.next, pinForm.repeat);
                  if (res?.ok) {
                    setPinForm({ open: false, current: '', next: '', repeat: '' });
                    setMsg(tr('save'));
                    await refresh();
                  } else {
                    setMsg(pinMsg(res?.code));
                  }
                }}
              >
                {tr('save')}
              </button>
              <button type="button" onClick={() => setPinForm({ open: false, current: '', next: '', repeat: '' })}>{tr('cancel')}</button>
            </div>
            {msg ? <p className="warn">{msg}</p> : null}
          </div>
        </div>
      ) : null}

      {workflowOrderId ? (
        <OrderWorkflowModal
          orderId={workflowOrderId}
          permissions={session?.permissions || []}
          tr={tr}
          onClose={() => setWorkflowOrderId(null)}
          onChanged={() => void refresh()}
        />
      ) : null}

      {modal ? (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal print-area" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{modal.fullName || modal.displayCode} — {modal.panelTitle}</h2>
              <div>
                <button type="button" onClick={() => window.print()}>{tr('print')}</button>
                <button type="button" onClick={() => setModal(null)}>×</button>
              </div>
            </header>
            <h3>{tr('results')}</h3>
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('label')}</th>
                  <th>{tr('value')}</th>
                  <th>{tr('unit')}</th>
                  <th>{tr('range')}</th>
                  <th>{tr('flag')}</th>
                </tr>
              </thead>
              <tbody>
                {(modal.lines || []).map((ln: any, i: number) => (
                  <tr key={`${ln.eraCode}-${i}`} className={i > 0 && (modal.lines[i - 1]?.eraCode === ln.eraCode) ? 'dim' : ''}>
                    <td>{ln.rawName || ln.eraCode} <span className="muted">{ln.eraCode}</span>
                      {ln.reject ? <span className="tag">⚠ {tr('rejected')}</span> : null}
                      {ln.packetIncomplete ? <span className="tag">{tr('incompletePkt')}</span> : null}
                    </td>
                    <td className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}>{ln.value}</td>
                    <td>{ln.units || '—'}</td>
                    <td>{ln.normText || '—'} <span className="muted">{ln.normSource}</span></td>
                    <td className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}>{ln.flag || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">{tr('col_received')}: {fmtLocal(modal.receivedAt, tz)} · {(modal.devices || []).join(', ')}</p>
          </div>
        </div>
      ) : null}

      <style>{`
        .pause-banner{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .update-banner{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;background:#E8F4FC;border:1px solid #2980b9;color:#1a5276;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .update-banner-ico{font-weight:700;opacity:.7;}
        .update-banner .linkish{background:transparent;border:0;color:#2471a3;text-decoration:underline;cursor:pointer;padding:0;}
        .update-banner .icon-x{background:transparent;border:0;font-size:18px;line-height:1;cursor:pointer;color:#1a5276;}
        .device-live{margin:8px 0;padding-left:18px;}
        .device-live .warn{color:#92400E;}
        .toast.ok{background:#ECFDF5;border:1px solid #27ae60;color:#065F46;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .modal.confirm label{display:flex;flex-direction:column;gap:4px;margin:8px 0;}
        .modal.confirm input{height:36px;border:1px solid var(--era-border);border-radius:8px;padding:0 8px;}
        .shell{display:flex;height:100%;}
        .nav{width:200px;background:#fff;border-right:1px solid var(--era-border);padding:12px;display:flex;flex-direction:column;gap:6px;}
        .nav button{text-align:left;border:0;background:transparent;padding:8px 10px;border-radius:8px;cursor:pointer;color:var(--era-text);}
        .nav button.active,.nav button:hover{background:#EBEDF0;}
        .brand{font-weight:700;font-size:15px;margin-bottom:4px;}
        .badge-ro{display:inline-block;background:#e8f4fb;color:var(--era-primary);border-radius:999px;padding:2px 8px;font-size:11px;}
        .badge{background:var(--era-danger);color:#fff;border-radius:999px;padding:0 6px;margin-left:6px;font-size:11px;}
        .nav-bottom{margin-top:auto;}
        .ver{font-size:11px;color:var(--era-muted);margin-top:8px;}
        .main{flex:1;padding:16px;overflow:auto;}
        .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;}
        .top-right{display:flex;gap:8px;align-items:center;}
        .lang button{border:1px solid var(--era-border);background:#fff;padding:4px 8px;border-radius:6px;cursor:pointer;}
        .lang button.on{background:var(--era-primary);color:#fff;border-color:var(--era-primary);}
        .chip{border-radius:999px;padding:4px 10px;background:#fff;border:1px solid var(--era-border);}
        .card{background:#fff;border:1px solid var(--era-border);border-radius:var(--era-card-radius);box-shadow:var(--era-shadow);padding:12px;}
        .filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:end;}
        .filters input,.filters select,label input{height:36px;border:1px solid var(--era-border);border-radius:8px;padding:0 8px;}
        button{height:32px;border-radius:8px;border:1px solid var(--era-border);background:#fff;padding:0 12px;cursor:pointer;}
        button.primary{background:var(--era-primary);color:#fff;border-color:var(--era-primary);}
        .grid{width:100%;border-collapse:collapse;}
        .grid th{position:sticky;top:0;background:var(--era-thead-bg);color:var(--era-thead-text);font-size:12px;text-align:left;padding:8px;border-bottom:1px solid var(--era-border);}
        .grid td{padding:8px;border-bottom:1px solid var(--era-border);background:#fff;}
        .grid tr.patient:hover td,.grid tr.panel-row:hover td{background:var(--era-row-hover);}
        .panel-row td{background:var(--era-closed-row);}
        .panel-row:hover td{background:var(--era-closed-hover)!important;}
        .muted{color:var(--era-muted);font-size:12px;}
        .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;}
        .dot.red{background:var(--era-dot-red);} .dot.yellow{background:var(--era-dot-yellow);} .dot.green{background:var(--era-dot-green);}
        .tag{display:inline-block;margin-left:6px;background:#fee2e2;border-radius:6px;padding:0 6px;font-size:11px;}
        .pager{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--era-bg);padding-top:8px;margin-top:8px;}
        .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;}
        .mono{font-family:ui-monospace,monospace;font-size:11px;max-height:240px;overflow:auto;background:#f8fafc;padding:8px;border-radius:8px;}
        .log{max-height:320px;}
        .warn{background:#fff7ed;border:1px solid #fed7aa;padding:8px;border-radius:8px;}
        .modal-backdrop{position:fixed;inset:0;background:rgb(0 0 0 / .35);display:flex;align-items:center;justify-content:center;z-index:50;}
        .modal{width:min(900px,94vw);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;padding:16px;}
        .modal header{display:flex;justify-content:space-between;align-items:center;}
        .bad{color:var(--era-danger);font-weight:600;}
        .dim{opacity:.55;}
        .empty{color:var(--era-muted);padding:24px;}
        .chk{display:flex;gap:6px;align-items:center;height:36px;}
        .row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;}
        .icon{width:32px;height:32px;padding:0;}
        @media print{
          body *{visibility:hidden;}
          .print-area,.print-area *{visibility:visible;}
          .print-area{position:absolute;left:0;top:0;width:100%;}
        }
      `}</style>
    </div>
  );
}

export default App;
