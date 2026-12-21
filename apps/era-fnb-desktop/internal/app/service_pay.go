package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"net/url"

	"era/desktop-shell/eraapi"
	"era/desktop-shell/print"
	"era/fnb-desktop/internal/bankterm"
	"era/fnb-desktop/internal/pay"
	"era/fnb-desktop/internal/pos"
	fbprint "era/fnb-desktop/internal/print"
)

// PayLine is one tender from the payment window.
type PayLine struct {
	Method       string  `json:"method"`
	Amount       float64 `json:"amount"`
	CashTendered float64 `json:"cashTendered"`
	RRN          string  `json:"rrn"`
	AuthCode     string  `json:"authCode"`
}

// GuestHit is one in-house search row. Credit comes from the server.
type GuestHit struct {
	ReservationID   string   `json:"reservationId"`
	RoomNumber      string   `json:"roomNumber"`
	GuestName       string   `json:"guestName"`
	AllowRoomCharge bool     `json:"allowRoomCharge"`
	CreditLimit     *float64 `json:"creditLimit"`
	DenyReason      string   `json:"denyReason"`
}

func payLines(rows []PayLine) []pay.Line {
	out := make([]pay.Line, 0, len(rows))
	for _, row := range rows {
		out = append(out, pay.Line{Method: row.Method, Amount: row.Amount, CashTendered: row.CashTendered, RRN: row.RRN, AuthCode: row.AuthCode})
	}
	return out
}

func (s *Service) switchOf(key, fallback string) string {
	if s.policy.Switches != nil {
		if v := strings.TrimSpace(s.policy.Switches[key]); v != "" {
			return v
		}
	}
	return fallback
}

func (s *Service) bankRefOn() bool {
	return strings.EqualFold(s.switchOf("payments.bankRefFieldsEnabled", "false"), "true")
}

func (s *Service) cashlessMode() string {
	return s.switchOf("fiscal.cashlessEntryMode", bankterm.ModeManual)
}

func (s *Service) drawerPinLocked(printerName string) *int {
	for _, printer := range s.policy.Printers {
		if printer.Name == printerName || printer.ID == s.policy.PrinterBinding.PrinterID {
			return printer.DrawerPin
		}
	}
	return nil
}

func (s *Service) printDocLocked(ctx context.Context, ticket pos.Ticket, payload []byte, kind string) (PrintJobView, error) {
	name := s.localPrinter
	if name == "" {
		return PrintJobView{}, errors.New("printer_unbound")
	}
	jobID := newID()
	s.mu.Unlock()
	drv := &print.SpoolerDriver{Spool: s.spool, Name: name}
	job, err := s.printQ.Submit(ctx, jobID, payload, drv)
	view := PrintJobView{ClientPrintJobID: job.ClientPrintJobID, Status: job.Status, LastError: job.LastError}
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
	raw, _ := json.Marshal(map[string]any{"clientPrintJobId": jobID, "clientTicketId": ticket.ID, "type": kind})
	if _, qerr := s.out.Enqueue(jobID, "print.job", string(raw), s.now()); qerr == nil {
		s.flushOutbox(ctx)
	}
	s.mu.Lock()
	return view, err
}

func (s *Service) closeLocalLocked(ticket *pos.Ticket, fiscalStatus, route string) {
	ticket.Status = "CLOSED"
	ticket.FiscalStatus = fiscalStatus
	ticket.FiscalRoute = route
	if ticket.TableID != "" {
		for i := range s.floor.Tables {
			if s.floor.Tables[i].ID == ticket.TableID {
				s.floor.Tables[i].Status = "FREE"
				s.floor.Tables[i].TicketID = ""
			}
		}
	}
	s.closed = append(s.closed, *ticket)
	kept := s.floor.Tickets[:0]
	for _, row := range s.floor.Tickets {
		if row.ID != ticket.ID {
			kept = append(kept, row)
		}
	}
	s.floor.Tickets = kept
	s.persistFloorLocked()
}

// ListPaymentMethods returns tenders from the last policy.
func (s *Service) ListPaymentMethods() []PaymentMethod {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.policy.PaymentMethods) > 0 {
		return append([]PaymentMethod(nil), s.policy.PaymentMethods...)
	}
	return []PaymentMethod{{Code: "CASH", Label: "CASH", FiscalHint: "CASH"}, {Code: "CARD", Label: "CARD", FiscalHint: "CARD"}}
}

// ListClosedChecks returns locally closed checks, including hotel-pending rows.
func (s *Service) ListClosedChecks() []pos.Ticket {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]pos.Ticket(nil), s.closed...)
}

