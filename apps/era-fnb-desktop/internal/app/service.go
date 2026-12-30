// Package app is the F&B desktop service the UI binds to.
package app

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"era/desktop-shell/audit"
	"era/desktop-shell/eraapi"
	"era/desktop-shell/outbox"
	"era/desktop-shell/print"
	"era/desktop-shell/quit"
	"era/desktop-shell/secrets"
	"era/desktop-shell/update"
	"era/fnb-desktop/internal/cache"
	"era/fnb-desktop/internal/config"
	"era/fnb-desktop/internal/pos"
	"era/fnb-desktop/internal/version"
)

// Snapshot is the UI read model. Tokens are never included.
type Snapshot struct {
	Version          string            `json:"version"`
	Language         string            `json:"language"`
	Phase            string            `json:"phase"`
	OrgCode          string            `json:"orgCode"`
	BaseURL          string            `json:"baseUrl"`
	ErrorCode        string            `json:"errorCode"`
	ErrorDetail      string            `json:"errorDetail"`
	RetryAfter       string            `json:"retryAfter"`
	DeviceStatus     string            `json:"deviceStatus"`
	StatusReason     string            `json:"statusReason"`
	Profile          string            `json:"profile"`
	Kiosk            bool              `json:"kiosk"`
	TechnicalMode    bool              `json:"technicalMode"`
	Offline          bool              `json:"offline"`
	Outbox           int               `json:"outbox"`
	PolicyAt         string            `json:"policyAt"`
	Fiscal           string            `json:"fiscal"`
	PrintersReady    int               `json:"printersReady"`
	PrintersTotal    int               `json:"printersTotal"`
	Printers         []PrinterView     `json:"printers"`
	Journal          []audit.Grouped   `json:"journal"`
	PrintUnknown     bool              `json:"printUnknown"`
	LocalPrinter     string            `json:"localPrinter"`
	APIVersion       string            `json:"apiVersion"`
	MinClientVersion string            `json:"minClientVersion"`
	VersionMismatch  bool              `json:"versionMismatch"`
	ServerOlder      bool              `json:"serverOlder"`
	Switches         map[string]string `json:"switches"`
	PaymentMethods   []PaymentMethod   `json:"paymentMethods"`
	OutletName       string            `json:"outletName"`
	StaffName        string            `json:"staffName"`
	StaffRole        string            `json:"staffRole"`
	StaffAuthError      string `json:"staffAuthError"`
	StaffRestorePending bool   `json:"staffRestorePending"`
	DeviceID            string `json:"deviceId"`
	Permissions      []string          `json:"permissions"`
	FiscalWarning    string            `json:"fiscalWarning"`
	ShiftFiscalNote  string            `json:"shiftFiscalNote"`
	KitchenAlert     string            `json:"kitchenAlert"`
	PrintRoutes      []fbRoute         `json:"printRoutes"`
	KdsWarnMin       int               `json:"kdsWarnMin"`
	KdsLateMin       int               `json:"kdsLateMin"`
}

// fbRoute is one policy routing row exposed to the settings dialog.
type fbRoute struct {
	DocumentType string `json:"documentType"`
	Station      string `json:"station"`
	CategoryID   string `json:"categoryId"`
	PrinterID    string `json:"printerId"`
	Copies       int    `json:"copies"`
	HallID       string `json:"hallId"`
	DeviceID     string `json:"deviceId"`
}

// RelayJob is a kitchen ticket this terminal must print for another sender.
type RelayJob struct {
	ClientPrintJobID string         `json:"clientPrintJobId"`
	PrinterID        string         `json:"printerId"`
	PayloadB64       string         `json:"payloadB64"`
	DocumentType     string         `json:"documentType"`
	Payload          map[string]any `json:"payload,omitempty"`
}

// PaymentMethod is one tender from org payment methods.
type PaymentMethod struct {
	Code       string `json:"code"`
	Label      string `json:"label"`
	FiscalHint string `json:"fiscalHint"`
}

