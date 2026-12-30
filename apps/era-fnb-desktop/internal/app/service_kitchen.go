package app

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"era/desktop-shell/eraapi"
	"era/desktop-shell/print"
	"era/fnb-desktop/internal/pos"
	fbprint "era/fnb-desktop/internal/print"
)

// KdsLine is one kitchen display row.
type KdsLine struct {
	LineID        string `json:"lineId"`
	TicketID      string `json:"ticketId"`
	TableCode     string `json:"tableCode"`
	Description   string `json:"description"`
	Qty           int    `json:"qty"`
	Station       string `json:"station"`
	KitchenStatus string `json:"kitchenStatus"`
	FiredAt       string `json:"firedAt"`
	Minutes       int    `json:"minutes"`
	Band          string `json:"band"`
}

func (s *Service) defaultKitchenPrinterLocked() string {
	if s.policy.DefaultKitchenPrinterID != "" {
		return s.policy.DefaultKitchenPrinterID
	}
	for _, printer := range s.policy.Printers {
		if strings.EqualFold(printer.Kind, "NETWORK") {
			return printer.ID
		}
	}
	return ""
}

func (s *Service) printerByIDLocked(id string) (PrinterView, bool) {
	for _, printer := range s.policy.Printers {
		if printer.ID == id {
			return printer, true
		}
	}
	return PrinterView{}, false
}

func (s *Service) routesLocked() []fbprint.Route {
	out := make([]fbprint.Route, 0, len(s.policy.KitchenRoutes))
	for _, route := range s.policy.KitchenRoutes {
		out = append(out, fbprint.Route{
			DocumentType: route.DocumentType, Station: route.Station, CategoryID: route.CategoryID,
			PrinterID: route.PrinterID, Copies: route.Copies, HallID: route.HallID, DeviceID: route.DeviceID,
		})
	}
	return out
}

func (s *Service) printKitchen(ctx context.Context, ticketID string, course int, reprint, voidOnly bool) error {
	s.mu.Lock()
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_open")
	}
	groups := map[string][]pos.Line{}
	stations := map[string]string{}
	for _, line := range ticket.Lines {
		if voidOnly {
			if line.KitchenStatus != "VOID" {
				continue
			}
		} else if line.KitchenStatus != "FIRED" && line.KitchenStatus != "IN_PREP" {
			continue
		}
		if course > 0 && line.CourseNumber != course && !reprint && !voidOnly {
			continue
		}
		station := line.Station
		if station == "" {
			station = "MAIN"
		}
		docType := fbprint.DocumentTypeForStation(station)
		key := docType + "|" + station
		groups[key] = append(groups[key], line)
		stations[key] = station
	}
	deviceID := ""
	if dev, err := s.secrets.Load(); err == nil {
		deviceID = dev.DeviceID
	}
	hallID := ticket.HallID
	routes := s.routesLocked()
	fallback := s.defaultKitchenPrinterLocked()
	copyTicket := *ticket
	s.mu.Unlock()

	var firstErr error
	for key, lines := range groups {
		station := stations[key]
		docType := fbprint.DocumentTypeForStation(station)
		categoryID := ""
		if len(lines) > 0 {
			categoryID = lines[0].CategoryID
		}
		targets := fbprint.Resolve(routes, docType, station, categoryID, hallID, deviceID, fallback)
		if len(targets) == 0 {
			s.enqueueKitchenError(ctx, copyTicket.ID, docType, "kitchen_printer_unassigned")
			if firstErr == nil {
				firstErr = errors.New("kitchen_printer_unassigned")
			}
			continue
		}
		for _, target := range targets {
			for copy := 0; copy < target.Copies; copy++ {
				if err := s.submitKitchenJob(ctx, copyTicket, lines, station, docType, target.PrinterID, reprint, voidOnly, copy); err != nil && firstErr == nil {
					firstErr = err
				}
			}
		}
	}
	return firstErr
}