// PrepareCard asks the cashless mode how a card tender is taken.
func (s *Service) PrepareCard(amount float64) (string, error) {
	s.mu.Lock()
	mode := s.cashlessMode()
	s.mu.Unlock()
	got := bankterm.CaptureCard(context.Background(), mode, amount, nil)
	if got.Err != nil {
		return "manual_fallback", errors.New("terminal_driver_missing")
	}
	return "manual", nil
}

// PayAndClose records tenders, closes the check, and prints a local receipt.
func parsePayJSON(linesJSON string) ([]PayLine, bool, error) {
	var rows []PayLine
	if err := json.Unmarshal([]byte(linesJSON), &rows); err == nil {
		return rows, false, nil
	}
	var wrap struct {
		Lines        []PayLine `json:"lines"`
		ManualTender bool      `json:"manualTender"`
	}
	if err := json.Unmarshal([]byte(linesJSON), &wrap); err != nil {
		return nil, false, err
	}
	return wrap.Lines, wrap.ManualTender, nil
}

// PreviewReceipt returns the local tender slip as text. It is not a fiscal receipt.
func (s *Service) PreviewReceipt(ticketID string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		ticket = s.ticketLocked(ticketID)
	}
	if ticket == nil {
		return "", errors.New("ticket_not_found")
	}
	return fmtReceipt(*ticket), nil
}

func fmtReceipt(ticket pos.Ticket) string {
	var b strings.Builder
	b.WriteString("ÖDƏNİŞ QƏBZİ\n")
	b.WriteString(ticket.TableCode + "\n")
	for _, row := range ticket.Payments {
		b.WriteString(row.Method + " ")
		b.WriteString(strings.TrimRight(strings.TrimRight(fmtFloat(row.AmountAzn), "0"), "."))
		b.WriteString("\n")
	}
	b.WriteString("Qeyri-fiskal qəbz\n")
	return b.String()
}

func fmtFloat(v float64) string {
	return strings.TrimSpace(strings.Replace(jsonNumber(v), ",", ".", 1))
}

func jsonNumber(v float64) string {
	raw, _ := json.Marshal(v)
	return string(raw)
}

// PayAndClose records tenders, closes the check, and prints a local receipt.
func (s *Service) PayAndClose(ctx context.Context, ticketID, linesJSON string) (PrintJobView, error) {
	rows, manual, err := parsePayJSON(linesJSON)
	if err != nil {
		return PrintJobView{}, err
	}
	s.mu.Lock()
	ticket := s.ticketLocked(ticketID)
	if ticket == nil || ticket.Status != "OPEN" {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("ticket_not_open")
	}
	if strings.EqualFold(s.policy.FiscalRoute, "VIA_HOTEL_HUB") {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("hub_no_pos_pay")
	}
	mode := s.cashlessMode()
	for _, row := range rows {
		if strings.EqualFold(row.Method, "CARD") && !manual {
			got := bankterm.CaptureCard(ctx, mode, row.Amount, nil)
			if got.Err != nil {
				s.mu.Unlock()
				return PrintJobView{}, errors.New("terminal_driver_missing")
			}
		}
	}
	lines := payLines(rows)
	if err := pay.Validate(ticket.TotalAzn, lines, s.switchOf("payments.allowedSplitCombos", "ALL")); err != nil {
		s.mu.Unlock()
		return PrintJobView{}, err
	}
	bankOn := s.bankRefOn()
	ticket.Payments = nil
	for _, row := range rows {
		item := pos.Payment{ID: newID(), Method: strings.ToUpper(row.Method), AmountAzn: row.Amount, CashTendered: row.CashTendered, Status: "APPROVED"}
		if bankOn {
			item.RRN = strings.TrimSpace(row.RRN)
			item.AuthCode = strings.TrimSpace(row.AuthCode)
		}
		ticket.Payments = append(ticket.Payments, item)
		payload := map[string]any{"clientTicketId": ticket.ID, "method": item.Method, "amount": item.AmountAzn, "cashTendered": item.CashTendered}
		if bankOn && item.RRN != "" {
			payload["rrn"] = item.RRN
		}
		if bankOn && item.AuthCode != "" {
			payload["authCode"] = item.AuthCode
		}
		raw, _ := json.Marshal(payload)
		id := newID()
		s.mu.Unlock()
		_, _ = s.out.Enqueue(id, "ticket.payment", string(raw), s.now())
		s.mu.Lock()
		ticket = s.ticketLocked(ticketID)
		if ticket == nil {
			s.mu.Unlock()
			return PrintJobView{}, errors.New("ticket_not_open")
		}
	}
	ticket.ChangeAzn = pay.Change(lines)
	route := s.policy.FiscalRoute
	status := "PENDING"
	if route == "" || route == "NOT_CONFIGURED" {
		status = "NOT_CONFIGURED"
		s.fiscalWarning = "NOT_CONFIGURED"
		s.shiftFiscalNote = "NOT_CONFIGURED"
	}
	if route == "DIRECT" && status == "PENDING" {
		// Server close decides DONE / PENDING / NOT_CONFIGURED. Local close stays payable.
		status = "PENDING"
	}
	width := s.localWidth
	if width == 0 {
		width = 80
	}
	doc := fbprint.PaymentReceiptWithDrawer(*ticket, lines, width, "CP857", s.drawerPinLocked(s.localPrinter))
	closed := *ticket
	s.closeLocalLocked(ticket, status, route)
	closeRaw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID})
	closeID := newID()
	view, err := s.printDocLocked(ctx, closed, doc, "PAYMENT_RECEIPT")
	s.mu.Unlock()
	_, _ = s.out.Enqueue(closeID, "ticket.close", string(closeRaw), s.now())
	s.flushOutbox(ctx)
	return view, err
}

