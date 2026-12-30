package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"era/desktop-shell/eraapi"
	"era/desktop-shell/print"
	"era/fnb-desktop/internal/pos"
	fbprint "era/fnb-desktop/internal/print"
)

// PrintJobView is one local print queue row.
type PrintJobView struct {
	ClientPrintJobID string `json:"clientPrintJobId"`
	Status           string `json:"status"`
	Reprint          bool   `json:"reprint"`
	LastError        string `json:"lastError"`
	PrinterID        string `json:"printerId"`
	DocumentType     string `json:"documentType"`
	TicketID         string `json:"ticketId"`
}

// FloorView is the hall plan for the UI.
type FloorView struct {
	Halls     []pos.Hall     `json:"halls"`
	Tables    []pos.Table    `json:"tables"`
	Tickets   []pos.Ticket   `json:"tickets"`
	Conflicts []pos.Conflict `json:"conflicts"`
	Catalog   pos.Catalog    `json:"catalog"`
}

func (s *Service) persistFloorLocked() {
	raw, _ := json.Marshal(s.floor)
	_ = s.cache.Put("floor", string(raw), s.now())
}

func (s *Service) can(permission string) bool {
	for _, item := range s.permissions {
		if item == permission {
			return true
		}
	}
	return false
}

func (s *Service) queueOp(ctx context.Context, op pos.Op) error {
	id := newID()
	raw, _ := json.Marshal(op.Payload)
	if _, err := s.out.Enqueue(id, op.Kind, string(raw), s.now()); err != nil {
		return err
	}
	s.mu.Lock()
	s.persistFloorLocked()
	s.mu.Unlock()
	s.flushOutbox(ctx)
	return nil
}

// GetFloor returns halls, tables, and open checks.
func (s *Service) GetFloor() FloorView {
	s.mu.Lock()
	defer s.mu.Unlock()
	tickets := append([]pos.Ticket(nil), s.floor.Tickets...)
	tickets = append(tickets, s.closed...)
	return FloorView{Halls: s.floor.Halls, Tables: s.floor.Tables, Tickets: tickets, Conflicts: s.floor.Conflicts, Catalog: s.catalog}
}

// OpenTable starts a check on a free table.
func (s *Service) OpenTable(ctx context.Context, tableID string, guests int) (string, error) {
	s.mu.Lock()
	id := newID()
	op, err := pos.OpenTicket(&s.floor, id, tableID, s.staffName, guests, s.now(), s.offline)
	s.mu.Unlock()
	if err != nil {
		return "", err
	}
	return id, s.queueOp(ctx, op)
}

// QuickCheck opens a check with no table.
func (s *Service) QuickCheck(ctx context.Context) (string, error) {
	return s.OpenTable(ctx, "", 1)
}

// AddLine adds a dish. Required modifiers must already be chosen.
func (s *Service) AddLine(ctx context.Context, ticketID, plu string, qty int, portionPrice float64, modifiersJSON, notes string, seat, course int) error {
	var mods []pos.Modifier
	if strings.TrimSpace(modifiersJSON) != "" {
		if err := json.Unmarshal([]byte(modifiersJSON), &mods); err != nil {
			return err
		}
	}
	s.mu.Lock()
	var portion *float64
	if portionPrice > 0 {
		portion = &portionPrice
	}
	op, err := pos.AddLine(&s.floor, s.catalog, ticketID, newID(), plu, qty, portion, mods, notes, seat, course)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	return s.queueOp(ctx, op)
}

// FireUnsentItems sends the same lines as FireCourse(ticket, 0): all sendable NEW lines, not course-0 holds.
func (s *Service) FireUnsentItems(ctx context.Context, ticketID string) error {
	s.mu.Lock()
	op, err := pos.Fire(&s.floor, ticketID, 0)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if !s.policy.ServerOwnedKitchenPrint {
		if printErr := s.printKitchen(ctx, ticketID, 0, false, false); printErr != nil {
			s.mu.Lock()
			s.kitchenAlert = printErr.Error()
			s.mu.Unlock()
		}
	}
	return s.queueOp(ctx, op)
}

// FireCourse sends one course. Course 0 fires every course except held lines.
// Kitchen tickets print on the LAN even when the cloud is offline.
func (s *Service) FireCourse(ctx context.Context, ticketID string, course int) error {
	s.mu.Lock()
	op, err := pos.Fire(&s.floor, ticketID, course)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if !s.policy.ServerOwnedKitchenPrint {
		if printErr := s.printKitchen(ctx, ticketID, course, false, false); printErr != nil {
			s.mu.Lock()
			s.kitchenAlert = printErr.Error()
			s.mu.Unlock()
		}
	}
	return s.queueOp(ctx, op)
}