func (s *Service) printKitchenVoid(ctx context.Context, ticketID, lineID string) error {
	s.mu.Lock()
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_open")
	}
	var line pos.Line
	found := false
	for _, row := range ticket.Lines {
		if row.ID == lineID {
			line = row
			found = true
			break
		}
	}
	copyTicket := *ticket
	s.mu.Unlock()
	if !found {
		return errors.New("line_not_found")
	}
	station := line.Station
	if station == "" {
		station = "MAIN"
	}
	docType := fbprint.DocumentTypeForStation(station)
	s.mu.Lock()
	targets := fbprint.Resolve(s.routesLocked(), docType, station, line.CategoryID, copyTicket.HallID, "", s.defaultKitchenPrinterLocked())
	s.mu.Unlock()
	if len(targets) == 0 {
		s.enqueueKitchenError(ctx, ticketID, docType, "kitchen_printer_unassigned")
		return errors.New("kitchen_printer_unassigned")
	}
	return s.submitKitchenJob(ctx, copyTicket, []pos.Line{line}, station, docType, targets[0].PrinterID, false, true, 0)
}

func (s *Service) submitKitchenJob(ctx context.Context, ticket pos.Ticket, lines []pos.Line, station, docType, printerID string, reprint, voided bool, copy int) error {
	s.mu.Lock()
	printer, ok := s.printerByIDLocked(printerID)
	if !ok {
		printer = PrinterView{ID: printerID, Name: printerID, Kind: "NETWORK", WidthMm: 80, CodePage: "CP857", Port: 9100}
	}
	width := printer.WidthMm
	if width == 0 {
		width = 80
	}
	page := printer.CodePage
	if page == "" {
		page = "CP857"
	}
	s.mu.Unlock()
	doc := fbprint.RenderKitchen(fbprint.KitchenTicket{
		TableCode: ticket.TableCode, Waiter: ticket.Waiter, Guests: ticket.Guests,
		Station: station, Course: 0, Void: voided, Reprint: reprint, Lines: lines,
	}, width, page)
	jobID := newID()
	if copy > 0 {
		jobID = fmt.Sprintf("%s-c%d", jobID, copy)
	}
	drv := s.driverFor(printer, printer.Name)
	job, err := s.printHub.Queue(printerID).Submit(ctx, jobID, doc, drv)
	view := PrintJobView{
		ClientPrintJobID: job.ClientPrintJobID, Status: job.Status, Reprint: reprint,
		LastError: job.LastError, PrinterID: printerID, DocumentType: docType, TicketID: ticket.ID,
	}
	s.mu.Lock()
	s.printJobs = append(s.printJobs, view)
	jobsRaw, _ := json.Marshal(s.printJobs)
	if err == nil {
		s.note("info", "print.kitchen", jobID)
		s.kitchenAlert = ""
	} else if errors.Is(err, print.ErrUnknown) {
		s.note("error", "print.unknown", "print may be incomplete")
		s.kitchenAlert = "print_unknown"
	} else {
		s.note("error", "print.kitchen", err.Error())
		s.kitchenAlert = "kitchen_down"
		s.tryRelayLocked(jobID, printerID, doc, docType)
	}
	s.mu.Unlock()
	_ = s.cache.Put("printJobs", string(jobsRaw), s.now())
	payload, _ := json.Marshal(map[string]any{
		"clientPrintJobId": jobID, "clientTicketId": ticket.ID, "type": docType,
		"reprint": reprint, "printerId": printerID, "status": job.Status,
	})
	if _, qerr := s.out.Enqueue(jobID, "print.job", string(payload), s.now()); qerr == nil {
		s.flushOutbox(ctx)
	}
	if err != nil && !errors.Is(err, print.ErrUnknown) {
		s.enqueueRelay(ctx, jobID, printerID, doc, docType)
	}
	return err
}

func (s *Service) tryRelayLocked(jobID, printerID string, payload []byte, docType string) {
	relayID := s.policy.PrintRelayDeviceID
	if relayID == "" {
		for _, printer := range s.policy.Printers {
			if printer.ID == printerID && printer.DrawerPin != nil {
				break
			}
		}
	}
	if relayID == "" {
		return
	}
	s.relayInbox = append(s.relayInbox, RelayJob{
		ClientPrintJobID: jobID, PrinterID: printerID,
		PayloadB64: base64.StdEncoding.EncodeToString(payload), DocumentType: docType,
	})
	s.note("info", "print.relay", jobID)
}