// DeferToHub sends a walk-in check to reception. Online only.
func (s *Service) DeferToHub(ctx context.Context, ticketID string) error {
	s.mu.Lock()
	if s.offline {
		s.mu.Unlock()
		return errors.New("offline_forbidden")
	}
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_open")
	}
	ticket.Status = "PENDING_HUB"
	ticket.HotelPending = true
	ticket.FiscalRoute = "VIA_HOTEL_HUB"
	ticket.FiscalStatus = "DELEGATED_HOTEL"
	closed := *ticket
	s.closeLocalLocked(ticket, "DELEGATED_HOTEL", "VIA_HOTEL_HUB")
	s.closed[len(s.closed)-1] = closed
	s.closed[len(s.closed)-1].Status = "PENDING_HUB"
	s.closed[len(s.closed)-1].HotelPending = true
	raw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID})
	s.mu.Unlock()
	id := newID()
	_, err := s.out.Enqueue(id, "ticket.deferHub", string(raw), s.now())
	s.flushOutbox(ctx)
	return err
}

// SearchInHouse looks up a room or guest through the F&B server.
func (s *Service) SearchInHouse(ctx context.Context, query string) ([]GuestHit, error) {
	s.mu.Lock()
	if s.offline {
		s.mu.Unlock()
		return nil, errors.New("offline_forbidden")
	}
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if base == "" || dev.Token == "" {
		return []GuestHit{{ReservationID: "local-res", RoomNumber: query, GuestName: "Guest", AllowRoomCharge: true}}, nil
	}
	var parsed struct {
		Guests []GuestHit `json:"guests"`
	}
	_, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/in-house?query="+url.QueryEscape(query), dev.Token, "", &parsed)
	if err != nil {
		return nil, err
	}
	if parsed.Guests == nil {
		return []GuestHit{}, nil
	}
	return parsed.Guests, nil
}

// RoomCharge posts the check to a hotel folio. Online only. Signature PNG is sent; paper checkbox is the fallback.
func (s *Service) RoomCharge(ctx context.Context, ticketID, reservationID, roomNumber, guestName, signaturePNG string, paper bool) error {
	s.mu.Lock()
	if s.offline {
		s.mu.Unlock()
		return errors.New("offline_forbidden")
	}
	if !paper && strings.TrimSpace(signaturePNG) == "" {
		s.mu.Unlock()
		return errors.New("signature_required")
	}
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_open")
	}
	ticket.ReservationID = reservationID
	ticket.RoomNumber = roomNumber
	ticket.GuestName = guestName
	s.closeLocalLocked(ticket, "NOT_REQUIRED", "HOTEL_FOLIO")
	raw, _ := json.Marshal(map[string]any{
		"clientTicketId": ticketID, "reservationId": reservationID, "roomNumber": roomNumber,
		"guestName": guestName, "signaturePng": signaturePNG, "signatureOnPaper": paper,
	})
	s.mu.Unlock()
	id := newID()
	_, err := s.out.Enqueue(id, "ticket.roomCharge", string(raw), s.now())
	s.flushOutbox(ctx)
	return err
}

func (s *Service) closedLocked(id string) *pos.Ticket {
	for i := range s.closed {
		if s.closed[i].ID == id {
			return &s.closed[i]
		}
	}
	return nil
}

func (s *Service) requireClosedAction(permission string) error {
	if s.offline {
		return errors.New("offline_forbidden")
	}
	if s.profile != "MANAGER" && !s.can(permission) {
		return errors.New("forbidden")
	}
	return nil
}

