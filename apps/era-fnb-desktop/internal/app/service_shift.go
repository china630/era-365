package app

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"era/desktop-shell/print"
	"era/desktop-shell/update"
	fbprint "era/fnb-desktop/internal/print"
	"era/fnb-desktop/internal/version"
)

// ShiftView is the Növbə tab read model.
type ShiftView struct {
	Status         string        `json:"status"`
	ShiftID        string        `json:"shiftId"`
	OpenedAt       string        `json:"openedAt"`
	OpeningCash    float64       `json:"openingCash"`
	Expected       float64       `json:"expected"`
	Counted        *float64      `json:"counted"`
	Variance       *float64      `json:"variance"`
	CashSales      float64       `json:"cashSales"`
	CashInTotal    float64       `json:"cashInTotal"`
	DropsTotal     float64       `json:"dropsTotal"`
	ReconcileMode  string        `json:"reconcileMode"`
	OpenTickets    int           `json:"openTickets"`
	PendingHub     int           `json:"pendingHub"`
	SalesTotal     float64       `json:"salesTotal"`
	CheckCount     int           `json:"checkCount"`
	HotelNote      string        `json:"hotelNote"`
	FiscalNote     string        `json:"fiscalNote"`
	Tenders        []ShiftSlice  `json:"tenders"`
	Waiters        []ShiftSlice  `json:"waiters"`
	Halls          []ShiftSlice  `json:"halls"`
	RoomCharge     []ShiftSlice  `json:"roomCharge"`
	CardSlips      []CardSlip    `json:"cardSlips"`
	DayClose       *DayCloseView `json:"dayClose"`
	OfflineBlocked bool          `json:"offlineBlocked"`
	OutboxBlocked  bool          `json:"outboxBlocked"`
}

// ShiftSlice is one X-report row.
type ShiftSlice struct {
	Name  string  `json:"name"`
	Count int     `json:"count"`
	Total float64 `json:"total"`
}

// CardSlip is one optional PER_SLIP row. No card number is stored.
type CardSlip struct {
	ID           string  `json:"id"`
	AmountAzn    float64 `json:"amountAzn"`
	OperationRef string  `json:"operationRef"`
}

// DayCloseView is the gün sonu sheet.
type DayCloseView struct {
	BusinessDate     string  `json:"businessDate"`
	CashierName      string  `json:"cashierName"`
	CashAzn          float64 `json:"cashAzn"`
	CardAzn          float64 `json:"cardAzn"`
	RoomAzn          float64 `json:"roomAzn"`
	IkramAzn         float64 `json:"ikramAzn"`
	CariAzn          float64 `json:"cariAzn"`
	RefundAzn        float64 `json:"refundAzn"`
	ShiftOpenWitness string  `json:"shiftOpenWitness"`
	CountWitness     string  `json:"countWitness"`
	ChiefCashierName string  `json:"chiefCashierName"`
	AccountantName   string  `json:"accountantName"`
	HotelNote        string  `json:"hotelNote"`
	Status           string  `json:"status"`
}

// UpdateView is the signed-release check shown to a manager.
type UpdateView struct {
	Available bool   `json:"available"`
	Version   string `json:"version"`
	Status    string `json:"status"`
	Error     string `json:"error"`
}

func (s *Service) getStaff(ctx context.Context, endpoint string, dest any) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	offline := s.offline
	s.mu.Unlock()
	if offline || base == "" || dev.Token == "" {
		return errors.New("offline")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+dev.Token)
	if dev.StaffToken != "" {
		req.Header.Set("X-Fnb-Staff", dev.StaffToken)
	}
	client := s.http
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		s.mu.Lock()
		s.offline = true
		s.mu.Unlock()
		return errors.New("offline")
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		return fmt.Errorf("http_%d", res.StatusCode)
	}
	if dest != nil && len(raw) > 0 {
		return json.Unmarshal(raw, dest)
	}
	return nil
}