func (s *Service) enqueueRelay(ctx context.Context, jobID, printerID string, payload []byte, docType string) {
	s.mu.Lock()
	relayID := s.policy.PrintRelayDeviceID
	s.mu.Unlock()
	if relayID == "" {
		return
	}
	body, _ := json.Marshal(map[string]any{
		"clientPrintJobId": jobID, "printerId": printerID, "type": docType,
		"relayDeviceId": relayID, "payloadB64": base64.StdEncoding.EncodeToString(payload),
		"relayStatus": "PENDING",
	})
	if _, err := s.out.Enqueue(jobID+"-relay", "print.relay", string(body), s.now()); err == nil {
		s.flushOutbox(ctx)
	}
}

func (s *Service) enqueueKitchenError(ctx context.Context, ticketID, docType, reason string) {
	jobID := newID()
	view := PrintJobView{ClientPrintJobID: jobID, Status: "ERROR", LastError: reason, DocumentType: docType, TicketID: ticketID}
	s.mu.Lock()
	s.printJobs = append(s.printJobs, view)
	s.kitchenAlert = reason
	s.note("error", "print.kitchen", reason)
	jobsRaw, _ := json.Marshal(s.printJobs)
	s.mu.Unlock()
	_ = s.cache.Put("printJobs", string(jobsRaw), s.now())
	_ = ctx
}

// ReprintKitchen prints a TƏKRAR kitchen ticket with a new clientPrintJobId.
func (s *Service) ReprintKitchen(ctx context.Context, ticketID string) error {
	return s.printKitchen(ctx, ticketID, 0, true, false)
}

// RetryPrintJob retries an ERROR job. UNKNOWN requires an explicit reprint.
func (s *Service) RetryPrintJob(ctx context.Context, jobID string) (PrintJobView, error) {
	s.mu.Lock()
	var view PrintJobView
	found := false
	for _, job := range s.printJobs {
		if job.ClientPrintJobID == jobID {
			view = job
			found = true
			break
		}
	}
	printer, _ := s.printerByIDLocked(view.PrinterID)
	s.mu.Unlock()
	if !found {
		return PrintJobView{}, errors.New("print_job_not_found")
	}
	if view.Status == "UNKNOWN" {
		return view, print.ErrUnknown
	}
	drv := s.driverFor(printer, printer.Name)
	job, err := s.printHub.Queue(view.PrinterID).Retry(ctx, jobID, drv)
	view.Status = job.Status
	view.LastError = job.LastError
	s.mu.Lock()
	for i := range s.printJobs {
		if s.printJobs[i].ClientPrintJobID == jobID {
			s.printJobs[i] = view
		}
	}
	if err == nil {
		s.note("info", "print.retry", jobID)
		s.kitchenAlert = ""
	}
	s.mu.Unlock()
	return view, err
}

// RedirectPrintJob sends a failed kitchen job to another printer.
func (s *Service) RedirectPrintJob(ctx context.Context, jobID, printerID string) error {
	s.mu.Lock()
	var ticketID, docType string
	for _, job := range s.printJobs {
		if job.ClientPrintJobID == jobID {
			ticketID = job.TicketID
			docType = job.DocumentType
		}
	}
	ticket := s.ticketLocked(ticketID)
	if ticket == nil {
		s.mu.Unlock()
		return errors.New("ticket_not_open")
	}
	copyTicket := *ticket
	var lines []pos.Line
	for _, line := range ticket.Lines {
		if line.KitchenStatus == "FIRED" || line.KitchenStatus == "IN_PREP" || line.KitchenStatus == "VOID" {
			lines = append(lines, line)
		}
	}
	s.mu.Unlock()
	s.note("info", "print.redirect", printerID)
	station := "MAIN"
	if len(lines) > 0 && lines[0].Station != "" {
		station = lines[0].Station
	}
	if docType == "" {
		docType = fbprint.DocumentTypeForStation(station)
	}
	return s.submitKitchenJob(ctx, copyTicket, lines, station, docType, printerID, true, false, 0)
}

// SendPrintJobToKds marks a failed kitchen ticket as visible on the local KDS.
func (s *Service) SendPrintJobToKds(jobID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.printJobs {
		if s.printJobs[i].ClientPrintJobID == jobID {
			s.printJobs[i].LastError = "sent_to_kds"
			s.note("info", "print.kds", jobID)
			s.kitchenAlert = ""
			return nil
		}
	}
	return errors.New("print_job_not_found")
}