// PrinterView is one cached printer.
type PrinterView struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	WidthMm   int    `json:"widthMm"`
	CodePage  string `json:"codePage"`
	Host      string `json:"host"`
	Port      int    `json:"port"`
	Status    string `json:"status"`
	DrawerPin *int   `json:"drawerPin"`
}

// Service is the desktop session, cache, and outbox.
type Service struct {
	mu              sync.Mutex
	quitFlag        quit.Flag
	settings        config.Settings
	secrets         *secrets.Store
	out             *outbox.Queue
	cache           *cache.Store
	printQ          *print.Queue
	printHub        *print.Hub
	spool           print.Spooler
	kitchenAlert    string
	relayInbox      []RelayJob
	http            *http.Client
	layoutRoot      string
	settingsP       string
	now             func() time.Time
	orgCode         string
	baseURL         string
	profile         string
	kiosk           bool
	managerOK       bool
	offline         bool
	policy          policyDoc
	policyAt        string
	journal         []audit.Event
	installID       string
	staffName       string
	staffRole       string
	staffAuthError  string
	staffSessionGen  uint64
	appCtx           context.Context
	staffWatchCancel context.CancelFunc
	staffWatchWg     sync.WaitGroup
	permissions      []string
	floor           pos.Floor
	catalog         pos.Catalog
	printJobs       []PrintJobView
	remoteKds       []KdsLine
	streamStop      chan struct{}
	localPrinter    string
	localWidth      int
	fiscalWarning   string
	shiftFiscalNote string
	closed          []pos.Ticket
	updateReady     string
	updateURL       string
	updateSHA       string
	lastErrorCode   string
	lastErrorDetail string
	lastRetryAfter  string
}

type policyDoc struct {
	APIVersion       string            `json:"apiVersion"`
	MinClientVersion string            `json:"minClientVersion"`
	HeartbeatSec     int               `json:"heartbeatSec"`
	FiscalRoute      string            `json:"fiscalRoute"`
	Printers         []PrinterView     `json:"printers"`
	Switches         map[string]string `json:"switches"`
	PaymentMethods   []PaymentMethod   `json:"paymentMethods"`
	OutletName       string            `json:"outletName"`
	Profile          string            `json:"profile"`
	DeviceStatus     string            `json:"deviceStatus"`
	PrinterBinding   struct {
		PrinterID          string `json:"printerId"`
		WindowsPrinterName string `json:"windowsPrinterName"`
	} `json:"printerBinding"`
	KitchenRoutes           []fbRoute `json:"kitchenRoutes"`
	DefaultKitchenPrinterID string    `json:"defaultKitchenPrinterId"`
	PrintRelayDeviceID      string    `json:"printRelayDeviceId"`
	ServerOwnedKitchenPrint bool      `json:"serverOwnedKitchenPrint"`
	KdsWarnMin              int       `json:"kdsWarnMin"`
	KdsLateMin              int       `json:"kdsLateMin"`
	UpdatePublicKey         string    `json:"updatePublicKey"`
}

// Options opens a service over an already-created layout directory.
type Options struct {
	Root           string
	Settings       string
	HTTP           *http.Client
	Spool          print.Spooler
	Now            func() time.Time
	NoBackground   bool
}