func (s *Service) queueShiftOp(ctx context.Context, kind string, payload map[string]any) error {
	id := newID()
	raw, _ := json.Marshal(payload)
	if _, err := s.out.Enqueue(id, kind, string(raw), s.now()); err != nil {
		return err
	}
	s.flushOutbox(ctx)
	return nil
}

func (s *Service) pendingOutbox() int {
	n, _ := s.out.CountPending()
	return n
}

// GetShift loads the open shift from the server. Offline returns the blocked flag.
func (s *Service) GetShift(ctx context.Context) (ShiftView, error) {
	s.mu.Lock()
	offline := s.offline
	fiscal := s.policy.FiscalRoute
	mode := s.switchOf("payments.bankSlipReconcileMode", "DAILY_TOTAL")
	s.mu.Unlock()
	view := ShiftView{Status: "NONE", ReconcileMode: mode, OfflineBlocked: offline, OutboxBlocked: s.pendingOutbox() > 0}
	if fiscal == "" || fiscal == "NOT_CONFIGURED" {
		view.FiscalNote = "Kassa qoşulmayıb"
	}
	if offline {
		return view, nil
	}
	s.mu.Lock()
	base := s.baseURL
	s.mu.Unlock()
	var parsed struct {
		Status        string `json:"status"`
		ReconcileMode string `json:"reconcileMode"`
		Shift         *struct {
			ID          string  `json:"id"`
			OpenedAt    string  `json:"openedAt"`
			OpeningCash float64 `json:"openingCash"`
		} `json:"shift"`
		Drawer *struct {
			Expected    float64  `json:"expected"`
			Counted     *float64 `json:"counted"`
			Variance    *float64 `json:"variance"`
			CashSales   float64  `json:"cashSales"`
			CashInTotal float64  `json:"cashInTotal"`
			DropsTotal  float64  `json:"dropsTotal"`
		} `json:"drawer"`
		XReport *struct {
			SalesTotal      float64      `json:"salesTotal"`
			CheckCount      int          `json:"checkCount"`
			HotelFiscalNote string       `json:"hotelFiscalNote"`
			Tenders         []ShiftSlice `json:"tenders"`
			Waiters         []ShiftSlice `json:"waiters"`
			Halls           []ShiftSlice `json:"halls"`
			RoomCharge      []ShiftSlice `json:"roomCharge"`
		} `json:"xReport"`
		Blockers *struct {
			OpenTickets int `json:"openTickets"`
			PendingHub  int `json:"pendingHub"`
		} `json:"blockers"`
		CardSlips []CardSlip `json:"cardSlips"`
	}
	if err := s.getStaff(ctx, base+"/api/fnb/desktop/v1/shift", &parsed); err != nil {
		view.OfflineBlocked = true
		return view, nil
	}
	view.Status = parsed.Status
	if parsed.ReconcileMode != "" {
		view.ReconcileMode = parsed.ReconcileMode
	}
	if parsed.Shift != nil {
		view.ShiftID = parsed.Shift.ID
		view.OpenedAt = parsed.Shift.OpenedAt
		view.OpeningCash = parsed.Shift.OpeningCash
	}
	if parsed.Drawer != nil {
		view.Expected = parsed.Drawer.Expected
		view.Counted = parsed.Drawer.Counted
		view.Variance = parsed.Drawer.Variance
		view.CashSales = parsed.Drawer.CashSales
		view.CashInTotal = parsed.Drawer.CashInTotal
		view.DropsTotal = parsed.Drawer.DropsTotal
	}
	if parsed.XReport != nil {
		view.SalesTotal = parsed.XReport.SalesTotal
		view.CheckCount = parsed.XReport.CheckCount
		view.HotelNote = parsed.XReport.HotelFiscalNote
		view.Tenders = parsed.XReport.Tenders
		view.Waiters = parsed.XReport.Waiters
		view.Halls = parsed.XReport.Halls
		view.RoomCharge = parsed.XReport.RoomCharge
	}
	if parsed.Blockers != nil {
		view.OpenTickets = parsed.Blockers.OpenTickets
		view.PendingHub = parsed.Blockers.PendingHub
	}
	view.CardSlips = parsed.CardSlips
	view.OutboxBlocked = s.pendingOutbox() > 0
	return view, nil
}

