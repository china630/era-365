package outbox

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/store"
)

// SenderDeps provides credentials for staff/machine send.
type SenderDeps struct {
	StaffJWT   func() string
	MachineTok func() (token, base string)
	APIBase    func() string
	OnHeld     func(labOrderID, reason string)
	OnRevoked  func()
}

// Worker drains PENDING outbox rows.
type Worker struct {
	DB   *store.DB
	Deps SenderDeps
	mu   sync.Mutex
	stop chan struct{}
}

func NewWorker(db *store.DB, deps SenderDeps) *Worker {
	return &Worker{DB: db, Deps: deps, stop: make(chan struct{})}
}

func (w *Worker) Start(ctx context.Context) {
	go func() {
		_ = w.DB.ResetSendingOnStart(ctx)
		t := time.NewTicker(3 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-w.stop:
				return
			case <-t.C:
				w.tick(ctx)
			}
		}
	}()
}

func (w *Worker) Stop() {
	select {
	case <-w.stop:
	default:
		close(w.stop)
	}
}

func (w *Worker) tick(ctx context.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	rows, err := w.DB.ClaimDueOutbox(ctx, 20)
	if err != nil || len(rows) == 0 {
		return
	}
	for _, r := range rows {
		_ = w.DB.MarkOutboxSending(ctx, r.ID)
		if err := w.sendOne(ctx, r); err != nil {
			slog.Warn("outbox send", "id", r.ID, "err", err)
		}
	}
}

func (w *Worker) sendOne(ctx context.Context, r store.OutboxFull) error {
	payload, err := w.DB.DecryptOutboxPayload(r.PayloadCipher)
	if err != nil {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "decrypt", err.Error())
		return err
	}
	switch r.Channel {
	case "machine":
		return w.sendMachine(ctx, r, payload)
	case "held":
		// Local hold / unmatched — never transmit.
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, r.ServerState, r.ServerHeldReason)
		return nil
	default:
		return w.sendStaff(ctx, r, payload)
	}
}

func (w *Worker) sendStaff(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok := ""
	if w.Deps.StaffJWT != nil {
		tok = w.Deps.StaffJWT()
	}
	if tok == "" {
		// Wait for login — do not burn attempts.
		_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts, time.Now().UTC().Add(30*time.Second), "awaiting_login")
		return nil
	}
	var body struct {
		LabOrderID string           `json:"labOrderId"`
		Lines      []map[string]any `json:"lines"`
	}
	if err := json.Unmarshal(payload, &body); err != nil {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "bad_payload", err.Error())
		return err
	}
	client := eraapi.NewStaffClient(w.Deps.APIBase(), tok)
	_, err := client.WriteResults(ctx, body.LabOrderID, body.Lines)
	if err != nil {
		return w.handleErr(ctx, r, err)
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, "APPLIED", "")
}

func (w *Worker) sendMachine(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok, base := "", ""
	if w.Deps.MachineTok != nil {
		tok, base = w.Deps.MachineTok()
	}
	if tok == "" {
		_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts, time.Now().UTC().Add(60*time.Second), "not_paired")
		return nil
	}
	client := eraapi.NewMachineClient(base, tok)
	raw, err := client.PostResultSet(ctx, json.RawMessage(payload))
	if err != nil {
		return w.handleErr(ctx, r, err)
	}
	var resp struct {
		State      string `json:"state"`
		HeldReason string `json:"heldReason"`
		Duplicate  bool   `json:"duplicate"`
	}
	_ = json.Unmarshal(raw, &resp)
	// B1 not deployed / barcode-only server: fall back to staff WriteResults when we already matched an order.
	if r.LabOrderID != "" && (resp.State == "UNMATCHED" || resp.State == "HELD") &&
		(resp.HeldReason == "INVALID_BARCODE" || strings.Contains(strings.ToUpper(resp.HeldReason), "INVALID_BARCODE")) {
		if err := w.fallbackStaffFromMachine(ctx, r, payload); err == nil {
			return nil
		}
	}
	if resp.State == "HELD" || resp.State == "UNMATCHED" {
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, resp.State, resp.HeldReason)
		if w.Deps.OnHeld != nil {
			w.Deps.OnHeld(r.LabOrderID, resp.HeldReason)
		}
		return nil
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, resp.State, resp.HeldReason)
}

// fallbackStaffFromMachine posts staff /lab-orders/:id/results when machine match.labOrderId was rejected as barcode-only.
func (w *Worker) fallbackStaffFromMachine(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok := ""
	if w.Deps.StaffJWT != nil {
		tok = w.Deps.StaffJWT()
	}
	if tok == "" {
		_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts, time.Now().UTC().Add(30*time.Second), "awaiting_login_b1_fallback")
		return eraapi.ErrUnauthorized
	}
	var machine struct {
		Lines []map[string]any `json:"lines"`
	}
	if err := json.Unmarshal(payload, &machine); err != nil {
		return err
	}
	staffLines := make([]map[string]any, 0, len(machine.Lines))
	for _, ln := range machine.Lines {
		code, _ := ln["analyteCode"].(string)
		if code == "" {
			code, _ = ln["code"].(string)
		}
		if code == "" {
			continue
		}
		row := map[string]any{"code": code, "value": ln["value"]}
		if u, ok := ln["unit"]; ok {
			row["unit"] = u
		}
		if f, ok := ln["flag"]; ok {
			row["flag"] = f
		}
		staffLines = append(staffLines, row)
	}
	if len(staffLines) == 0 {
		return eraapi.ErrNetwork
	}
	client := eraapi.NewStaffClient(w.Deps.APIBase(), tok)
	_, err := client.WriteResults(ctx, r.LabOrderID, staffLines)
	if err != nil {
		return err
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, "APPLIED", "staff_fallback")
}

func (w *Worker) handleErr(ctx context.Context, r store.OutboxFull, err error) error {
	if err == eraapi.ErrUnauthorized {
		_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts, time.Now().UTC().Add(30*time.Second), "unauthorized")
		return err
	}
	if err == eraapi.ErrRevoked {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "revoked", err.Error())
		if w.Deps.OnRevoked != nil {
			w.Deps.OnRevoked()
		}
		return err
	}
	if eraapi.IsGate(err) {
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, "GATE", err.Error())
		return err
	}
	next := DefaultBackoff().Next(r.Attempts + 1)
	_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts+1, time.Now().UTC().Add(next), err.Error())
	return err
}