// Open builds the service.
func Open(opt Options) (*Service, error) {
	if opt.Now == nil {
		opt.Now = time.Now
	}
	if opt.HTTP == nil {
		opt.HTTP = http.DefaultClient
	}
	if opt.Spool == nil {
		opt.Spool = &print.FakeSpooler{}
	}
	if err := os.MkdirAll(filepath.Join(opt.Root, "data"), 0o700); err != nil {
		return nil, err
	}
	settings, err := config.Load(opt.Settings)
	if err != nil {
		return nil, err
	}
	q, err := outbox.Open(filepath.Join(opt.Root, "data", "outbox.db"))
	if err != nil {
		return nil, err
	}
	c, err := cache.Open(filepath.Join(opt.Root, "data", "cache.db"))
	if err != nil {
		return nil, err
	}
	s := &Service{
		settings:   settings,
		secrets:    secrets.NewStore(filepath.Join(opt.Root, "data")),
		out:        q,
		cache:      c,
		printQ:     print.NewQueue(),
		printHub:   print.NewHub(),
		spool:      opt.Spool,
		http:       opt.HTTP,
		layoutRoot: opt.Root,
		settingsP:  opt.Settings,
		now:        opt.Now,
	}
	if raw, at, ok, _ := c.Get("policy"); ok {
		_ = json.Unmarshal([]byte(raw), &s.policy)
		s.policyAt = at
		s.profile = s.policy.Profile
		s.kiosk = strings.EqualFold(s.profile, "WAITER_KIOSK")
		s.localPrinter = s.policy.PrinterBinding.WindowsPrinterName
	}
	if raw, _, ok, _ := c.Get("catalog"); ok {
		if cat, floor, err := pos.LoadCatalog(raw); err == nil {
			s.catalog = cat
			s.floor = floor
		}
	}
	if raw, _, ok, _ := c.Get("floor"); ok {
		_ = json.Unmarshal([]byte(raw), &s.floor)
	}
	if raw, _, ok, _ := c.Get("localPrinter"); ok {
		var bind struct {
			Name  string `json:"name"`
			Width int    `json:"width"`
		}
		if json.Unmarshal([]byte(raw), &bind) == nil {
			s.localPrinter = bind.Name
			s.localWidth = bind.Width
		}
	}
	if raw, _, ok, _ := c.Get("printJobs"); ok {
		_ = json.Unmarshal([]byte(raw), &s.printJobs)
	}
	s.installID = s.loadInstallID()
	s.loadPersistedConnection()
	s.mu.Lock()
	if dev, _ := s.secrets.Load(); dev.StaffToken != "" {
		s.loadCachedStaffIdentityLocked()
	}
	s.mu.Unlock()
	if !opt.NoBackground {
		watchCtx, watchCancel := context.WithCancel(context.Background())
		s.staffWatchCancel = watchCancel
		s.appCtx = watchCtx
		s.staffWatchWg.Add(1)
		go func() {
			defer s.staffWatchWg.Done()
			s.runStaffSessionWatch(watchCtx)
		}()
		s.runBootstrapAsync(watchCtx)
	}
	return s, nil
}

func (s *Service) backgroundContext() context.Context {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.appContextLocked()
}

// appContextLocked returns the lifecycle context; caller must hold s.mu.
func (s *Service) appContextLocked() context.Context {
	if s.appCtx != nil {
		return s.appCtx
	}
	return context.Background()
}

func (s *Service) runBootstrapAsync(ctx context.Context) {
	if ctx == nil {
		return
	}
	s.staffWatchWg.Add(1)
	go func() {
		defer s.staffWatchWg.Done()
		s.bootstrapAfterOpen(ctx)
	}()
}

// Close releases databases.
func (s *Service) Close() {
	s.mu.Lock()
	cancel := s.staffWatchCancel
	s.staffWatchCancel = nil
	s.stopKitchenStreamLocked()
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	s.staffWatchWg.Wait()
	_ = s.out.Close()
	_ = s.cache.Close()
}

// Version is the product version.
func (s *Service) Version() string { return version.Version() }

// IsQuitting reports the atomic quit flag.
func (s *Service) IsQuitting() bool { return s.quitFlag.IsQuitting() }

// BeginQuit sets the flag before process exit or restart.
func (s *Service) BeginQuit() { s.quitFlag.BeginQuit() }

// EndShift clears the staff session and leaves the process running.
func (s *Service) EndShift() {
	s.mu.Lock()
	defer s.mu.Unlock()
	dev, _ := s.secrets.Load()
	dev.StaffToken = ""
	_ = s.secrets.Save(dev)
	s.staffSessionGen++
	s.staffName = ""
	s.staffRole = ""
	s.staffAuthError = ""
	s.permissions = nil
	s.managerOK = false
	s.stopKitchenStreamLocked()
	s.clearCachedStaffIdentity()
	s.note("info", "shift.end", "shift ended")
}