// OpenCashShift opens a till shift. Online only.
func (s *Service) OpenCashShift(ctx context.Context, openingCash float64) error {
	if s.isOffline() {
		return errors.New("offline")
	}
	if !s.can("api:shifts.open") {
		return errors.New("forbidden")
	}
	return s.queueShiftOp(ctx, "shift.open", map[string]any{"openingCash": openingCash})
}

// CashMove records cash in or cash out.
func (s *Service) CashMove(ctx context.Context, kind string, amount float64, note string) error {
	if s.isOffline() {
		return errors.New("offline")
	}
	if !s.can("api:shifts.close") {
		return errors.New("forbidden")
	}
	if amount <= 0 {
		return errors.New("amount")
	}
	op := "shift.cashOut"
	if kind == "IN" {
		op = "shift.cashIn"
	}
	return s.queueShiftOp(ctx, op, map[string]any{"amountAzn": amount, "note": note})
}

// CloseCashShift runs Z. Blocked offline or when the outbox still has operations.
func (s *Service) CloseCashShift(ctx context.Context, countedCash float64) (PrintJobView, error) {
	if s.isOffline() {
		return PrintJobView{}, errors.New("offline")
	}
	if s.pendingOutbox() > 0 {
		return PrintJobView{}, errors.New("outbox_pending")
	}
	if !s.can("api:shifts.close") {
		return PrintJobView{}, errors.New("forbidden")
	}
	view, err := s.GetShift(ctx)
	if err != nil {
		return PrintJobView{}, err
	}
	if view.OpenTickets > 0 || view.PendingHub > 0 {
		return PrintJobView{}, errors.New("open_tickets")
	}
	if err := s.queueShiftOp(ctx, "shift.close", map[string]any{"countedCash": countedCash}); err != nil {
		return PrintJobView{}, err
	}
	rep := reportFromView(view, "Z", countedCash)
	return s.printShiftDoc(ctx, "Z_REPORT", fbprint.ZReport(rep, s.widthLocked(), s.pageLocked(), false), false)
}

// PrintXReport prints the operational X slip. Online only.
func (s *Service) PrintXReport(ctx context.Context, reprint bool) (PrintJobView, error) {
	if s.isOffline() {
		return PrintJobView{}, errors.New("offline")
	}
	view, err := s.GetShift(ctx)
	if err != nil {
		return PrintJobView{}, err
	}
	rep := reportFromView(view, "X", 0)
	return s.printShiftDoc(ctx, "XZ_REPORT", fbprint.XReport(rep, s.widthLocked(), s.pageLocked(), reprint), reprint)
}