// ChangeTender replaces tenders on a closed check.
func (s *Service) ChangeTender(ctx context.Context, ticketID, paymentsJSON, pin, reason string) error {
	s.mu.Lock()
	if err := s.requireClosedAction("api:tickets.closed_tender_change"); err != nil {
		s.mu.Unlock()
		return err
	}
	if strings.TrimSpace(pin) == "" || strings.TrimSpace(reason) == "" {
		s.mu.Unlock()
		return errors.New("pin_reason_required")
	}
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_closed")
	}
	if ticket.HotelPending {
		s.mu.Unlock()
		return errors.New("reception_only")
	}
	s.note("info", "audit.change_tender", reason)
	raw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID, "payments": json.RawMessage(paymentsJSON), "managerPin": pin, "reason": reason})
	s.mu.Unlock()
	id := newID()
	_, err := s.out.Enqueue(id, "ticket.changeTender", string(raw), s.now())
	s.flushOutbox(ctx)
	return err
}

// TransferPaidToRoom moves a paid check onto a room.
func (s *Service) TransferPaidToRoom(ctx context.Context, ticketID, reservationID, roomNumber, pin, reason string) error {
	s.mu.Lock()
	if err := s.requireClosedAction("api:tickets.transfer_paid_to_room"); err != nil {
		s.mu.Unlock()
		return err
	}
	if pin == "" || reason == "" {
		s.mu.Unlock()
		return errors.New("pin_reason_required")
	}
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_closed")
	}
	if ticket.HotelPending {
		s.mu.Unlock()
		return errors.New("reception_only")
	}
	ticket.RoomNumber = roomNumber
	ticket.ReservationID = reservationID
	s.note("info", "audit.transfer_room", reason)
	raw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID, "reservationId": reservationID, "roomNumber": roomNumber, "managerPin": pin, "reason": reason})
	s.mu.Unlock()
	id := newID()
	_, err := s.out.Enqueue(id, "ticket.transferRoom", string(raw), s.now())
	s.flushOutbox(ctx)
	return err
}

// RefundClosed refunds one payment. A card payment may return as cash when the server allows it.
func (s *Service) RefundClosed(ctx context.Context, ticketID, paymentID, refundMethod, pin, reason string) (PrintJobView, error) {
	s.mu.Lock()
	need := "api:tickets.payment_override"
	if strings.EqualFold(refundMethod, "CARD") {
		need = "api:tickets.card_refund"
	}
	if err := s.requireClosedAction(need); err != nil {
		s.mu.Unlock()
		return PrintJobView{}, err
	}
	if pin == "" || reason == "" {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("pin_reason_required")
	}
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("ticket_not_closed")
	}
	if ticket.HotelPending {
		s.mu.Unlock()
		return PrintJobView{}, errors.New("reception_only")
	}
	var amount float64
	for _, row := range ticket.Payments {
		if row.ID == paymentID || paymentID == "" {
			amount = row.AmountAzn
			if paymentID == "" {
				paymentID = row.ID
			}
			break
		}
	}
	width := s.localWidth
	if width == 0 {
		width = 80
	}
	doc := fbprint.RefundSlip(*ticket, refundMethod, amount, width, "CP857", false)
	closed := *ticket
	s.note("info", "audit.refund", reason)
	raw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID, "paymentId": paymentID, "refundMethod": refundMethod, "managerPin": pin, "reason": reason})
	view, err := s.printDocLocked(ctx, closed, doc, "REFUND_SLIP")
	s.mu.Unlock()
	id := newID()
	_, _ = s.out.Enqueue(id, "ticket.refund", string(raw), s.now())
	s.flushOutbox(ctx)
	return view, err
}

// RetryFiscal asks the server to fiscalize a PENDING check.
func (s *Service) RetryFiscal(ctx context.Context, ticketID, pin string) error {
	s.mu.Lock()
	if s.offline {
		s.mu.Unlock()
		return errors.New("offline_forbidden")
	}
	if !s.can("api:tickets.payment_override") && s.profile != "MANAGER" {
		s.mu.Unlock()
		return errors.New("forbidden")
	}
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_closed")
	}
	if ticket.FiscalStatus != "PENDING" {
		s.mu.Unlock()
		return errors.New("not_pending")
	}
	raw, _ := json.Marshal(map[string]any{"clientTicketId": ticketID, "managerPin": pin})
	s.mu.Unlock()
	id := newID()
	_, err := s.out.Enqueue(id, "ticket.fiscalRetry", string(raw), s.now())
	s.flushOutbox(ctx)
	return err
}

// ConfirmHotelSettlement marks a hub check closed after settlement-confirmed.
func (s *Service) ConfirmHotelSettlement(ticketID, fiscalStatus string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ticket := s.closedLocked(ticketID)
	if ticket == nil {
		return
	}
	ticket.HotelPending = false
	ticket.Status = "CLOSED"
	if fiscalStatus != "" {
		ticket.FiscalStatus = fiscalStatus
	}
}