// ListKds returns fired lines for the KDS profile. Online pulls the outlet board; offline uses this device cache.
func (s *Service) ListKds() []KdsLine {
	s.pullRemoteKds(context.Background())
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.remoteKds) > 0 {
		return s.decorateKdsLocked(append([]KdsLine(nil), s.remoteKds...))
	}
	return s.localKdsLocked()
}

func (s *Service) localKdsLocked() []KdsLine {
	var out []KdsLine
	for _, ticket := range s.floor.Tickets {
		for _, line := range ticket.Lines {
			if line.KitchenStatus != "FIRED" && line.KitchenStatus != "IN_PREP" && line.KitchenStatus != "DONE" {
				continue
			}
			if line.Served {
				continue
			}
			out = append(out, KdsLine{
				LineID: line.ID, TicketID: ticket.ID, TableCode: ticket.TableCode,
				Description: line.Description, Qty: line.Qty, Station: line.Station,
				KitchenStatus: line.KitchenStatus, FiredAt: line.FiredAt,
			})
		}
	}
	if out == nil {
		out = []KdsLine{}
	}
	return s.decorateKdsLocked(out)
}

func (s *Service) decorateKdsLocked(rows []KdsLine) []KdsLine {
	now := s.now()
	warn := s.kdsWarn()
	late := s.kdsLate()
	for i := range rows {
		minutes := 0
		if rows[i].FiredAt != "" {
			if at, err := time.Parse(time.RFC3339, rows[i].FiredAt); err == nil {
				minutes = int(now.Sub(at).Minutes())
				if minutes < 0 {
					minutes = 0
				}
			}
		}
		band := "fresh"
		if minutes >= late {
			band = "late"
		} else if minutes >= warn {
			band = "warn"
		}
		rows[i].Minutes = minutes
		rows[i].Band = band
	}
	return rows
}

func (s *Service) pullRemoteKds(ctx context.Context) {
	s.mu.Lock()
	offline := s.offline
	base := s.baseURL
	dev, _ := s.secrets.Load()
	s.mu.Unlock()
	if offline || base == "" || dev.Token == "" {
		return
	}
	var parsed struct {
		Lines []KdsLine `json:"lines"`
	}
	if _, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/kds", dev.Token, "", &parsed); err != nil {
		return
	}
	s.mu.Lock()
	s.remoteKds = parsed.Lines
	s.mu.Unlock()
}

func (s *Service) startKitchenStream() {
	s.mu.Lock()
	if s.streamStop != nil {
		s.mu.Unlock()
		return
	}
	stop := make(chan struct{})
	s.streamStop = stop
	s.mu.Unlock()
	go s.readKitchenStream(stop)
}

func (s *Service) stopKitchenStreamLocked() {
	if s.streamStop != nil {
		close(s.streamStop)
		s.streamStop = nil
	}
}

func (s *Service) stopKitchenStream() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.stopKitchenStreamLocked()
}

func (s *Service) readKitchenStream(stop <-chan struct{}) {
	for {
		select {
		case <-stop:
			return
		default:
		}
		s.mu.Lock()
		base := s.baseURL
		dev, _ := s.secrets.Load()
		client := s.http
		s.mu.Unlock()
		if base == "" || dev.Token == "" {
			return
		}
		if client == nil {
			client = http.DefaultClient
		}
		ctx, cancel := context.WithCancel(context.Background())
		go func() {
			select {
			case <-stop:
				cancel()
			case <-ctx.Done():
			}
		}()
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/api/fnb/desktop/v1/stream", nil)
		if err != nil {
			cancel()
			return
		}
		req.Header.Set("Authorization", "Bearer "+dev.Token)
		req.Header.Set("Accept", "text/event-stream")
		res, err := client.Do(req)
		if err != nil {
			cancel()
			time.Sleep(time.Second)
			continue
		}
		s.consumeKitchenStream(res.Body)
		_ = res.Body.Close()
		cancel()
		time.Sleep(time.Second)
	}
}