// WindowCloseAction is the quit-policy result for the current session.
func (s *Service) WindowCloseAction() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	dev, _ := s.secrets.Load()
	return string(quit.DecideWindowClose(quit.CloseInput{
		Quitting:        s.quitFlag.IsQuitting(),
		Authenticated:   dev.StaffToken != "" && dev.Status == "ACTIVE",
		Kiosk:           s.kiosk,
		ManagerUnlocked: s.managerOK,
	}))
}

// UnlockManager allows a kiosk close after a manager PIN check on the server.
// Milestone 2.0 records the local unlock only; the PIN round-trip is later.
func (s *Service) UnlockManager() { s.mu.Lock(); s.managerOK = true; s.mu.Unlock() }

// PendingOutbox is the count shown in the quit warning.
func (s *Service) PendingOutbox() int {
	n, _ := s.out.CountPending()
	return n
}

// SetLanguage persists az, ru, or en.
func (s *Service) SetLanguage(lang string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.settings.Language = lang
	return config.Save(s.settingsP, s.settings)
}

// GetLanguage returns the saved language.
func (s *Service) GetLanguage() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.settings.Language
}

// SetTechnicalMode toggles the hidden technician mode.
func (s *Service) SetTechnicalMode(on bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.settings.TechnicalMode = on
	if !on {
		s.settings.ServerURL = ""
	}
	return config.Save(s.settingsP, s.settings)
}

// SetManualServerURL is refused outside technician mode.
func (s *Service) SetManualServerURL(raw string) error {
	s.mu.Lock()
	if !s.settings.TechnicalMode {
		s.mu.Unlock()
		return errors.New("technical_mode_required")
	}
	if err := config.ValidateURL(raw); err != nil {
		s.mu.Unlock()
		return err
	}
	s.settings.ServerURL = strings.TrimRight(strings.TrimSpace(raw), "/")
	s.baseURL = s.settings.ServerURL
	err := config.Save(s.settingsP, s.settings)
	s.persistConnectionLocked()
	bg := s.appContextLocked()
	s.mu.Unlock()
	if err != nil {
		return err
	}
	s.runBootstrapAsync(bg)
	return nil
}

// ConnectOrg resolves the organisation code through the control plane.
func (s *Service) ConnectOrg(ctx context.Context, orgCode string) error {
	s.mu.Lock()
	cp := s.settings.ControlPlaneURL
	manual := ""
	if s.settings.TechnicalMode {
		manual = s.settings.ServerURL
	}
	s.mu.Unlock()
	if manual != "" {
		s.mu.Lock()
		s.orgCode = strings.TrimSpace(orgCode)
		s.baseURL = manual
		s.persistConnectionLocked()
		bg := s.appContextLocked()
		s.mu.Unlock()
		s.runBootstrapAsync(bg)
		return nil
	}
	res, err := eraapi.Resolve(ctx, s.http, cp, strings.TrimSpace(orgCode), "fnb")
	s.mu.Lock()
	s.orgCode = strings.TrimSpace(orgCode)
	if res.Kind == eraapi.ResolveSuspended {
		s.lastErrorCode = "org_suspended"
		s.lastErrorDetail = ""
		s.lastRetryAfter = ""
		s.note("error", "resolve.suspended", "suspended")
		s.mu.Unlock()
		return errors.New("org_suspended")
	}
	if res.Kind == eraapi.ResolveRateLimited {
		s.lastErrorCode = "rate_limited"
		s.lastRetryAfter = res.RetryAfter
		s.lastErrorDetail = ""
		s.mu.Unlock()
		return fmt.Errorf("rate_limited:%s", res.RetryAfter)
	}
	if res.Kind == eraapi.ResolveNotFound {
		s.lastErrorCode = "org_not_found"
		s.lastErrorDetail = ""
		s.lastRetryAfter = ""
		s.mu.Unlock()
		return errors.New("org_not_found")
	}
	if err != nil || res.Kind != eraapi.ResolveOK {
		s.offline = true
		s.lastErrorCode = "network"
		s.lastErrorDetail = ""
		s.lastRetryAfter = ""
		s.mu.Unlock()
		return errors.New("network")
	}
	s.baseURL = strings.TrimRight(res.BaseURL, "/")
	s.offline = false
	s.lastErrorCode = ""
	s.lastErrorDetail = ""
	s.lastRetryAfter = ""
	s.persistConnectionLocked()
	bg := s.appContextLocked()
	s.mu.Unlock()
	s.runBootstrapAsync(bg)
	return nil
}

