import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { WML } from '@wailsio/runtime';
import { ConnectorService } from '../bindings/era/lab-connector/internal/app';
import { OrderWorkflowModal } from './components/OrderWorkflowModal';
import { deleteTestMapRule, fetchLabOrders, loadTestMapBundle } from './api';
import type { Lang, MsgKey } from './i18n';
import { t } from './i18n';
import { UpdateConfirmModal } from './components/UpdateConfirmModal';
import { AuditScreen } from './screens/Audit';
import { parseBinding } from './lib/parseBinding';
import { patientIdPreview } from './lib/patientIdPreview';
import { LoginScreen } from './screens/LoginScreen';
import { QueueScreen } from './screens/Queue';
import './ui/tokens.css';
import './ui/ui.css';
import './shell/shell.css';
import { ToastProvider } from './ui/Toast';
import { UnmatchedScreen } from './screens/UnmatchedScreen';
import { PatientBoardScreen } from './screens/PatientBoardScreen';
import { IncomingScreen } from './screens/IncomingScreen';
import { MenuBar } from './shell/MenuBar';
import { Toolbar } from './shell/Toolbar';
import { StatusBar } from './shell/StatusBar';
import { DialogFrame } from './dialogs/DialogFrame';
import { Button } from './ui/Button';
import { isOpenDialogId } from './lib/dialogIds';
import { downloadCsv, type CsvTable } from './lib/exportVisibleCsv';
import { humanDeviceLabel } from './lib/deviceLabels';
import {
  allowedLocalModes,
  effectiveSendMode,
  normalizeSendMode,
  sendModesMismatch,
  type SendModeCode,
} from './lib/sendMode';

type Screen = 'patients' | 'unmatched' | 'incoming';