func (s *Service) consumeKitchenStream(body io.Reader) {
	scanner := bufio.NewScanner(body)
	event := ""
	for scanner.Scan() {
		line := scanner.Text()
		if strings.HasPrefix(line, "event:") {
			event = strings.TrimSpace(strings.TrimPrefix(line, "event:"))
			continue
		}
		if !strings.HasPrefix(line, "data:") || event != "kds" {
			continue
		}
		var parsed struct {
			Lines []KdsLine `json:"lines"`
		}
		if json.Unmarshal([]byte(strings.TrimSpace(strings.TrimPrefix(line, "data:"))), &parsed) == nil {
			s.mu.Lock()
			s.remoteKds = parsed.Lines
			s.mu.Unlock()
		}
	}
}

func (s *Service) drainErrorPrintJobs(ctx context.Context) {
	s.mu.Lock()
	var ids []string
	for _, job := range s.printJobs {
		if job.Status == "ERROR" {
			ids = append(ids, job.ClientPrintJobID)
		}
	}
	s.mu.Unlock()
	for _, id := range ids {
		_, _ = s.RetryPrintJob(ctx, id)
	}
}

func (s *Service) pullRelayJobs(ctx context.Context) {
	s.mu.Lock()
	base := s.baseURL
	dev, _ := s.secrets.Load()
	offline := s.offline
	s.mu.Unlock()
	if offline || base == "" || dev.Token == "" {
		return
	}
	var parsed struct {
		Jobs []struct {
			PrintJobID       string         `json:"printJobId"`
			ClientPrintJobID string         `json:"clientPrintJobId"`
			DeliverySeq      int            `json:"deliverySeq"`
			Type             string         `json:"type"`
			Payload          map[string]any `json:"payload"`
		} `json:"jobs"`
	}
	if _, err := eraapi.GetJSON(ctx, s.http, base+"/api/fnb/desktop/v1/print-relay", dev.Token, "", &parsed); err != nil {
		return
	}
	for _, job := range parsed.Jobs {
		printerID, _ := job.Payload["printerId"].(string)
		if printerID == "" {
			continue
		}
		ackID := job.ClientPrintJobID
		if ackID == "" {
			ackID = job.PrintJobID
		}
		if ackID == "" {
			continue
		}
		outcome := s.relayPrintOutcome(ctx, RelayJob{
			ClientPrintJobID: ackID, PrinterID: printerID,
			PayloadB64:   stringFromPayload(job.Payload, "payloadB64"),
			DocumentType: job.Type, Payload: job.Payload,
		})
		seq := job.DeliverySeq
		if seq < 1 {
			seq = 1
		}
		body, _ := json.Marshal(map[string]any{
			"clientPrintJobId": ackID,
			"deliverySeq":      seq,
			"outcome":          outcome,
		})
		ackOp := fmt.Sprintf("%s-ack-%d", ackID, seq)
		if _, err := s.out.Enqueue(ackOp, "print.relayAck", string(body), s.now()); err == nil {
			s.flushOutbox(ctx)
		}
	}
}

func (s *Service) relayPrintOutcome(ctx context.Context, job RelayJob) string {
	err := s.acceptRelayPrint(ctx, job)
	if err == nil {
		return relayOutcomePrinted
	}
	if errors.Is(err, ErrRelayPrinterUnreachable) {
		return relayOutcomePrinterUnreachable
	}
	return relayOutcomeUnknown
}

// BumpKds moves a line to IN_PREP, DONE, or served.
func (s *Service) BumpKds(ctx context.Context, lineID, status string) error {
	status = strings.ToUpper(strings.TrimSpace(status))
	s.mu.Lock()
	found := false
	for i := range s.floor.Tickets {
		for j := range s.floor.Tickets[i].Lines {
			line := &s.floor.Tickets[i].Lines[j]
			if line.ID != lineID {
				continue
			}
			found = true
			switch status {
			case "IN_PREP", "DONE":
				line.KitchenStatus = status
			case "SERVED":
				line.KitchenStatus = "DONE"
				line.Served = true
			default:
				s.mu.Unlock()
				return errors.New("bad_kds_status")
			}
		}
	}
	if !found {
		for i := range s.remoteKds {
			if s.remoteKds[i].LineID != lineID {
				continue
			}
			found = true
			if status == "SERVED" {
				s.remoteKds = append(s.remoteKds[:i], s.remoteKds[i+1:]...)
			} else if status == "IN_PREP" || status == "DONE" {
				s.remoteKds[i].KitchenStatus = status
			} else {
				s.mu.Unlock()
				return errors.New("bad_kds_status")
			}
			break
		}
	}
	s.persistFloorLocked()
	s.mu.Unlock()
	if !found {
		return errors.New("line_not_found")
	}
	payload, _ := json.Marshal(map[string]any{"lineId": lineID, "kitchenStatus": status})
	id := newID()
	if _, err := s.out.Enqueue(id, "kds.bump", string(payload), s.now()); err == nil {
		s.flushOutbox(ctx)
	}
	return nil
}