// Login exchanges staff credentials for a bearer token kept in the secret store.
func (s *Service) Login(ctx context.Context, login, password string) error {
	s.mu.Lock()
	base := s.baseURL
	s.mu.Unlock()
	if base == "" {
		s.mu.Lock()
		s.lastErrorCode = "no_server"
		s.lastErrorDetail = ""
		s.mu.Unlock()
		return errors.New("no_server")
	}
	s.mu.Lock()
	orgNo := strings.TrimSpace(s.orgCode)
	s.mu.Unlock()
	payload := map[string]string{"login": login, "password": password}
	if orgNo != "" {
		payload["orgNo"] = orgNo
	}
	var raw json.RawMessage
	status, err := eraapi.PostJSONHeaders(ctx, s.http, base+"/api/auth/login", "", staffLoginRequestHeaders(), payload, &raw)
	token, _, ok := parseStaffLoginResponse(raw)
	if err != nil || !ok {
		s.mu.Lock()
		s.lastErrorCode = "login_failed"
		s.lastErrorDetail = loginErrorDetail(status, err)
		s.mu.Unlock()
		return errors.New("login_failed")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastErrorCode = ""
	s.lastErrorDetail = ""
	s.lastRetryAfter = ""
	dev, _ := s.secrets.Load()
	dev.SetupStaffToken = token
	if err := s.secrets.Save(dev); err != nil {
		return err
	}
	s.note("info", "login.ok", "logged in")
	return nil
}

// Register asks the server to create or refresh the device row.
func (s *Service) Register(ctx context.Context) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	staff := s.registrationStaffToken()
	install := s.installID
	s.mu.Unlock()
	if staff == "" {
		return errors.New("login_required")
	}
	var parsed struct {
		DeviceID    string `json:"deviceId"`
		Status      string `json:"status"`
		ClaimSecret string `json:"claimSecret"`
		Reason      string `json:"reason"`
	}
	_, err := eraapi.PostJSON(ctx, s.http, base+"/api/fnb/desktop/v1/register", staff, map[string]string{
		"installId": install, "name": hostname(), "appVersion": version.Version(),
	}, &parsed)
	if err != nil {
		return errors.New("network")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	dev, _ = s.secrets.Load()
	dev.DeviceID = parsed.DeviceID
	dev.Status = parsed.Status
	dev.StatusReason = parsed.Reason
	if parsed.ClaimSecret != "" {
		dev.ClaimSecret = parsed.ClaimSecret
	}
	if strings.EqualFold(parsed.Status, "REVOKED") {
		dev.Token = ""
		dev.StaffToken = ""
	}
	return s.secrets.Save(dev)
}

// PollApproval reads register status. The device token arrives once.
func (s *Service) PollApproval(ctx context.Context) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if dev.DeviceID == "" {
		return errors.New("not_registered")
	}
	var parsed struct {
		Status  string `json:"status"`
		Token   string `json:"token"`
		Reason  string `json:"reason"`
		Profile string `json:"profile"`
	}
	regTok := s.registrationStaffToken()
	_, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/register/"+dev.DeviceID, regTok, dev.ClaimSecret, &parsed)
	if err != nil {
		return errors.New("network")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	dev, _ = s.secrets.Load()
	dev.Status = parsed.Status
	dev.StatusReason = parsed.Reason
	if parsed.Token != "" {
		dev.Token = parsed.Token
	}
	if parsed.Profile != "" {
		s.profile = parsed.Profile
		s.kiosk = strings.EqualFold(parsed.Profile, "WAITER_KIOSK")
	}
	if strings.EqualFold(parsed.Status, "REVOKED") {
		dev.Token = ""
		dev.StaffToken = ""
	}
	return s.secrets.Save(dev)
}

// Refresh pulls policy and catalog when the device is active, and flushes the ping outbox.
func (s *Service) Refresh(ctx context.Context) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if dev.Token == "" || !strings.EqualFold(dev.Status, "ACTIVE") {
		return errors.New("not_approved")
	}
	var policy policyDoc
	code, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/policy", dev.Token, "", &policy)
	if err != nil {
		s.mu.Lock()
		s.offline = true
		if code == http.StatusUnauthorized {
			dev.Status = "REVOKED"
			dev.Token = ""
			dev.StatusReason = "device_revoked"
			_ = s.secrets.Save(dev)
		}
		s.mu.Unlock()
		if code == http.StatusUnauthorized {
			return errors.New("device_revoked")
		}
		return errors.New("network")
	}
	var catalog json.RawMessage
	if _, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/catalog", dev.Token, "", &catalog); err != nil {
		s.mu.Lock()
		s.offline = true
		s.mu.Unlock()
		return errors.New("network")
	}
	now := s.now()
	raw, _ := json.Marshal(policy)
	_ = s.cache.Put("policy", string(raw), now)
	_ = s.cache.Put("catalog", string(catalog), now)
	if cat, floor, err := pos.LoadCatalog(string(catalog)); err == nil {
		s.mu.Lock()
		s.catalog = cat
		if len(s.floor.Tickets) == 0 {
			s.floor.Halls = floor.Halls
			s.floor.Tables = floor.Tables
		}
		s.mu.Unlock()
	}
	s.mu.Lock()
	s.policy = policy
	s.policyAt = now.UTC().Format(time.RFC3339)
	s.profile = policy.Profile
	s.kiosk = strings.EqualFold(policy.Profile, "WAITER_KIOSK")
	s.offline = false
	s.mu.Unlock()
	s.flushOutbox(ctx)
	n, _ := s.out.CountPending()
	_, _ = eraapi.PostJSON(ctx, s.http, base+"/api/fnb/desktop/v1/heartbeat", dev.Token, map[string]any{
		"appVersion":  version.Version(),
		"os":          "windows",
		"outboxDepth": n,
		"lastError":   "",
	}, nil)
	s.drainErrorPrintJobs(ctx)
	s.pullRelayJobs(ctx)
	s.startKitchenStream()
	_ = s.RestoreStaffSession(ctx)
	return nil
}

