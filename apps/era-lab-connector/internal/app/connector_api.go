package app

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/autostart"
	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/labmap"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/servicepin"
)

func (s *ConnectorService) Version() string { return "0.4.0" }

func (s *ConnectorService) GetStatusSummary() capture.StatusSummary {
	if e := s.eng(); e != nil {
		return e.StatusSummary()
	}
	return capture.StatusSummary{State: "stopped"}
}

func (s *ConnectorService) PauseReceiving() {
	if e := s.eng(); e != nil {
		e.Pause()
	}
}

// RequestPauseConfirm shows the main window and asks the UI to confirm pause.
// Resume does not use this path.
func (s *ConnectorService) RequestPauseConfirm() {
	if s.pauseGate != nil {
		s.pauseGate.RequestConfirm()
	}
	s.ShowMainWindow()
}

// PauseConfirmPending reports whether the in-window pause dialog should open.
func (s *ConnectorService) PauseConfirmPending() bool {
	if s.pauseGate == nil {
		return false
	}
	return s.pauseGate.Pending()
}

// ResolvePauseConfirm applies or cancels a pending pause. Cancel must not pause.
func (s *ConnectorService) ResolvePauseConfirm(confirmed bool) {
	if s.pauseGate == nil {
		if confirmed {
			s.PauseReceiving()
		}
		return
	}
	s.pauseGate.Resolve(confirmed, s.PauseReceiving)
}

// RestartApp launches a new process with the same args then quits (after listeners stop).
func (s *ConnectorService) RestartApp() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	args := os.Args[1:]
	cmd := exec.Command(exe, args...)
	cmd.Dir = filepath.Dir(exe)
	if err := cmd.Start(); err != nil {
		return err
	}
	go func() {
		time.Sleep(400 * time.Millisecond)
		s.Quit()
	}()
	return nil
}

func (s *ConnectorService) MarkReviewed(packetID string, reviewed bool) error {
	e := s.eng()
	if e == nil {
		return os.ErrInvalid
	}
	meta, ok := e.Packets().GetMeta(packetID)
	if !ok {
		return os.ErrNotExist
	}
	// Store reviewed flag in notes comment prefix for capture-only persistence without schema break.
	const prefix = "[reviewed] "
	c := meta.Notes.Comment
	if reviewed {
		if !strings.HasPrefix(c, prefix) {
			meta.Notes.Comment = prefix + strings.TrimPrefix(c, prefix)
		}
	} else {
		meta.Notes.Comment = strings.TrimPrefix(c, prefix)
	}
	if err := e.Packets().UpdateMeta(meta); err != nil {
		return err
	}
	s.mu.RLock()
	rs := s.results
	s.mu.RUnlock()
	if rs != nil {
		if lines, ok := rs.Get(packetID); ok {
			for i := range lines {
				lines[i].Reviewed = reviewed
			}
			_ = rs.Save(packetID, lines)
		}
	}
	return nil
}

func (s *ConnectorService) ResumeReceiving() error {
	if e := s.eng(); e != nil {
		return e.Resume()
	}
	return os.ErrInvalid
}

func (s *ConnectorService) IsPaused() bool {
	if e := s.eng(); e != nil {
		return e.IsPaused()
	}
	return false
}

func (s *ConnectorService) GetSettings() appconfig.Settings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.settings.Version == 0 {
		return appconfig.DefaultSettings()
	}
	out := s.settings
	// Never expose stored PIN/hash to the UI.
	out.Service.ServicePIN = ""
	out.Service.AdminPINHash = ""
	return out
}

func (s *ConnectorService) HasServicePIN() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.settings.HasServicePIN()
}