func stringFromPayload(payload map[string]any, key string) string {
	if payload == nil {
		return ""
	}
	v, _ := payload[key].(string)
	return v
}

// AcceptRelay prints a job that the sending terminal could not reach.
// Desktop ≥0.2 renders kitchenRenderV1 / precheckRenderV1 locally; otherwise payloadB64.
func (s *Service) AcceptRelay(ctx context.Context, job RelayJob) error {
	return s.acceptRelayPrint(ctx, job)
}

func (s *Service) acceptRelayPrint(ctx context.Context, job RelayJob) error {
	s.mu.Lock()
	printer, ok := s.printerByIDLocked(job.PrinterID)
	s.mu.Unlock()
	if !ok {
		return errors.Join(ErrRelayOutcomeUnknown, errors.New("printer_not_found"))
	}
	width := printer.WidthMm
	if width == 0 {
		width = 80
	}
	page := printer.CodePage
	if page == "" {
		page = "CP857"
	}
	var docs [][]byte
	if rendered, ok := fbprint.RenderRelayPayload(job.Payload, width, page); ok {
		docs = rendered
	} else {
		raw, err := base64.StdEncoding.DecodeString(job.PayloadB64)
		if err != nil {
			return errors.Join(ErrRelayOutcomeUnknown, err)
		}
		if len(raw) == 0 {
			return errors.Join(ErrRelayOutcomeUnknown, errors.New("empty_relay_payload"))
		}
		docs = [][]byte{raw}
	}
	drv := s.driverFor(printer, printer.Name)
	_, spoolerDrv := drv.(*print.SpoolerDriver)
	sentAny := false
	for i, raw := range docs {
		jobID := job.ClientPrintJobID
		if i > 0 {
			jobID = fmt.Sprintf("%s-c%d", job.ClientPrintJobID, i)
		}
		_, err := s.printHub.Queue(job.PrinterID).Submit(ctx, jobID, raw, drv)
		if err == nil {
			sentAny = true
			continue
		}
		submitted, _ := s.printHub.Queue(job.PrinterID).Get(jobID)
		if sentAny || spoolerDrv {
			return ErrRelayOutcomeUnknown
		}
		if errors.Is(err, print.ErrUnknown) || submitted.Status == print.StatusUnknown {
			return ErrRelayOutcomeUnknown
		}
		if errors.Is(err, print.ErrNotImplemented) || submitted.Status == print.StatusError && i > 0 {
			return ErrRelayOutcomeUnknown
		}
		if i == 0 && submitted.Status == print.StatusError {
			return errors.Join(ErrRelayPrinterUnreachable, err)
		}
		return ErrRelayOutcomeUnknown
	}
	s.note("info", "print.relay.done", job.ClientPrintJobID)
	return nil
}

// PendingRelay returns jobs waiting for this relay terminal.
func (s *Service) PendingRelay() []RelayJob {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]RelayJob(nil), s.relayInbox...)
}

// SaveKitchenRoutes stores manager routing locally. Online callers also POST the server.
func (s *Service) SaveKitchenRoutes(routes []fbRoute) {
	s.mu.Lock()
	s.policy.KitchenRoutes = append([]fbRoute(nil), routes...)
	raw, _ := json.Marshal(s.policy)
	s.mu.Unlock()
	_ = s.cache.Put("policy", string(raw), s.now())
}

// ListWindowsPrinters returns installed spooler names for the typed printer control.
func (s *Service) ListWindowsPrinters() []string {
	names, err := s.spool.List()
	if err != nil || names == nil {
		return []string{}
	}
	return names
}