// SaveDayClose stores witness names and prints the cash sheet. Manager profile.
func (s *Service) SaveDayClose(ctx context.Context, witnessesJSON string, reprint bool) (PrintJobView, error) {
	if s.isOffline() {
		return PrintJobView{}, errors.New("offline")
	}
	s.mu.Lock()
	profile := s.profile
	s.mu.Unlock()
	if !strings.EqualFold(profile, "MANAGER") {
		return PrintJobView{}, errors.New("manager_required")
	}
	if s.pendingOutbox() > 0 {
		return PrintJobView{}, errors.New("outbox_pending")
	}
	view, err := s.GetShift(ctx)
	if err != nil {
		return PrintJobView{}, err
	}
	if view.ShiftID == "" {
		return PrintJobView{}, errors.New("no_shift")
	}
	var witnesses map[string]string
	_ = json.Unmarshal([]byte(witnessesJSON), &witnesses)
	payload := map[string]any{"shiftId": view.ShiftID}
	for _, key := range []string{"shiftOpenWitness", "countWitness", "chiefCashierName", "accountantName"} {
		payload[key] = witnesses[key]
	}
	if err := s.queueShiftOp(ctx, "shift.dayClose", payload); err != nil {
		return PrintJobView{}, err
	}
	sheet := fbprint.DayCloseSheet{
		BusinessDate:     s.now().Format("2006-01-02"),
		CashierName:      s.staffName,
		CashAzn:          view.CashSales,
		CardAzn:          tenderTotal(view.Tenders, "CARD"),
		RoomAzn:          tenderTotal(view.Tenders, "ROOM"),
		HotelNote:        view.HotelNote,
		ShiftOpenWitness: witnesses["shiftOpenWitness"],
		CountWitness:     witnesses["countWitness"],
		ChiefCashierName: witnesses["chiefCashierName"],
		AccountantName:   witnesses["accountantName"],
	}
	return s.printShiftDoc(ctx, "DAY_CLOSE", fbprint.DayClose(sheet, s.widthLocked(), s.pageLocked(), reprint), reprint)
}

// SaveCardSettlement records the terminal slip total. Mode comes from policy.
func (s *Service) SaveCardSettlement(ctx context.Context, terminalTotal float64, count int, slipJSON string) error {
	if s.isOffline() {
		return errors.New("offline")
	}
	view, err := s.GetShift(ctx)
	if err != nil {
		return err
	}
	if view.ShiftID == "" {
		return errors.New("no_shift")
	}
	our := tenderTotal(view.Tenders, "CARD")
	return s.queueShiftOp(ctx, "shift.cardSettlement", map[string]any{
		"shiftId": view.ShiftID, "ourTotalAzn": our, "terminalTotalAzn": terminalTotal, "count": count, "slips": slipJSON,
	})
}

// CheckForUpdates verifies a signed manifest. Install stays a manager action.
func (s *Service) CheckForUpdates(ctx context.Context) (UpdateView, error) {
	s.mu.Lock()
	base := s.baseURL
	pubB64 := s.policy.UpdatePublicKey
	s.mu.Unlock()
	out := UpdateView{Status: "idle"}
	if base == "" {
		return out, errors.New("no_server")
	}
	var manifest struct {
		Available bool   `json:"available"`
		Version   string `json:"version"`
		SHA256    string `json:"sha256"`
		Signature string `json:"signature"`
		URL       string `json:"url"`
	}
	if err := s.getStaff(ctx, base+"/api/fnb/desktop/v1/update-manifest", &manifest); err != nil {
		out.Status = "failed"
		out.Error = "network"
		return out, nil
	}
	if !manifest.Available {
		return out, nil
	}
	pub, err := decodeUpdateKey(pubB64)
	if err != nil {
		out.Status = "failed"
		out.Error = "missing_key"
		return out, nil
	}
	ok, err := update.Check(version.Version(), update.Manifest{
		Version: manifest.Version, SHA256: manifest.SHA256, Signature: manifest.Signature, URL: manifest.URL,
	}, pub)
	if err != nil {
		out.Status = "failed"
		out.Error = "bad_signature"
		return out, nil
	}
	if !ok {
		return out, nil
	}
	s.mu.Lock()
	s.updateReady = manifest.Version
	s.updateURL = manifest.URL
	s.updateSHA = manifest.SHA256
	s.mu.Unlock()
	out.Available = true
	out.Version = manifest.Version
	out.Status = "available"
	return out, nil
}