// EnqueuePing queues a test op and tries to send it.
func (s *Service) EnqueuePing(ctx context.Context) (string, error) {
	id := newID()
	if _, err := s.out.Enqueue(id, "ping", `{"kind":"ping"}`, s.now()); err != nil {
		return "", err
	}
	s.flushOutbox(ctx)
	return id, nil
}

// RetryOutbox makes failed rows eligible and flushes.
func (s *Service) RetryOutbox(ctx context.Context) error {
	if err := s.out.RetryAll(s.now()); err != nil {
		return err
	}
	s.flushOutbox(ctx)
	return nil
}

func (s *Service) flushOutbox(ctx context.Context) {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if dev.Token == "" || base == "" {
		return
	}
	items, err := s.out.Pending(s.now().Add(time.Hour))
	if err != nil {
		return
	}
	for _, it := range items {
		var payload map[string]any
		_ = json.Unmarshal([]byte(it.Payload), &payload)
		code, err := s.postStaff(ctx, base+"/api/fnb/desktop/v1/ops", dev.Token, dev.StaffToken, map[string]any{
			"clientOpId": it.ClientOpID, "kind": it.Kind, "payload": payload,
		}, nil)
		if code == http.StatusConflict {
			s.mu.Lock()
			tableID, _ := payload["tableId"].(string)
			pos.RecordConflict(&s.floor, tableID, it.Payload, `{"code":"TABLE_CONFLICT"}`, it.ClientOpID)
			s.persistFloorLocked()
			s.mu.Unlock()
			_ = s.out.MarkRetry(it.ClientOpID, "conflict", s.now())
			s.note("error", "table.conflict", "table conflict")
			continue
		}
		if err != nil {
			_ = s.out.MarkRetry(it.ClientOpID, "network", s.now())
			s.note("error", "outbox.retry", "send failed")
			continue
		}
		_ = s.out.MarkDone(it.ClientOpID)
		s.note("info", "outbox.done", "sent")
	}
}