// VoidLine voids a line. Fired lines need a reason and the void right.
func (s *Service) VoidLine(ctx context.Context, ticketID, lineID, reason string) error {
	s.mu.Lock()
	wasFired := false
	if ticket := s.ticketLocked(ticketID); ticket != nil {
		for _, line := range ticket.Lines {
			if line.ID == lineID && line.KitchenStatus != "NEW" {
				wasFired = true
			}
		}
	}
	op, err := pos.VoidLine(&s.floor, ticketID, lineID, reason, s.can("api:tickets.void"))
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if wasFired {
		_ = s.printKitchenVoid(ctx, ticketID, lineID)
	}
	return s.queueOp(ctx, op)
}

// Discount applies a percent when the staff has the discount right.
func (s *Service) Discount(ctx context.Context, ticketID string, percent float64) error {
	s.mu.Lock()
	op, err := pos.Discount(&s.floor, ticketID, percent, s.can("api:tickets.discount"))
	s.mu.Unlock()
	if err != nil {
		return err
	}
	return s.queueOp(ctx, op)
}

// MoveTable moves a check when the staff has the move right.
func (s *Service) MoveTable(ctx context.Context, ticketID, tableID string) error {
	s.mu.Lock()
	op, err := pos.Move(&s.floor, ticketID, tableID, s.can("api:tickets.move"))
	if err == nil {
		s.note("info", "table.move", ticketID)
	}
	s.mu.Unlock()
	if err != nil {
		return err
	}
	return s.queueOp(ctx, op)
}

// MergeTables merges the source check into the target.
func (s *Service) MergeTables(ctx context.Context, targetID, sourceID string) error {
	s.mu.Lock()
	op, err := pos.Merge(&s.floor, targetID, sourceID, s.can("api:tickets.move"))
	if err == nil {
		s.note("info", "table.merge", targetID)
	}
	s.mu.Unlock()
	if err != nil {
		return err
	}
	return s.queueOp(ctx, op)
}

// BindLocalPrinter stores the Windows spooler name for this terminal.
func (s *Service) BindLocalPrinter(name string, widthMm int) {
	s.mu.Lock()
	s.localPrinter = strings.TrimSpace(name)
	if widthMm == 58 || widthMm == 80 {
		s.localWidth = widthMm
	}
	raw, _ := json.Marshal(map[string]any{"name": s.localPrinter, "width": s.localWidth})
	printerID := ""
	for _, printer := range s.policy.Printers {
		if printer.Name == s.localPrinter {
			printerID = printer.ID
			break
		}
	}
	base := s.baseURL
	dev, _ := s.secrets.Load()
	offline := s.offline
	bound := s.localPrinter
	s.mu.Unlock()
	_ = s.cache.Put("localPrinter", string(raw), s.now())
	if !offline && base != "" && dev.Token != "" && printerID != "" && bound != "" {
		_, _ = s.postStaff(context.Background(), base+"/api/fnb/desktop/v1/printer-binding", dev.Token, "", map[string]string{
			"printerId": printerID, "windowsPrinterName": bound,
		}, nil)
	}
}

// PreviewPrecheck returns the printable text without sending it.
func (s *Service) PreviewPrecheck(ticketID string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		return "", errors.New("ticket_not_open")
	}
	width := s.localWidth
	if width == 0 {
		width = 80
	}
	return string(fbprint.Adisyon(*ticket, width, "UTF-8", false)), nil
}

func (s *Service) ticketLocked(id string) *pos.Ticket {
	for i := range s.floor.Tickets {
		if s.floor.Tickets[i].ID == id {
			return &s.floor.Tickets[i]
		}
	}
	return nil
}

// PrintPrecheck prints the guest check. An empty printer asks the UI to choose.
func (s *Service) PrintPrecheck(ctx context.Context, ticketID, printerName string, reprint bool) (PrintJobView, error) {
	s.mu.Lock()
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("ticket_not_open")
	}
	name := strings.TrimSpace(printerName)
	if name == "" {
		name = s.localPrinter
	}
	if name == "" {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("printer_unbound")
	}
	width := s.localWidth
	if width == 0 {
		width = 80
		for _, printer := range s.policy.Printers {
			if printer.Name == name || printer.ID == s.policy.PrinterBinding.PrinterID {
				width = printer.WidthMm
			}
		}
	}
	doc := fbprint.Adisyon(*ticket, width, "CP857", reprint)
	jobID := newID()
	s.mu.Unlock()

	drv := &print.SpoolerDriver{Spool: s.spool, Name: name}
	job, err := s.printQ.Submit(ctx, jobID, doc, drv)
	view := PrintJobView{ClientPrintJobID: job.ClientPrintJobID, Status: job.Status, Reprint: reprint, LastError: job.LastError}
	s.mu.Lock()
	s.printJobs = append(s.printJobs, view)
	jobsRaw, _ := json.Marshal(s.printJobs)
	var marked pos.Op
	markOK := false
	if err == nil {
		if op, markErr := pos.MarkPrecheck(&s.floor, ticketID); markErr == nil {
			marked = op
			markOK = true
		}
		s.note("info", "print.precheck", jobID)
	} else if errors.Is(err, print.ErrUnknown) {
		s.note("error", "print.unknown", "print may be incomplete")
	} else {
		s.note("error", "print.error", err.Error())
	}
	s.mu.Unlock()
	_ = s.cache.Put("printJobs", string(jobsRaw), s.now())
	if markOK {
		_ = s.queueOp(ctx, marked)
	}
	payload, _ := json.Marshal(map[string]any{"clientPrintJobId": jobID, "clientTicketId": ticketID, "type": "PRECHECK", "reprint": reprint})
	if _, qerr := s.out.Enqueue(jobID, "print.job", string(payload), s.now()); qerr == nil {
		s.flushOutbox(ctx)
	}
	return view, err
}