// ApplyUpdate downloads a verified package after a manager asks. It does not replace the running exe on this OS.
func (s *Service) ApplyUpdate(ctx context.Context) error {
	s.mu.Lock()
	profile := s.profile
	url := s.updateURL
	want := s.updateSHA
	ver := s.updateReady
	root := s.layoutRoot
	client := s.http
	s.mu.Unlock()
	if !strings.EqualFold(profile, "MANAGER") {
		return errors.New("manager_required")
	}
	if url == "" || want == "" {
		return errors.New("no_update")
	}
	if client == nil {
		client = http.DefaultClient
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 64<<20))
	if err != nil {
		return err
	}
	if update.SumHex(body) != strings.ToLower(want) {
		return errors.New("sha_mismatch")
	}
	dir := filepath.Join(root, "data", "updates")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(dir, "era-fnb-desktop-"+ver+".bin"), body, 0o600)
}

func (s *Service) isOffline() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.offline
}

func (s *Service) widthLocked() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.localWidth == 58 {
		return 58
	}
	return 80
}

func (s *Service) pageLocked() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, p := range s.policy.Printers {
		if p.Name == s.localPrinter && p.CodePage != "" {
			return p.CodePage
		}
	}
	return "CP857"
}

func (s *Service) printShiftDoc(ctx context.Context, kind string, payload []byte, reprint bool) (PrintJobView, error) {
	s.mu.Lock()
	name := s.localPrinter
	if name == "" {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("printer_unbound")
	}
	jobID := newID()
	s.mu.Unlock()
	drv := &print.SpoolerDriver{Spool: s.spool, Name: name}
	job, err := s.printQ.Submit(ctx, jobID, payload, drv)
	view := PrintJobView{ClientPrintJobID: job.ClientPrintJobID, Status: job.Status, LastError: job.LastError, Reprint: reprint, DocumentType: kind}
	s.mu.Lock()
	s.printJobs = append(s.printJobs, view)
	if err == nil {
		s.note("info", "print."+kind, jobID)
	} else if errors.Is(err, print.ErrUnknown) {
		s.note("error", "print.unknown", "print may be incomplete")
	} else {
		s.note("error", "print.error", err.Error())
	}
	s.mu.Unlock()
	raw, _ := json.Marshal(map[string]any{"clientPrintJobId": jobID, "type": kind})
	if _, qerr := s.out.Enqueue(jobID, "print.job", string(raw), s.now()); qerr == nil {
		s.flushOutbox(ctx)
	}
	if errors.Is(err, print.ErrUnknown) {
		return view, errors.New("UNKNOWN")
	}
	return view, err
}

func reportFromView(view ShiftView, kind string, counted float64) fbprint.ShiftReport {
	rep := fbprint.ShiftReport{
		Kind: kind, ShiftID: view.ShiftID, SalesTotal: view.SalesTotal, CheckCount: view.CheckCount,
		FiscalNote: view.FiscalNote, HotelNote: view.HotelNote, ExpectedCash: view.Expected, CountedCash: counted,
		Variance: counted - view.Expected,
	}
	for _, row := range view.Tenders {
		rep.Tenders = append(rep.Tenders, fbprint.XSlice{Name: row.Name, Count: row.Count, Total: row.Total})
	}
	for _, row := range view.Waiters {
		rep.Waiters = append(rep.Waiters, fbprint.XSlice{Name: row.Name, Count: row.Count, Total: row.Total})
	}
	for _, row := range view.Halls {
		rep.Halls = append(rep.Halls, fbprint.XSlice{Name: row.Name, Count: row.Count, Total: row.Total})
	}
	for _, row := range view.RoomCharge {
		rep.RoomCharge = append(rep.RoomCharge, fbprint.XSlice{Name: row.Name, Count: row.Count, Total: row.Total})
	}
	return rep
}

func tenderTotal(rows []ShiftSlice, name string) float64 {
	for _, row := range rows {
		if strings.EqualFold(row.Name, name) {
			return row.Total
		}
	}
	return 0
}

func decodeUpdateKey(raw string) (ed25519.PublicKey, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, errors.New("missing_key")
	}
	b, err := base64.StdEncoding.DecodeString(raw)
	if err != nil || len(b) != ed25519.PublicKeySize {
		return nil, errors.New("bad_key")
	}
	return ed25519.PublicKey(b), nil
}