// ListPrinters returns the cached registry. An empty policy is a valid list.
func (s *Service) ListPrinters() []PrinterView {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.policy.Printers == nil {
		return []PrinterView{}
	}
	return append([]PrinterView(nil), s.policy.Printers...)
}

// PrintTestPage renders a test page. Network printers use TCP 9100; USB uses the spooler name.
func (s *Service) PrintTestPage(ctx context.Context, printerName string, widthMm int, codePage string) error {
	payload := print.TestPage(widthMm, codePage)
	s.mu.Lock()
	printer := s.printerByNameLocked(printerName)
	s.mu.Unlock()
	drv := s.driverFor(printer, printerName)
	_, err := s.printHub.Queue(printer.ID+"|"+printerName).Submit(ctx, newID(), payload, drv)
	if err != nil {
		s.note("error", "print.error", err.Error())
		return err
	}
	s.note("info", "print.test", "test page")
	return nil
}

func (s *Service) printerByNameLocked(name string) PrinterView {
	for _, printer := range s.policy.Printers {
		if printer.Name == name || printer.ID == name {
			return printer
		}
	}
	return PrinterView{Name: name, Kind: "USB", WidthMm: 80, CodePage: "CP857"}
}

func (s *Service) driverFor(printer PrinterView, spoolerName string) print.Driver {
	if strings.EqualFold(printer.Kind, "NETWORK") {
		port := printer.Port
		if port == 0 {
			port = 9100
		}
		return &print.TCPDriver{Address: fmt.Sprintf("%s:%d", printer.Host, port)}
	}
	if strings.EqualFold(printer.Kind, "SERIAL_STUB") {
		return print.StubDriver{Kind: "COM"}
	}
	name := spoolerName
	if name == "" {
		name = printer.Name
	}
	return &print.SpoolerDriver{Spool: s.spool, Name: name}
}

// Journal returns grouped local events.
func (s *Service) Journal() []audit.Grouped {
	s.mu.Lock()
	defer s.mu.Unlock()
	return audit.GroupRepeats(append([]audit.Event(nil), s.journal...))
}