/** Transitional analyte hints until ListDiagnosticCatalogJSON is in Wails bindings. */
const CBC_ANALYTE_CODES = [
  'WBC', 'LYMPH%', 'MXD%', 'NEUT%', 'LYMPH#', 'MXD#', 'NEUT#',
  'RBC', 'HGB', 'HCT', 'MCV', 'MCH', 'MCHC', 'RDW-CV', 'RDW-SD',
  'PLT', 'MPV', 'PCT', 'PLT-PCT', 'PDW', 'P-LCR', 'ESR',
];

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
  const [screen, setScreen] = useState<Screen>('patients');
  const [version, setVersion] = useState('0.4.4');
  const [updateBanner, setUpdateBanner] = useState<any>({ visible: false });
  const [updateModal, setUpdateModal] = useState(false);
  const [updateToast, setUpdateToast] = useState('');
  const [service, setService] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [boardSearch, setBoardSearch] = useState('');
  const [boardDate, setBoardDate] = useState(() => todayYmd('Asia/Baku'));
  const [boardRefreshKey, setBoardRefreshKey] = useState(0);
  const [uiScale, setUiScale] = useState<100 | 125 | 150>(() => {
    try {
      const n = Number(localStorage.getItem('era.lis.uiScale') || '100');
      return n === 125 || n === 150 ? n : 100;
    } catch {
      return 100;
    }
  });
  const [fullscreen, setFullscreen] = useState(false);
  const [eraLink, setEraLink] = useState<{ state?: string; lastError?: string; lastOkAt?: string }>({});
  const [dialog, setDialog] = useState<string | null>(null);
  const [queuePending, setQueuePending] = useState(0);
  const [queueHasError, setQueueHasError] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [sessionReady, setSessionReady] = useState(false);
  /** When true, user skipped ERA login and uses capture-only UI (receive still works). */
  const [captureOnly, setCaptureOnly] = useState(false);
  const [loginForm, setLoginForm] = useState(() => {
    try {
      const raw = localStorage.getItem('era.lis.loginDraft');
      if (raw) {
        const j = JSON.parse(raw) as { login?: string; orgNo?: string };
        return { login: j.login || '', password: '', orgNo: j.orgNo || '' };
      }
    } catch { /* ignore */ }
    return { login: '', password: '', orgNo: '' };
  });
  const [summary, setSummary] = useState<{ state?: string; listening?: number; total?: number; paused?: boolean }>({});
  const [page, setPage] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [modal, setModal] = useState<any | null>(null);
  const [pauseDialog, setPauseDialog] = useState(false);
  const [quitDialog, setQuitDialog] = useState(false);
  const [pinForm, setPinForm] = useState({ open: false as false | 'change' | 'remove', current: '', next: '', repeat: '' });
  const [unmatched, setUnmatched] = useState<any[]>([]);
  const [unmatchedOpenCount, setUnmatchedOpenCount] = useState(0);
  const [diagJournal, setDiagJournal] = useState<Array<Record<string, string>>>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [captureCfg, setCaptureCfg] = useState<any>(null);
  const [packets, setPackets] = useState<any[]>([]);
  const [dateFrom, setDateFrom] = useState(() => todayYmd('Asia/Baku'));
  const [dateTo, setDateTo] = useState(() => todayYmd('Asia/Baku'));
  const [idTrial, setIdTrial] = useState({ raw: '', canon: '', status: '', display: '' });
  const [probeResults, setProbeResults] = useState<Record<string, string>>({});
  const [restartMsg, setRestartMsg] = useState('');
  const csvProviderRef = useRef<(() => CsvTable | null) | null>(null);
  const [csvEmpty, setCsvEmpty] = useState(true);
  const setCsvProvider = useCallback((fn: (() => CsvTable | null) | null) => {
    csvProviderRef.current = fn;
    const table = fn?.() ?? null;
    setCsvEmpty(!table || !table.rows.length);
  }, []);
  const [msg, setMsg] = useState('');
  const [resolveHint, setResolveHint] = useState('');
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [auditItems, setAuditItems] = useState<any[]>([]);
  const [auditFilter, setAuditFilter] = useState({ dateFrom: '', user: '', orderId: '' });
  const [deletePin, setDeletePin] = useState('');
  const [workflowOrderId, setWorkflowOrderId] = useState<string | null>(null);
  const [eraOffline, setEraOffline] = useState(false);
  const [eraCachedAt, setEraCachedAt] = useState('');
  const [linkModal, setLinkModal] = useState<null | { packetId: string; patientRaw: string }>(null);
  const [linkOrders, setLinkOrders] = useState<any[]>([]);
  const [linkSelected, setLinkSelected] = useState('');
  const [linkLines, setLinkLines] = useState<any[]>([]);
  const [linkBusy, setLinkBusy] = useState(false);
  const [testMapRules, setTestMapRules] = useState<any[]>([]);
  const [testMapUnmapped, setTestMapUnmapped] = useState<any[]>([]);
  const [codeMapModal, setCodeMapModal] = useState<null | { device: string; deviceCode: string }>(null);
  const [codeMapForm, setCodeMapForm] = useState({ analyteCode: '', serviceCode: 'LAB-CBC', unitFactor: '' });
  const [analyteCatalogOptions, setAnalyteCatalogOptions] = useState<string[]>(CBC_ANALYTE_CODES);
  const [serviceCatalogOptions, setServiceCatalogOptions] = useState<string[]>(['LAB-CBC']);
  const [analyteCatalogBinding, setAnalyteCatalogBinding] = useState(false);

  const tr = useCallback((k: MsgKey) => t(lang, k), [lang]);
  const isLoggedIn = !!(session && (session.loggedIn === true || (session as any).LoggedIn === true));

  useEffect(() => {
    const d = todayYmd(tz);
    setDateFrom(d);
    setDateTo(d);
    setBoardDate(d);
  }, [tz]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'era.lis.loginDraft',
        JSON.stringify({ login: loginForm.login, orgNo: loginForm.orgNo }),
      );
    } catch { /* ignore */ }
  }, [loginForm.login, loginForm.orgNo]);

  useEffect(() => {
    try {
      if (idTrial.raw) localStorage.setItem('era.lis.idTrialDraft', idTrial.raw);
    } catch { /* ignore */ }
  }, [idTrial.raw]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('era.lis.idTrialDraft');
      if (raw && !idTrial.raw) {
        const prev = patientIdPreview(raw);
        setIdTrial({
          raw,
          canon: prev?.canon || '',
          display: prev?.display || '',
          status: prev?.status || '',
        });
      }
    } catch { /* ignore */ }
    // hydrate once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const resolveQuit = (confirmed: boolean) => {
    setQuitDialog(false);
    void ConnectorService.ResolveQuitConfirm(confirmed);
  };

  const attentionN = unmatchedOpenCount;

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

      const [sum, st, cfg, act, pinOn, pausePend] = await Promise.all([
        ConnectorService.GetStatusSummary(),
        ConnectorService.GetSettings(),
        ConnectorService.GetCaptureConfig(),
        ConnectorService.ServiceActive(),
        ConnectorService.HasServicePIN(),
        ConnectorService.PauseConfirmPending(),
      ]);
      setSummary(sum ?? {});
      setHasPin(!!pinOn);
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
          });
          setEraOffline(!!pageRes.offline);
          setEraCachedAt(pageRes.cachedAt || '');
          setPage((p) => ({
            ...p,
            page: pageRes.page,
            total: pageRes.total,
            totalPages: Math.max(1, Math.ceil((pageRes.total || 0) / (pageRes.pageSize || p.pageSize || 25))),
            pageSize: pageRes.pageSize || p.pageSize,
          }));
        } catch (e: any) {
          setEraOffline(true);
        }
      }
      setCaptureCfg(cfg);
      setService(!!act);
      const um = await ConnectorService.ListUnmatched();
      setUnmatched(um?.items ?? []);
      try {
        const umSum = await ConnectorService.UnmatchedSummary();
        setUnmatchedOpenCount(Number(umSum?.open ?? 0));
      } catch {
        setUnmatchedOpenCount(0);
      }
      setDevices((await ConnectorService.ListDevices()) ?? []);
      if (act) {
        setPackets((await ConnectorService.ListPackets()) ?? []);
      }
    } catch {
      /* Still force login gate: Session may have failed if old exe / bindings. */
      setSessionReady(true);
      setSession((prev: any) => prev ?? { loggedIn: false });
    }
  }, [dateFrom, dateTo, page.page, page.pageSize, tz, tr, eraCachedAt, loginForm.login]);

  useEffect(() => {
    ConnectorService.Version().then(setVersion).catch(() => undefined);
    WML.Reload();
    void refresh();
    const pullUpdate = () => {
      void (ConnectorService as any).GetUpdateBanner?.().then((b: any) => setUpdateBanner(b ?? { visible: false })).catch(() => undefined);
      void (ConnectorService as any).GetUpdateToastJSON?.().then((raw: any) => {
        try {
          const j = parseBinding<Record<string, unknown>>(raw);
          if (j?.toast === 'installed') setUpdateToast(`${tr('updateInstalled')} v${j.version || ''}`);
          if (j?.toast === 'rolled_back') setUpdateToast(tr('updateRolledBack'));
        } catch { /* ignore */ }
      }).catch(() => undefined);
    };
    pullUpdate();
    const fast = window.setInterval(() => {
      void ConnectorService.GetStatusSummary().then((sum) => setSummary(sum ?? {}));
      void (ConnectorService as any).EraLinkStatusJSON?.().then((raw: any) => {
        try { setEraLink(parseBinding(raw) || {}); } catch { /* ignore */ }
      }).catch(() => undefined);
      void (ConnectorService as any).QueueSummary?.().then((q: any) => {
        setQueuePending(Number(q?.pending ?? q?.Pending ?? 0));
        setQueueHasError(Number(q?.failed ?? q?.held ?? 0) > 0);
      }).catch(() => undefined);
      void ConnectorService.PauseConfirmPending().then((p) => { if (p) setPauseDialog(true); }).catch(() => undefined);
      void ConnectorService.QuitConfirmPending().then((p) => { if (p) setQuitDialog(true); }).catch(() => undefined);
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
    if (dialog !== 'settings.era' || !session?.paired) return;
    void ConnectorService.RefreshEraConfig()
      .then(() => ConnectorService.GetEraConfigCachedJSON())
      .then((cfgRaw) => {
        const cfg = parseBinding<Record<string, unknown>>(cfgRaw);
        const raw = cfg?.raw != null ? parseBinding<Record<string, unknown>>(cfg.raw) : null;
        const devices = raw?.devices || [];
        if (Array.isArray(devices)) {
        }
      })
      .catch(() => undefined);
  }, [dialog, session?.paired]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F5') { e.preventDefault(); void refresh(); setBoardRefreshKey((k) => k + 1); return; }
      if (e.key === 'F11') {
        e.preventDefault();
        const el = document.documentElement;
        if (!document.fullscreenElement) void el.requestFullscreen?.();
        else void document.exitFullscreen?.();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '1') { e.preventDefault(); setScreen('patients'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === '2') { e.preventDefault(); setScreen('unmatched'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === '3') { e.preventDefault(); setScreen('incoming'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const el = document.querySelector('.shell-toolbar .search, .shell-toolbar__search') as HTMLInputElement | null;
        el?.focus();
        return;
      }
      if (e.key === 'Escape') {
        setModal(null);
        if (pauseDialog) resolvePause(false);
        if (quitDialog) resolveQuit(false);
        setPinForm({ open: false, current: '', next: '', repeat: '' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pauseDialog, quitDialog]);


  useEffect(() => {
    if (!codeMapModal) return;
    void ConnectorService.ListDiagnosticCatalogJSON()
      .then((raw) => {
        const parsed = parseBinding<Record<string, unknown>>(raw);
        const codes = new Set<string>();
        const services = new Set<string>(['LAB-CBC']);
        for (const p of (parsed as any)?.panels || []) {
          for (const c of p?.tests || []) {
            if (typeof c === 'string' && c.trim()) codes.add(c.trim());
          }
          const sc = typeof p === 'string' ? p : p?.code;
          if (typeof sc === 'string' && sc.trim()) services.add(sc.trim());
        }
        for (const a of (parsed as any)?.analytes || []) {
          const c = typeof a === 'string' ? a : a?.code;
          if (typeof c === 'string' && c.trim()) codes.add(c.trim());
        }
        for (const s of (parsed as any)?.services || []) {
          const c = typeof s === 'string' ? s : s?.code;
          if (typeof c === 'string' && c.trim()) services.add(c.trim());
        }
        if (codes.size > 0) {
          setAnalyteCatalogBinding(true);
          setAnalyteCatalogOptions(Array.from(codes).sort());
        } else {
          setAnalyteCatalogBinding(false);
          setAnalyteCatalogOptions(CBC_ANALYTE_CODES);
        }
        setServiceCatalogOptions(Array.from(services).sort());
      })
      .catch(() => {
        setAnalyteCatalogBinding(false);
        setAnalyteCatalogOptions(CBC_ANALYTE_CODES);
        setServiceCatalogOptions(['LAB-CBC']);
      });
  }, [codeMapModal]);

  useEffect(() => {
    if (dialog !== 'devices.testmap') return;
    void loadTestMapBundle().then((b) => {
      setTestMapRules(b.rules);
      setTestMapUnmapped(b.unmapped);
    }).catch(() => undefined);
  }, [dialog, packets.length]);

  const openLinkOrder = async (patientRaw: string, packetId: string) => {
    setLinkModal({ packetId, patientRaw });
    setLinkSelected('');
    setLinkBusy(true);
    try {
      const q = patientRaw.trim();
      const pageRes = await fetchLabOrders({ q, pageSize: 50, dateFrom, dateTo });
      setLinkOrders(pageRes.data);
      const dlRaw = await ConnectorService.LocalDeviceLinesJSON(q);
      const lines = parseBinding<unknown[]>(dlRaw);
      setLinkLines(Array.isArray(lines) ? lines : []);
    } finally {
      setLinkBusy(false);
    }
  };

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
        resolveHint={resolveHint}
        onResolveOrg={async (orgNo) => {
          try {
            const res = await ConnectorService.ResolveClinicURLForOrgCode(orgNo);
            if (res?.ok) {
              setResolveHint(tr('urlResolved' as MsgKey));
              setMsg('');
            } else {
              setResolveHint('');
              setMsg(res?.message || res?.code || tr('urlResolveFail' as MsgKey));
            }
          } catch (e: any) {
            setResolveHint('');
            setMsg(String(e?.message || e || tr('urlResolveFail' as MsgKey)));
          }
        }}
        onLogin={async () => {
          try {
            if (loginForm.orgNo.length === 6) {
              try {
                await ConnectorService.ResolveClinicURLForOrgCode(loginForm.orgNo);
              } catch { /* login still attempted; tech mode can set URL */ }
            }
            const res = await ConnectorService.Login(loginForm.login, loginForm.password, loginForm.orgNo);
            setLoginForm({ ...loginForm, password: '' });
            if (res?.ok) {
              setCaptureOnly(false);
              await refresh();
              try {
                const umSum = await ConnectorService.UnmatchedSummary();
                const open = Number(umSum?.open ?? 0);
                if (open > 0) setMsg(tr('unmatchedOpenToast').replace('{count}', String(open)));
              } catch { /* ignore */ }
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
          setResolveHint('');
        }}
        onCaptureOnly={() => setCaptureOnly(true)}
      />
    );
  }

  return (
    <ToastProvider copyLabel={tr('btn.copy')}>
    <div className="shell-root desk-shell" lang={lang} style={{ zoom: uiScale / 100 } as CSSProperties}>
      <MenuBar
        tr={tr}
        techMode={!!service}
        lang={lang}
        scale={uiScale}
        screen={screen}
        unmatchedBadge={attentionN}
        fullscreen={fullscreen}
        hasSession={isLoggedIn}
        itemDisabled={(id) => id === 'file.exportCsv' && csvEmpty}
        itemDisabledReason={(id) => (id === 'file.exportCsv' && csvEmpty ? tr('menu.disabled.emptyTable' as MsgKey) : undefined)}
        onAction={(id) => {
          if (id === 'file.quit') {
            void ConnectorService.RequestQuitConfirm();
            setQuitDialog(true);
            return;
          }
          if (id === 'view.refresh') { void refresh(); setBoardRefreshKey((k) => k + 1); return; }
          if (id === 'view.tab.board') { setScreen('patients'); return; }
          if (id === 'view.tab.unmatched') { setScreen('unmatched'); return; }
          if (id === 'view.tab.incoming') { setScreen('incoming'); return; }
          if (id === 'tools.techMode') {
            void (async () => {
              if (service) {
                setService(false);
                return;
              }
              if (!hasPin) {
                // First-time PIN uses pinForm modal only (avoid stacking settings.pin dialog).
                setPinForm({ open: 'change', current: '', next: '', repeat: '' });
                return;
              }
              setPinForm({ open: false, current: '', next: '', repeat: '' });
              setDialog('settings.pin');
            })();
            return;
          }
          if (id === 'file.logout') {
            void ConnectorService.Logout().then(() => refresh()).catch(() => undefined);
            return;
          }
          if (id === 'file.print') {
            window.print();
            return;
          }
          if (id === 'file.exportCsv') {
            const table = csvProviderRef.current?.() ?? null;
            if (!table || !table.rows.length) {
              setMsg(tr('menu.disabled.emptyTable' as MsgKey));
              return;
            }
            downloadCsv(table);
            setMsg(tr('csv.exported' as MsgKey));
            return;
          }
          if (id === 'file.diagnostics') {
            void ConnectorService.ExportCapture()
              .then((dir) => setMsg(tr('menu.file.diagnostics' as MsgKey) + ': ' + dir))
              .catch((e: any) => setMsg(String(e?.message || e)));
            return;
          }
          if (id === 'view.lang.az' || id === 'view.lang.ru' || id === 'view.lang.en') {
            const l = id.slice(-2) as Lang;
            setLang(l);
            void ConnectorService.SetLanguage(l);
            return;
          }
          if (id === 'view.scale.100' || id === 'view.scale.125' || id === 'view.scale.150') {
            const n = Number(id.split('.').pop()) as 100 | 125 | 150;
            setUiScale(n);
            try { localStorage.setItem('era.lis.uiScale', String(n)); } catch { /* ignore */ }
            return;
          }
          if (id === 'view.fullscreen') {
            const el = document.documentElement;
            if (!document.fullscreenElement) {
              void el.requestFullscreen?.().then(() => setFullscreen(true));
            } else {
              void document.exitFullscreen?.().then(() => setFullscreen(false));
            }
            return;
          }
          if (id === 'help.shortcuts') {
            setDialog('help.shortcuts');
            return;
          }
          if (id === 'devices.portStatus' || id === 'devices.testConnection' || id === 'devices.restart' || id === 'devices.releaseMode' || id === 'devices.testmap') {
            if (id === 'devices.testConnection') setProbeResults({});
            if (id === 'devices.restart') setRestartMsg('');
            setDialog(id);
            return;
          }
          if (id === 'tools.queue' || id === 'tools.resync') {
            setDialog('queue');
            void ConnectorService.ListQueueJSON().then((raw) => {
              const parsed = parseBinding<{ items?: unknown[] }>(raw);
              setQueueItems((parsed?.items || []) as any[]);
            }).catch(() => undefined);
            return;
          }
          if (id === 'tools.audit') {
            setDialog('audit');
            void ConnectorService.ListAuditFilteredJSON(auditFilter.dateFrom, auditFilter.user, auditFilter.orderId).then((raw) => {
              const parsed = parseBinding<{ items?: unknown[] }>(raw);
              setAuditItems((parsed?.items || []) as any[]);
            }).catch(() => undefined);
            return;
          }
          if (id === 'tools.eventLog') {
            setDialog('eventLog');
            void ConnectorService.ListDiagnosticJournalJSON().then((raw) => {
              const parsed = parseBinding<unknown>(raw);
              setDiagJournal(Array.isArray(parsed) ? parsed as Array<Record<string, string>> : []);
            }).catch(() => setDiagJournal([]));
            return;
          }
          if (id === 'tools.packets') {
            setDialog('packets');
            void ConnectorService.ListPackets().then((p) => setPackets(p ?? [])).catch(() => setPackets([]));
            return;
          }
          if (id === 'help.checkUpdate') {
            void ConnectorService.CheckForUpdates().then((r) => setMsg(r?.ok ? tr('updateChecking') : (r?.message || r?.code || ''))).catch(() => undefined);
            return;
          }
          if (id.startsWith('settings.') || id.startsWith('devices.') || id.startsWith('help.')) {
            if (isOpenDialogId(id)) setDialog(id);
            return;
          }
          if (id === 'file.openData') { void ConnectorService.OpenFolder('data'); return; }
          if (id === 'file.openLogs') { void ConnectorService.OpenFolder('logs'); return; }
        }}
      />
      <Toolbar
        tr={tr}
        lang={lang}
        search={boardSearch}
        setSearch={setBoardSearch}
        dateYmd={boardDate}
        setDateYmd={setBoardDate}
        onRefresh={() => { void refresh(); setBoardRefreshKey((k) => k + 1); }}
      />
      <div className="shell-tabs" role="tablist">
        <Button type="button" variant="ghost" role="tab" className={`shell-tabs__tab${screen === 'patients' ? ' is-active' : ''}`} onClick={() => setScreen('patients')}>
          {tr('tab.board' as MsgKey)}
        </Button>
        <Button type="button" variant="ghost" role="tab" className={`shell-tabs__tab${screen === 'unmatched' ? ' is-active' : ''}`} onClick={() => setScreen('unmatched')}>
          {tr('tab.unmatched' as MsgKey)}
          {attentionN ? <span className="shell-tabs__badge">{attentionN}</span> : null}
        </Button>
        <Button type="button" variant="ghost" role="tab" className={`shell-tabs__tab${screen === 'incoming' ? ' is-active' : ''}`} onClick={() => setScreen('incoming')}>
          {tr('tab.incoming' as MsgKey)}
        </Button>
      </div>
      {eraLink.state === 'serverError' && queuePending > 0 ? (
        <div className="critical-banner" role="alert">{tr('criticalEraQueue' as MsgKey)}</div>
      ) : null}
      <main className="desk-main">
        <UpdateConfirmModal
          tr={tr}
          version={updateBanner.version || ''}
          open={updateModal}
          onClose={() => setUpdateModal(false)}
          onApplied={() => { setUpdateModal(false); setUpdateToast(tr('updateApplying')); }}
        />
        {updateToast ? <p className="toast ok">{updateToast}</p> : null}
        {screen === 'patients' && (
          <PatientBoardScreen
            tr={tr}
            lang={lang}
            isLoggedIn={isLoggedIn}
            paired={!!session?.paired}
            awaitingApproval={!!session?.awaitingApproval}
            tz={tz}
            fmtLocal={fmtLocal}
            todayYmd={todayYmd(tz)}
            dateYmd={boardDate}
            searchQ={boardSearch}
            refreshKey={boardRefreshKey}
            onCsvProvider={setCsvProvider}
          />
        )}

        {screen === 'incoming' && (
          <IncomingScreen
            tr={tr}
            tz={tz}
            fmtLocal={fmtLocal}
            search={boardSearch}
            dateYmd={boardDate}
            onRefresh={() => void refresh()}
            onCsvProvider={setCsvProvider}
          />
        )}

        {screen === 'unmatched' && (
          <UnmatchedScreen
            rows={unmatched}
            tr={tr}
            tz={tz}
            fmtLocal={fmtLocal}
            onRefresh={refresh}
            setRows={(fn) => setUnmatched(fn)}
            onLinkOrder={(patientRaw, packetId) => void openLinkOrder(patientRaw, packetId)}
            searchQ={boardSearch}
            onCsvProvider={setCsvProvider}
          />
        )}

      {pauseDialog ? (
        <div className="modal-backdrop" onClick={() => resolvePause(false)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <p>{tr('pauseConfirm')}</p>
            <div className="row">
              <Button type="button" variant="primary" onClick={() => resolvePause(true)}>{tr('pauseConfirmOk')}</Button>
              <Button type="button" onClick={() => resolvePause(false)}>{tr('cancel')}</Button>
            </div>
          </div>
        </div>
      ) : null}

      {quitDialog ? (
        <div className="modal-backdrop" onClick={() => resolveQuit(false)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <p>{tr('quitConfirm')}</p>
            <p className="muted">{tr('quitGraceHint' as MsgKey)}</p>
            <div className="row">
              <Button type="button" variant="primary" onClick={() => resolveQuit(true)}>{tr('quitConfirmOk')}</Button>
              <Button type="button" onClick={() => resolveQuit(false)}>{tr('cancel')}</Button>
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
              <Button
                type="button"
                variant="primary"
                onClick={async () => {
                  const mode = pinForm.open;
                  const nextPin = pinForm.next;
                  const res = mode === 'remove'
                    ? await ConnectorService.RemoveServicePIN(pinForm.current)
                    : await ConnectorService.ChangeServicePIN(pinForm.current, pinForm.next, pinForm.repeat);
                  if (res?.ok) {
                    const unlockAfterSet = mode === 'change' && !hasPin;
                    setPinForm({ open: false, current: '', next: '', repeat: '' });
                    setMsg(tr('save'));
                    await refresh();
                    if (unlockAfterSet && nextPin) {
                      const unlock = await ConnectorService.ServiceUnlock(nextPin);
                      if (unlock?.ok) setService(true);
                    }
                  } else {
                    setMsg(pinMsg(res?.code));
                  }
                }}
              >
                {tr('save')}
              </Button>
              <Button type="button" onClick={() => setPinForm({ open: false, current: '', next: '', repeat: '' })}>{tr('cancel')}</Button>
            </div>
            {msg ? <p className="warn">{msg}</p> : null}
          </div>
        </div>
      ) : null}

      {codeMapModal ? (
        <div className="modal-backdrop" onClick={() => setCodeMapModal(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{tr('assignCode')}</h3>
            <label>{tr('testMapDevice')}
              <input value={codeMapModal.device} onChange={(e) => setCodeMapModal({ ...codeMapModal, device: e.target.value })} />
            </label>
            <label>{tr('testMapCode')}
              <input value={codeMapModal.deviceCode} onChange={(e) => setCodeMapModal({ ...codeMapModal, deviceCode: e.target.value })} />
            </label>
            <label>{tr('testMapEra')}
              <select
                value={codeMapForm.analyteCode}
                onChange={(e) => setCodeMapForm({ ...codeMapForm, analyteCode: e.target.value })}
              >
                <option value="">{tr('selectAnalyte')}</option>
                {codeMapForm.analyteCode
                  && !analyteCatalogOptions.includes(codeMapForm.analyteCode) ? (
                  <option value={codeMapForm.analyteCode}>{codeMapForm.analyteCode}</option>
                ) : null}
                {analyteCatalogOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            {!analyteCatalogBinding ? (
              <p className="muted">{tr('codeMapCatalogNote')}</p>
            ) : null}
            <label>{tr('serviceCode')}
              <select
                value={codeMapForm.serviceCode}
                onChange={(e) => setCodeMapForm({ ...codeMapForm, serviceCode: e.target.value })}
              >
                {serviceCatalogOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>{tr('unitFactor')}
              <input value={codeMapForm.unitFactor} onChange={(e) => setCodeMapForm({ ...codeMapForm, unitFactor: e.target.value })} placeholder="10" />
            </label>
            <div className="row">
              <Button type="button" onClick={() => setCodeMapModal(null)}>{tr('cancel')}</Button>
              <Button
                type="button"
                variant="primary"
                disabled={!codeMapModal.deviceCode || !codeMapForm.analyteCode}
                onClick={() => {
                  const factor = codeMapForm.unitFactor.trim() === '' ? null : Number(codeMapForm.unitFactor);
                  void ConnectorService.UpsertCodeMapRule(
                    codeMapModal.device,
                    codeMapModal.deviceCode,
                    codeMapForm.analyteCode,
                    codeMapForm.serviceCode || '',
                    Number.isFinite(factor as number) ? (factor as number) : null,
                  ).then(async (res: any) => {
                    if (res?.ok) {
                      await ConnectorService.RematchAfterCodeMap();
                      setMsg(res?.message ? `${tr('save')}: ${res.message}` : tr('save'));
                      setCodeMapModal(null);
                      const b = await loadTestMapBundle();
                      setTestMapRules(b.rules);
                      setTestMapUnmapped(b.unmapped);
                      void refresh();
                    } else {
                      setMsg(res?.message || res?.code || tr('reason_send_failed'));
                    }
                  }).catch((e: any) => setMsg(String(e?.message || e)));
                }}
              >
                {tr('save')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {linkModal ? (
        <div className="modal-backdrop" onClick={() => setLinkModal(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{tr('linkOrderTitle')}</h3>
            <p className="muted">{linkModal.patientRaw}</p>
            {linkBusy ? <p>{tr('refresh')}…</p> : (
              <>
                <label>{tr('linkOrderPick')}
                  <select value={linkSelected} onChange={(e) => setLinkSelected(e.target.value)}>
                    <option value="">—</option>
                    {linkOrders.map((o) => (
                      <option key={o.id} value={o.id}>{o.patientRef?.refCode || o.id} · {o.status}</option>
                    ))}
                  </select>
                </label>
                <p className="muted">{linkLines.length} {tr('results')}</p>
                <div className="row">
                  <Button type="button" onClick={() => setLinkModal(null)}>{tr('cancel')}</Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!linkSelected || !linkLines.length}
                    onClick={() =>
                      void ConnectorService.EnqueueStaffResults(
                        linkSelected,
                        JSON.stringify(linkLines.map((l) => ({
                          code: l.code,
                          value: l.value,
                          unit: l.unit,
                          flag: l.flag,
                        }))),
                      ).then((res) => {
                        if (res?.ok) {
                          setMsg(tr('save'));
                          setLinkModal(null);
                          void refresh();
                        } else {
                          setMsg(res?.message || res?.code || tr('reason_send_failed'));
                        }
                      })
                    }
                  >
                    {tr('linkOrderSend')}
                  </Button>
                </div>
              </>
            )}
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
                <Button type="button" onClick={() => window.print()}>{tr('print')}</Button>
                <Button type="button" onClick={() => setModal(null)}>×</Button>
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
                    <td
                      className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}
                      title={
                        ln.deviceValue
                          ? `${ln.deviceValue}${ln.deviceUnits ? ` ${ln.deviceUnits}` : ''} → ${ln.value}${ln.units ? ` ${ln.units}` : ''}`
                          : undefined
                      }
                    >
                      {ln.value}
                    </td>
                    <td>{ln.units || '—'}</td>
                    <td>{ln.normText || '—'} <span className="muted">{ln.normSource}</span></td>
                    <td className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}>{ln.flag || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">
              {tr('col_received')}: {fmtLocal(modal.receivedAt, tz)} · {(modal.devices || []).join(', ')}
              {modal.hasRepeat ? ` · ${tr('repeat')}` : ''}
              {(modal.lines || []).some((ln: any) => ln.seq) ? ` · SEQ ${(modal.lines || []).map((ln: any) => ln.seq).filter(Boolean)[0]}` : ''}
              {(modal.lines || []).some((ln: any) => ln.sampleRef) ? ` · SID ${(modal.lines || []).map((ln: any) => ln.sampleRef).filter(Boolean)[0]}` : ''}
            </p>
          </div>
        </div>
      ) : null}

      </main>
      <StatusBar
        tr={tr}
        receiveState={summary.paused ? 'paused' : summary.state === 'stopped' ? 'offline' : 'active'}
        devices={(devices || []).map((d: any) => ({
          name: d.name || d.device || '?',
          ok: d.lastError ? 'error' : (d.lastPacketAt || d.LastPacketAt) ? 'ok' : 'stale',
          lastAt: d.lastPacketAt || d.LastPacketAt,
        }))}
        eraState={(eraLink.state as any) || (eraOffline ? 'offline' : session?.paired ? 'connected' : session?.awaitingApproval ? 'pending' : 'offline')}
        eraHint={eraLink.lastError || (eraOffline && eraCachedAt ? eraCachedAt : undefined)}
        queueN={queuePending}
        queueError={queueHasError}
        attentionN={attentionN}
        techMode={!!service}
        userName={session?.fullName || undefined}
        version={version}
        updateDot={!!updateBanner?.visible}
        onClickZone={(z) => {
          if (z === 'attention') setScreen('unmatched');
          if (z === 'queue') setDialog('queue');
          if (z === 'era') setDialog('settings.era');
          if (z === 'devices') setDialog('devices.portStatus');
          if (z === 'receive') askPause();
          if (z === 'version') setDialog('help.about');
        }}
      />
      <DialogFrame tr={tr} title={tr('dlg.general.title' as MsgKey)} open={dialog === 'settings.general'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <label>{tr('timezone' as MsgKey) || 'Timezone'}
          <input
            value={settings?.timezone || tz}
            onChange={(e) => settings && setSettings({ ...settings, timezone: e.target.value })}
          />
        </label>
        <p className="muted">{tr('dlg.general.noLang' as MsgKey)}</p>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.settings.era' as MsgKey)}
        open={dialog === 'settings.era'}
        onCancel={() => setDialog(null)}
        onOk={async () => {
          if (settings && service) {
            await ConnectorService.SaveSettings(settings, captureCfg ?? { listeners: [] });
          }
          setDialog(null);
        }}
      >
        <label>{tr('eraApi')}
          <input
            value={settings?.era?.apiUrl || ''}
            disabled={!service}
            onChange={(e) => settings && setSettings({ ...settings, era: { ...settings.era, apiUrl: e.target.value } })}
          />
        </label>
        {service ? (
          <label>{tr('controlPlaneUrl' as MsgKey)}
            <input
              value={settings?.era?.controlPlaneUrl || ''}
              onChange={(e) => settings && setSettings({ ...settings, era: { ...settings.era, controlPlaneUrl: e.target.value } })}
            />
          </label>
        ) : (
          <p className="muted">{tr('urlResolveFail' as MsgKey)}</p>
        )}
        <p className="muted">{session?.organizationName || session?.orgNo || '—'}</p>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.settings.pin' as MsgKey)}
        open={dialog === 'settings.pin' || dialog === 'pin'}
        onCancel={() => { setDialog(null); setPinForm({ open: false, current: '', next: '', repeat: '' }); }}
        onOk={async () => {
          if (!service && hasPin) {
            const res = await ConnectorService.ServiceUnlock(pinForm.current);
            if (res?.ok) setService(true);
            else setMsg(pinMsg(res?.code));
          }
          setDialog(null);
        }}
      >
        {hasPin ? (
          <label>{tr('pinCurrent')}
            <input
              type="password"
              inputMode="numeric"
              value={pinForm.current}
              onChange={(e) => setPinForm({ ...pinForm, open: pinForm.open || 'change', current: e.target.value.replace(/\D/g, '').slice(0, 8) })}
            />
          </label>
        ) : (
          <p className="muted">{tr('pinSet' as MsgKey)}</p>
        )}
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('menu.help.shortcuts' as MsgKey)} open={dialog === 'help.shortcuts'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <ul className="shortcuts-list">
          <li>F5 — {tr('menu.view.refresh' as MsgKey)}</li>
          <li>F11 — {tr('menu.view.fullscreen' as MsgKey)}</li>
          <li>Ctrl+1 / 2 / 3 — {tr('tab.board' as MsgKey)} / {tr('tab.unmatched' as MsgKey)} / {tr('tab.incoming' as MsgKey)}</li>
          <li>Ctrl+F — {tr('searchPh')}</li>
          <li>Esc — {tr('cancel')}</li>
          <li>Alt+F4 — {tr('menu.file.quit' as MsgKey)}</li>
        </ul>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.settings.archive' as MsgKey)}
        open={dialog === 'settings.archive'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        <p className="muted">{tr('dlg.archive.title' as MsgKey)}</p>
        <p>{tr('archive.openCount' as MsgKey).replace('{n}', String(unmatchedOpenCount))}</p>
        <p className="muted">{tr('archive.activePolicy' as MsgKey).replace('{h}', '72').replace('{d}', '30').replace('{checkout}', tr('archive.checkoutOn' as MsgKey))}</p>
        <ul>
          <li>{tr('archive.policy72h' as MsgKey)}</li>
          <li>{tr('archive.policy30d' as MsgKey)}</li>
          <li>{tr('archive.policyGrace' as MsgKey)}</li>
        </ul>
        <div className="row">
          <Button type="button" disabled title={tr('menu.later.v045' as MsgKey)}>
            {tr('archive.editLater' as MsgKey)}
          </Button>
        </div>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.settings.idRule' as MsgKey)}
        open={dialog === 'settings.idRule'}
        onCancel={() => setDialog(null)}
        onOk={async () => {
          if (settings) {
            await ConnectorService.SaveSettings(settings, captureCfg ?? { listeners: [] });
          }
          setDialog(null);
        }}
      >
        <label>{tr('patientId')}
          <input
            value={String(settings?.idRule?.digits ?? 6)}
            onChange={(e) =>
              settings &&
              setSettings({
                ...settings,
                idRule: { ...settings.idRule, digits: Number(e.target.value) || 6 },
              })
            }
          />
        </label>
        {idTrial.raw || idTrial.display ? (
          <p className="muted">{idTrial.display || idTrial.canon || idTrial.raw}</p>
        ) : (
          <p className="muted">P-######</p>
        )}
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.devices.portStatus' as MsgKey)}
        open={dialog === 'devices.portStatus'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        {(devices || []).length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="device-dialog-list">
            {(devices || []).map((d: any) => (
              <li key={d.name || d.device}>
                <span className={'dot ' + (d.status === 'error' || d.lastError ? 'red' : d.status === 'paused' ? 'yellow' : 'green')} />
                {humanDeviceLabel(d.device || d.driver || d.name)} · {d.name}
                {d.addr ? ' · ' + d.addr : ''}
                {' · ' + (d.status || '—')}
                {d.lastPacketAt ? ' · ' + fmtLocal(d.lastPacketAt, tz) : ''}
                {d.lastError ? ' · ' + d.lastError : ''}
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <Button type="button" onClick={askPause}>
            {summary.paused ? tr('resume') : tr('pause')}
          </Button>
        </div>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.devices.testConnection' as MsgKey)}
        open={dialog === 'devices.testConnection'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        {!service ? <p className="muted">{tr('menu.disabled.techMode' as MsgKey)}</p> : null}
        {(captureCfg?.listeners || []).length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="device-dialog-list">
            {(captureCfg?.listeners || []).map((l: any) => {
              const key = String(l.name || l.addr || '');
              const res = probeResults[key];
              return (
                <li key={key}>
                  {humanDeviceLabel(l.device || l.driver || l.name)} · {l.name} · {l.addr || '—'}
                  {res === undefined ? '' : res === '' ? ' · ' + tr('probe.ok' as MsgKey) : ' · ' + tr('probe.fail' as MsgKey) + ': ' + res}
                </li>
              );
            })}
          </ul>
        )}
        <div className="row">
          <Button
            type="button"
            variant="primary"
            disabled={!service}
            onClick={() => {
              void (async () => {
                const next: Record<string, string> = {};
                for (const l of captureCfg?.listeners || []) {
                  const key = String(l.name || l.addr || '');
                  try {
                    const err = await ConnectorService.ProbeListenerPort(l.transport || 'tcp', l.addr || '');
                    next[key] = typeof err === 'string' ? err : '';
                  } catch (e: any) {
                    next[key] = String(e?.message || e);
                  }
                }
                setProbeResults(next);
              })();
            }}
          >
            {tr('probe.run' as MsgKey)}
          </Button>
        </div>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.devices.restart' as MsgKey)}
        open={dialog === 'devices.restart'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        {!service ? <p className="muted">{tr('menu.disabled.techMode' as MsgKey)}</p> : null}
        <p className="muted">{restartMsg || '—'}</p>
        <div className="row">
          <Button
            type="button"
            variant="primary"
            disabled={!service}
            onClick={() => {
              void ConnectorService.ApplyListeners().then((res) => {
                const restarted = (res?.restarted || []).join(', ');
                const errs = res?.errors ? Object.entries(res.errors).map(([k, v]) => k + ': ' + v).join('; ') : '';
                setRestartMsg((restarted ? tr('restart.done' as MsgKey) + ': ' + restarted : tr('restart.done' as MsgKey)) + (errs ? ' · ' + errs : ''));
                void refresh();
              });
            }}
          >
            {tr('restart.run' as MsgKey)}
          </Button>
        </div>
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.devices.releaseMode' as MsgKey)}
        open={dialog === 'devices.releaseMode'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        {!service ? <p className="muted">{tr('menu.disabled.techMode' as MsgKey)}</p> : null}
        {(captureCfg?.listeners || []).length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="device-dialog-list">
            {(captureCfg?.listeners || []).map((l: any) => {
              const serverRaw = String(l.serverSendMode || '');
              const localRaw = String(l.localSendMode || '');
              const serverMode = serverRaw ? normalizeSendMode(serverRaw) : null;
              const eff = effectiveSendMode(serverRaw, localRaw);
              const allowed = allowedLocalModes(serverRaw, !!service);
              const selectValue: SendModeCode = localRaw
                ? normalizeSendMode(localRaw)
                : eff;
              const selectOpts = allowed.includes(selectValue) ? allowed : ([selectValue, ...allowed] as SendModeCode[]);
              const labelFor = (m: SendModeCode) =>
                m === 'AUTO_SEND'
                  ? tr('sendModeAuto')
                  : m === 'CAPTURE_ONLY'
                    ? tr('sendModeCaptureOnly')
                    : tr('sendModeConfirm' as MsgKey);
              const mismatch = sendModesMismatch(serverRaw, localRaw);
              return (
                <li key={l.name}>
                  <div>
                    {humanDeviceLabel(l.device || l.driver || l.name)} · {l.name}
                  </div>
                  <div className="muted">
                    {tr('sendModeServer' as MsgKey)}:{' '}
                    {serverMode ? labelFor(serverMode) + ' ' + tr('sendModeFromServer') : '—'}
                    {' · '}
                    {tr('sendModeEffective' as MsgKey)}: {labelFor(eff)}
                  </div>
                  {mismatch ? (
                    <div style={{ color: 'var(--era-warn)' }}>
                      {tr('sendModeMismatchWarn' as MsgKey).replace('{server}', labelFor(serverMode!))}
                    </div>
                  ) : null}
                  <select
                    disabled={!service || selectOpts.length === 0}
                    value={selectValue}
                    onChange={(e) => {
                      void ConnectorService.SetLocalSendMode(l.name, e.target.value).then((res: any) => {
                        if (res && res.ok === false) {
                          setMsg(tr('sendModeServerReject' as MsgKey));
                        }
                        void refresh();
                      });
                    }}
                  >
                    {selectOpts.map((m) => (
                      <option key={m} value={m}>
                        {labelFor(m)}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        )}
      </DialogFrame>
      <DialogFrame
        tr={tr}
        title={tr('menu.devices.testmap' as MsgKey)}
        open={dialog === 'devices.testmap'}
        onCancel={() => setDialog(null)}
        onOk={() => setDialog(null)}
      >
        {!service ? <p className="muted">{tr('menu.disabled.techMode' as MsgKey)}</p> : null}
        <h4>{tr('testMapUnmapped')}</h4>
        {(testMapUnmapped || []).length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul>
            {(testMapUnmapped || []).slice(0, 40).map((u: any, i: number) => (
              <li key={(u.device || '') + '-' + (u.deviceCode || u.code || i)}>
                {(u.device || '?') + ' · ' + (u.deviceCode || u.code || '?') + ' '}
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!service}
                  onClick={() => setCodeMapModal({ device: String(u.device || ''), deviceCode: String(u.deviceCode || u.code || '') })}
                >
                  {tr('assignCode')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <h4>{tr('testMapAdd')}</h4>
        <ul>
          {(testMapRules || []).slice(0, 60).map((r: any, i: number) => (
            <li key={(r.device || '') + '-' + (r.deviceCode || r.match || i)}>
              {(r.device || '?') + ' · ' + (r.deviceCode || r.match || '?') + ' → ' + (r.analyteCode || r.era || r.code || '—') + ' '}
              {service ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    void deleteTestMapRule(String(r.device || ''), String(r.deviceCode || r.match || ''), String(r.analyteCode || r.era || r.code || '')).then(async () => {
                      const b = await loadTestMapBundle();
                      setTestMapRules(b.rules);
                      setTestMapUnmapped(b.unmapped);
                    });
                  }}
                >
                  {tr('testMapRemove')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('dlg.queue.title' as MsgKey)} open={dialog === 'queue'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <QueueScreen
          tr={tr}
          items={queueItems}
          setItems={setQueueItems}
          deletePin={deletePin}
          setDeletePin={setDeletePin}
          onRefresh={() => void refresh()}
          setMsg={setMsg}
        />
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('dlg.audit.title' as MsgKey)} open={dialog === 'audit'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <div lang={lang}>
          <AuditScreen
            tr={tr}
            items={auditItems}
            setItems={setAuditItems}
            filter={auditFilter}
            setFilter={setAuditFilter}
            setMsg={setMsg}
          />
        </div>
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('dlg.eventLog.title' as MsgKey)} open={dialog === 'eventLog'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        {diagJournal.length === 0 ? (
          <p className="muted">{tr('journalEmpty')}</p>
        ) : (
          <table className="grid">
            <thead>
              <tr>
                <th>{tr('journalAt')}</th>
                <th>{tr('journalDevice')}</th>
                <th>{tr('journalKind')}</th>
              </tr>
            </thead>
            <tbody>
              {diagJournal.map((row, i) => (
                <tr key={`${row.at ?? ''}-${row.packetId ?? i}`}>
                  <td>{row.at ? fmtLocal(row.at, tz) : '—'}</td>
                  <td>{row.device || '—'}</td>
                  <td>{row.kind || row.summary || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('dlg.packets.title' as MsgKey)} open={dialog === 'packets'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <p>{tr('rawPacketsCount').replace('{count}', String(packets.length))}</p>
        <div className="row">
          <Button type="button" onClick={() => void ConnectorService.ListPackets().then((p) => setPackets(p ?? []))}>{tr('refresh')}</Button>
          <Button
            type="button"
            onClick={async () => {
              try {
                const dir = await ConnectorService.ExportCapture();
                setMsg(`${tr('exportDone')}: ${dir}`);
              } catch (e: any) {
                setMsg(String(e?.message || e));
              }
            }}
          >
            {tr('menu.file.diagnostics' as MsgKey)}
          </Button>
        </div>
        <pre className="mono" style={{ maxHeight: 280 }}>
          {(packets || []).slice(0, 40).map((p: any) => `${p.receivedAt || ''} ${p.device || p.listener || ''} ${p.id || ''}`).join('\n') || '—'}
        </pre>
      </DialogFrame>
      <DialogFrame tr={tr} title={tr('dlg.about.title' as MsgKey)} open={dialog === 'help.about'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <p><strong>ERA Lab Connector</strong> v{version}</p>
        <p className="muted">{tr('appTitle')}</p>
        <div className="row">
          <Button type="button" onClick={() => void ConnectorService.OpenFolder('data')}>{tr('menu.file.openData' as MsgKey)}</Button>
          <Button type="button" onClick={() => void ConnectorService.OpenFolder('logs')}>{tr('menu.file.openLogs' as MsgKey)}</Button>
        </div>
      </DialogFrame>
      <style>{`
        .pause-banner{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .queue-attention{margin-top:0;}
        .capture-effective{margin-bottom:12px;}
        .mono-inline{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all;}
        .chip.warn{background:#FEF3C7;border-color:#F59E0B;color:#92400E;}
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
        .nav{width:220px;align-items:stretch;padding:12px;display:flex;flex-direction:column;gap:4px;border-right:1px solid var(--era-border);background:#fff;}
        .nav .brand{font-weight:700;font-size:15px;text-align:left;}
        .nav button{width:100%;justify-content:flex-start;text-align:left;font-weight:600;border:0;background:transparent;padding:10px 12px;border-radius:8px;cursor:pointer;color:var(--era-text);border-left:3px solid transparent;}
        .nav button.active{border-left-color:var(--era-primary);background:var(--era-row-hover);}
        .nav button:hover{background:#EBEDF0;}
        .nav-bottom{margin-top:auto;display:flex;flex-direction:column;gap:6px;align-items:stretch;}
        .user-card{margin:8px 0;padding:10px;border:1px solid var(--era-border);border-radius:10px;background:var(--era-thead-bg);text-align:left;}
        .user-card-name{font-weight:700;font-size:13px;}
        .user-card-role{font-size:12px;color:var(--era-muted);}
        .fixed-cols{table-layout:fixed;width:100%;}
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
    </ToastProvider>
  );
}

export default App;