func (s *ConnectorService) GetCaptureConfig() capture.Config {
	if e := s.eng(); e != nil {
		return e.Config()
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.captureCfg
}

type SaveSettingsResult struct {
	OK     bool                   `json:"ok"`
	Errors []appconfig.FieldError `json:"errors"`
}

func (s *ConnectorService) SaveSettings(settings appconfig.Settings, cfg capture.Config) SaveSettingsResult {
	errs := appconfig.Validate(settings, cfg)
	if len(errs) > 0 {
		return SaveSettingsResult{OK: false, Errors: errs}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	// PIN is managed only via ChangeServicePIN / RemoveServicePIN — preserve hash.
	settings.Service.ServicePIN = s.settings.Service.ServicePIN
	settings.Service.AdminPINHash = ""
	settingsPath := filepath.Join(s.exeDir, "settings.yaml")
	if err := appconfig.Save(settingsPath, settings); err != nil {
		return SaveSettingsResult{OK: false, Errors: []appconfig.FieldError{{Path: "settings", Code: "save_failed", Params: err.Error()}}}
	}
	capPath := filepath.Join(s.exeDir, "capture.yaml")
	first := !s.captureSaved
	if err := appconfig.SaveCapture(capPath, cfg, first); err != nil {
		return SaveSettingsResult{OK: false, Errors: []appconfig.FieldError{{Path: "capture", Code: "save_failed", Params: err.Error()}}}
	}
	s.captureSaved = true
	s.settings = settings
	s.captureCfg = cfg
	s.lang = settings.Language
	if s.auto != nil {
		_ = s.auto.Set(settings.Autostart)
	}
	return SaveSettingsResult{OK: true}
}

func (s *ConnectorService) ApplyListeners() capture.ApplyResult {
	s.mu.RLock()
	cfg := s.captureCfg
	s.mu.RUnlock()
	if e := s.eng(); e != nil {
		return e.ApplyConfig(cfg)
	}
	return capture.ApplyResult{Errors: map[string]string{"engine": "not started"}}
}

func (s *ConnectorService) ProbeListenerPort(network, addr string) string {
	if err := appconfig.ProbePort(network, addr); err != nil {
		return err.Error()
	}
	return ""
}

func (s *ConnectorService) NormalizeIDTrial(raw string) map[string]string {
	s.mu.RLock()
	rule := s.settings.IDRule
	s.mu.RUnlock()
	if rule.Digits == 0 {
		rule = appconfig.DefaultSettings().IDRule
	}
	canon, st := patientid.NormalizeWith(patientid.Rule{Digits: rule.Digits, AcceptPrefix: rule.AcceptPrefix}, raw)
	return map[string]string{"canon": canon, "status": string(st), "display": patientid.DisplayP(canon)}
}

func (s *ConnectorService) ListPatients(filter capture.PatientFilter) capture.PatientPage {
	s.mu.RLock()
	lang := s.lang
	tz := s.settings.Timezone
	s.mu.RUnlock()
	if filter.Timezone == "" {
		filter.Timezone = tz
	}
	if filter.Timezone == "" {
		filter.Timezone = "Asia/Baku"
	}
	lines := s.allResultLines()
	return capture.ListPatients(lines, filter, capture.StubDirectory{}, lang)
}

func (s *ConnectorService) GetPanelDetail(patientID, panelCode, date string) capture.PanelDetail {
	s.mu.RLock()
	lang := s.lang
	tz := s.settings.Timezone
	s.mu.RUnlock()
	if tz == "" {
		tz = "Asia/Baku"
	}
	return capture.GetPanelDetail(s.allResultLines(), patientID, panelCode, date, tz, lang)
}

func (s *ConnectorService) ListUnmatched() capture.UnmatchedPage {
	e := s.eng()
	var metas []capture.PacketMeta
	if e != nil {
		metas = e.ListPackets()
	}
	page := capture.ListUnmatched(s.allResultLines(), metas)
	if err := s.ensureStore(); err == nil && s.db != nil {
		rows, _ := s.db.ListOutbox(context.Background(), 200)
		for _, r := range rows {
			if r.Status != "HELD" && r.Channel != "held" {
				continue
			}
			reason := r.ServerHeldReason
			if reason == "" {
				reason = r.LastError
			}
			if reason == "" {
				reason = "held"
			}
			page.Items = append(page.Items, capture.UnmatchedRow{
				PacketID: r.ID, ReceivedAt: r.CreatedAt, Device: r.DeviceID,
				Reason: reason, PatientRaw: r.PatientID, Count: 1,
			})
		}
		page.Total = len(page.Items)
	}
	return page
}

func (s *ConnectorService) ListUnmappedTests() []capture.ResultLine {
	var out []capture.ResultLine
	for _, rl := range s.allResultLines() {
		if rl.UnknownTest && !rl.Ignored {
			out = append(out, rl)
		}
	}
	return out
}

func (s *ConnectorService) SaveTestMapRule(device, match, code, era string) error {
	s.mu.RLock()
	m := s.mapper
	s.mu.RUnlock()
	if m == nil {
		return os.ErrInvalid
	}
	if err := m.SaveRule(labmap.Rule{Device: device, Match: match, Code: code, ERA: era}); err != nil {
		return err
	}
	s.reindexResults()
	return nil
}

func (s *ConnectorService) OpenFolder(kind string) error {
	s.mu.RLock()
	root := s.dataRoot
	exe := s.exeDir
	s.mu.RUnlock()
	var dir string
	switch kind {
	case "data":
		dir = root
	case "logs":
		dir = filepath.Join(root, "logs")
	case "export":
		dir = filepath.Join(exe, "capture-export")
	default:
		dir = exe
	}
	_ = os.MkdirAll(dir, 0o700)
	return exec.Command("explorer", dir).Start()
}

func (s *ConnectorService) TailLog(maxBytes int) string {
	if maxBytes <= 0 {
		maxBytes = 32_000
	}
	s.mu.RLock()
	root := s.dataRoot
	s.mu.RUnlock()
	dir := filepath.Join(root, "logs")
	name := filepath.Join(dir, "connector-"+time.Now().Format("20060102")+".log")
	b, err := os.ReadFile(name)
	if err != nil {
		return ""
	}
	if len(b) > maxBytes {
		b = b[len(b)-maxBytes:]
	}
	return string(b)
}

// PINActionResult is returned by PIN unlock / change / remove (never includes the PIN).
type PINActionResult struct {
	OK            bool   `json:"ok"`
	Code          string `json:"code"`
	LockRemainSec int    `json:"lockRemainSec"`
}

func (s *ConnectorService) ServiceUnlock(pin string) PINActionResult {
	s.mu.Lock()
	defer s.mu.Unlock()
	stored := s.settings.Service.ServicePIN
	if stored == "" {
		s.serviceUntil = time.Now().Add(15 * time.Minute)
		return PINActionResult{OK: true}
	}
	if pin == "" {
		return PINActionResult{OK: false, Code: "pin_required"}
	}
	guard := s.pinGuard
	if guard == nil {
		guard = servicepin.NewGuard()
		s.pinGuard = guard
	}
	if err := guard.Check(stored, pin); err != nil {
		return pinErrResult(err, guard)
	}
	s.serviceUntil = time.Now().Add(15 * time.Minute)
	return PINActionResult{OK: true}
}

func pinErrResult(err error, guard *servicepin.Guard) PINActionResult {
	res := PINActionResult{OK: false, Code: "wrong_pin"}
	switch {
	case errors.Is(err, servicepin.ErrLocked):
		res.Code = "pin_locked"
		if guard != nil {
			if ok, d := guard.Locked(); ok {
				res.LockRemainSec = int(d.Seconds()) + 1
			}
		}
	case errors.Is(err, servicepin.ErrWrongPIN):
		res.Code = "wrong_pin"
	case errors.Is(err, servicepin.ErrInvalidPIN):
		res.Code = "invalid_pin"
	case errors.Is(err, servicepin.ErrPINRequired):
		res.Code = "pin_required"
	case errors.Is(err, servicepin.ErrNoPINSet):
		res.Code = "no_pin_set"
	case errors.Is(err, servicepin.ErrPINMismatch):
		res.Code = "pin_mismatch"
	default:
		res.Code = "error"
	}
	return res
}

func (s *ConnectorService) ServiceActive() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return time.Now().Before(s.serviceUntil)
}

// ChangeServicePIN sets or replaces the service PIN (bcrypt only). Never logs PIN values.
func (s *ConnectorService) ChangeServicePIN(current, next, repeat string) PINActionResult {
	s.mu.Lock()
	defer s.mu.Unlock()
	stored := s.settings.Service.ServicePIN
	if next != repeat {
		return PINActionResult{OK: false, Code: "pin_mismatch"}
	}
	if err := servicepin.ValidateDigits(next); err != nil {
		return PINActionResult{OK: false, Code: "invalid_pin"}
	}
	guard := s.pinGuard
	if guard == nil {
		guard = servicepin.NewGuard()
		s.pinGuard = guard
	}
	if stored != "" {
		if err := guard.Check(stored, current); err != nil {
			return pinErrResult(err, guard)
		}
	}
	hash, err := servicepin.Hash(next)
	if err != nil {
		return PINActionResult{OK: false, Code: "invalid_pin"}
	}
	s.settings.Service.ServicePIN = hash
	s.settings.Service.AdminPINHash = ""
	if err := appconfig.Save(filepath.Join(s.exeDir, "settings.yaml"), s.settings); err != nil {
		return PINActionResult{OK: false, Code: "save_failed"}
	}
	return PINActionResult{OK: true}
}

// RemoveServicePIN clears the PIN after verifying the current one.
func (s *ConnectorService) RemoveServicePIN(current string) PINActionResult {
	s.mu.Lock()
	defer s.mu.Unlock()
	stored := s.settings.Service.ServicePIN
	if stored == "" {
		return PINActionResult{OK: true, Code: "no_pin_set"}
	}
	guard := s.pinGuard
	if guard == nil {
		guard = servicepin.NewGuard()
		s.pinGuard = guard
	}
	if err := guard.Check(stored, current); err != nil {
		return pinErrResult(err, guard)
	}
	s.settings.Service.ServicePIN = ""
	s.settings.Service.AdminPINHash = ""
	if err := appconfig.Save(filepath.Join(s.exeDir, "settings.yaml"), s.settings); err != nil {
		return PINActionResult{OK: false, Code: "save_failed"}
	}
	return PINActionResult{OK: true}
}

func (s *ConnectorService) allResultLines() []capture.ResultLine {
	s.mu.RLock()
	rs := s.results
	s.mu.RUnlock()
	if rs == nil {
		return nil
	}
	return rs.All()
}

func (s *ConnectorService) reindexResults() {
	e := s.eng()
	s.mu.RLock()
	rs := s.results
	mapper := s.mapper
	s.mu.RUnlock()
	if e == nil || rs == nil {
		return
	}
	metas := e.ListPackets()
	for _, m := range metas {
		raw, err := e.Packets().ReadRaw(m.ID)
		if err != nil {
			continue
		}
		enc := capture.Encoding(m.Encoding)
		lines := capture.ExtractResults(m, raw, enc, mapper)
		_ = rs.Save(m.ID, lines)
	}
}

// Ensure Autostart interface used.
var _ autostart.Autostart = (*autostart.Fake)(nil)