// Snapshot returns the UI model.
func (s *Service) Snapshot() Snapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	dev, _ := s.secrets.Load()
	phase := "connect"
	if s.baseURL != "" {
		phase = "login"
	}
	regTok := dev.SetupStaffToken
	if regTok == "" {
		regTok = dev.StaffToken
	}
	if regTok != "" && !strings.EqualFold(dev.Status, "ACTIVE") {
		phase = "pending"
	}
	if strings.EqualFold(dev.Status, "ACTIVE") && dev.Token != "" {
		switch {
		case strings.TrimSpace(s.baseURL) == "":
			phase = "connect"
		case dev.StaffToken == "":
			phase = "staff"
		default:
			phase = "ready"
		}
	}
	if strings.EqualFold(dev.Status, "REVOKED") {
		phase = "login"
	}
	n, _ := s.out.CountPending()
	ready := 0
	for _, p := range s.policy.Printers {
		if p.Status == "" || p.Status == "ready" {
			ready++
		}
	}
	mismatch := false
	serverOlder := false
	if s.policy.MinClientVersion != "" && update.Newer(version.Version(), s.policy.MinClientVersion) {
		mismatch = true
	}
	if s.policy.APIVersion != "" && s.policy.APIVersion < "1" {
		serverOlder = true
	}
	fiscal := s.policy.FiscalRoute
	if fiscal == "" {
		fiscal = "NOT_CONFIGURED"
	}
	switches := s.policy.Switches
	if switches == nil {
		switches = map[string]string{}
	}
	errCode := s.lastErrorCode
	retry := s.lastRetryAfter
	detail := s.lastErrorDetail
	unknown := false
	for _, job := range s.printJobs {
		if job.Status == "UNKNOWN" {
			unknown = true
			ready = 0
		}
	}
	printers := s.policy.Printers
	if printers == nil {
		printers = []PrinterView{}
	}
	staffRestorePending := phase == "ready" && dev.StaffToken != "" && strings.TrimSpace(s.baseURL) != "" &&
		(strings.TrimSpace(s.staffName) == "" || strings.TrimSpace(s.staffRole) == "") && s.staffAuthError == ""
	return Snapshot{
		Version: version.Version(), Language: s.settings.Language, Phase: phase,
		OrgCode: s.orgCode, BaseURL: s.baseURL, ErrorCode: errCode, ErrorDetail: detail, RetryAfter: retry,
		DeviceStatus: dev.Status, StatusReason: dev.StatusReason, Profile: s.profile,
		Kiosk: s.kiosk, TechnicalMode: s.settings.TechnicalMode, Offline: s.offline,
		Outbox: n, PolicyAt: s.policyAt, Fiscal: fiscal, PrintersReady: ready,
		PrintersTotal: len(s.policy.Printers), APIVersion: s.policy.APIVersion,
		MinClientVersion: s.policy.MinClientVersion, VersionMismatch: mismatch,
		ServerOlder: serverOlder, Switches: switches, OutletName: s.policy.OutletName,
		StaffName: s.staffName, StaffRole: s.staffRole, StaffAuthError: s.staffAuthError,
		StaffRestorePending: staffRestorePending,
		DeviceID: dev.DeviceID, Printers: printers, Journal: audit.GroupRepeats(append([]audit.Event(nil), s.journal...)),
		PrintUnknown: unknown, LocalPrinter: s.localPrinter, PaymentMethods: s.policy.PaymentMethods,
		Permissions: append([]string(nil), s.permissions...), FiscalWarning: s.fiscalWarning, ShiftFiscalNote: s.shiftFiscalNote,
		KitchenAlert: s.kitchenAlert, PrintRoutes: append([]fbRoute(nil), s.policy.KitchenRoutes...),
		KdsWarnMin: s.kdsWarn(), KdsLateMin: s.kdsLate(),
	}
}

func (s *Service) kdsWarn() int {
	if s.policy.KdsWarnMin > 0 {
		return s.policy.KdsWarnMin
	}
	return 10
}

func (s *Service) kdsLate() int {
	if s.policy.KdsLateMin > 0 {
		return s.policy.KdsLateMin
	}
	return 20
}

func loginErrorDetail(status int, err error) string {
	switch {
	case status == http.StatusUnauthorized:
		return "invalid_credentials"
	case status == http.StatusBadRequest:
		return "invalid_request"
	case status >= 500:
		return "server_error"
	case err != nil:
		return "network"
	default:
		return "login_failed"
	}
}

func (s *Service) note(level, code, message string) {
	s.journal = append(s.journal, audit.Event{At: s.now(), Level: level, Code: code, Message: message})
}

func (s *Service) loadInstallID() string {
	path := filepath.Join(s.layoutRoot, "data", "install-id")
	if b, err := os.ReadFile(path); err == nil {
		id := strings.TrimSpace(string(b))
		if id != "" {
			return id
		}
	}
	id := newID()
	_ = os.MkdirAll(filepath.Dir(path), 0o700)
	_ = os.WriteFile(path, []byte(id+"\n"), 0o600)
	return id
}

func newID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

func hostname() string {
	h, err := os.Hostname()
	if err != nil {
		return "desktop"
	}
	return h
}