// ListPrintJobs returns the local queue.
func (s *Service) ListPrintJobs() []PrintJobView {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]PrintJobView(nil), s.printJobs...)
}

// SwitchWaiterCard replaces the staff session after an access-card read.
// The raw payload is posted once and never stored on the device.
func (s *Service) SwitchWaiterCard(ctx context.Context, card string) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	var parsed struct {
		Token string `json:"token"`
		User  struct {
			FullName    string   `json:"fullName"`
			Role        string   `json:"role"`
			Permissions []string `json:"permissions"`
		} `json:"user"`
	}
	_, err := s.postStaff(ctx, base+"/api/fnb/desktop/v1/card", dev.Token, "", map[string]string{"card": card}, &parsed)
	if err != nil || parsed.Token == "" {
		return errors.New("card_failed")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.staffSessionGen++
	dev, _ = s.secrets.Load()
	dev.StaffToken = parsed.Token
	_ = s.secrets.Save(dev)
	s.applyStaffSessionLocked(parsed.User.FullName, parsed.User.Role, parsed.User.Permissions)
	s.managerOK = false
	return nil
}

// BindStaffCard binds or rebinds an access card. Manager staff session required.
func (s *Service) BindStaffCard(ctx context.Context, staffID, card string) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	_, err := s.postStaff(ctx, base+"/api/fnb/desktop/v1/staff/"+staffID+"/access-card", dev.Token, dev.StaffToken, map[string]string{"card": card}, nil)
	if err != nil {
		return errors.New("card_bind_failed")
	}
	return nil
}

// RevokeStaffCard removes the access-card binding.
func (s *Service) RevokeStaffCard(ctx context.Context, staffID string) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	_, err := s.postStaff(ctx, base+"/api/fnb/desktop/v1/staff/"+staffID+"/access-card/revoke", dev.Token, dev.StaffToken, map[string]string{}, nil)
	if err != nil {
		return errors.New("card_revoke_failed")
	}
	return nil
}

// SwitchWaiterPIN replaces the staff session after a login + PIN check.
func (s *Service) SwitchWaiterPIN(ctx context.Context, login, pin string) error {
	return s.StaffPinLogin(ctx, login, pin)
}

// StaffRow is one PIN roster name for the kiosk switcher.
type StaffRow struct {
	ID              string  `json:"id"`
	StaffCode       string  `json:"staffCode"`
	FullName        string  `json:"fullName"`
	PinRole         string  `json:"pinRole"`
	HasAccessCard   bool    `json:"hasAccessCard"`
	AccessCardLast4 *string `json:"accessCardLast4"`
}

// ListStaff returns outlet staff for PIN switch. Tokens are never included.
func (s *Service) ListStaff(ctx context.Context) ([]StaffRow, error) {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if base == "" || dev.Token == "" {
		return []StaffRow{}, nil
	}
	var parsed struct {
		Staff []StaffRow `json:"staff"`
	}
	_, err := eraapi.GetJSONWithStaff(ctx, s.http, base+"/api/fnb/desktop/v1/staff", dev.Token, dev.StaffToken, &parsed)
	if err != nil {
		return nil, err
	}
	if parsed.Staff == nil {
		return []StaffRow{}, nil
	}
	return parsed.Staff, nil
}

// UnlockManagerPIN checks a manager login + PIN without replacing the waiter session.
func (s *Service) UnlockManagerPIN(ctx context.Context, login, pin string) error {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if base == "" || dev.Token == "" {
		return errors.New("not_approved")
	}
	var parsed struct {
		OK bool `json:"ok"`
	}
	_, err := s.postDesktopJSON(ctx, http.MethodPost, base+"/api/fnb/desktop/v1/pin/verify-manager", dev.Token, "", map[string]string{
		"login": strings.TrimSpace(login),
		"pin":   pin,
	}, &parsed)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.managerOK = true
	s.mu.Unlock()
	return nil
}

func (s *Service) postStaff(ctx context.Context, endpoint, deviceToken, staffToken string, payload any, dest any) (int, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	if deviceToken != "" {
		req.Header.Set("Authorization", "Bearer "+deviceToken)
	}
	if staffToken != "" {
		req.Header.Set("X-Fnb-Staff", staffToken)
	}
	client := s.http
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		return res.StatusCode, fmt.Errorf("http_%d", res.StatusCode)
	}
	if dest != nil && len(body) > 0 {
		_ = json.Unmarshal(body, dest)
	}
	return res.StatusCode, nil
}
