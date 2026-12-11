package app

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/manualentry"
	"era/lab-connector/internal/core/store"
)

// LookupManualEntryJSON loads manual analytes and catalog panels from ERA (HMAC).
func (s *ConnectorService) LookupManualEntryJSON(queryJSON string) json.RawMessage {
	var q struct {
		Barcode string `json:"barcode"`
		Q       string `json:"q"`
	}
	_ = json.Unmarshal([]byte(queryJSON), &q)
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" {
		return json.RawMessage(`{"error":"not_paired","orders":[],"panels":[]}`)
	}
	client := eraapi.NewMachineClient(s.apiBase(), conn.Token)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	raw, err := client.ManualEntryLookup(ctx, strings.TrimSpace(q.Barcode), strings.TrimSpace(q.Q))
	if err != nil {
		b, _ := json.Marshal(map[string]any{"error": err.Error(), "orders": []any{}, "panels": []any{}})
		return b
	}
	return raw
}

// ResolvePatientNamesJSON returns ERA display names for clinic ref codes.
func (s *ConnectorService) ResolvePatientNamesJSON(refsJSON string) json.RawMessage {
	var refs []string
	_ = json.Unmarshal([]byte(refsJSON), &refs)
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" || len(refs) == 0 {
		return json.RawMessage(`{"items":[]}`)
	}
	client := eraapi.NewMachineClient(s.apiBase(), conn.Token)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.PatientLabels(ctx, refs)
	if err != nil {
		b, _ := json.Marshal(map[string]any{"error": err.Error(), "items": []any{}})
		return b
	}
	return raw
}

// EnqueueManualResultsJSON writes a manual result into the local outbox before any network send.
func (s *ConnectorService) EnqueueManualResultsJSON(bodyJSON string) ActionResult {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return ActionResult{OK: false, Code: "store", Message: "store unavailable"}
	}
	var entry manualentry.Entry
	if err := json.Unmarshal([]byte(bodyJSON), &entry); err != nil {
		return ActionResult{OK: false, Code: "bad_json", Message: err.Error()}
	}
	if err := manualentry.Validate(entry); err != nil {
		return ActionResult{OK: false, Code: err.Error()}
	}
	sess, _ := s.secretsStore().LoadSession()
	if sess.UserID == "" && sess.Login == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	lines := manualentry.Filled(entry)
	key := manualentry.IdempotencyKey(entry.LabOrderID, sess.UserID, lines)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	now := time.Now().UTC()
	payload := manualentry.RawPayload(entry, sess.UserID, connID, key, now)
	channel := "staff"
	if connID != "" && s.ConnectorCanSend() {
		channel = "machine"
	}
	status := "PENDING"
	switch {
	case s.sessionJWT() == "" && channel == "staff":
		status = "WAITING_SESSION"
	case s.IsOffline():
		status = "WAITING_NETWORK"
	case s.ConnectorAwaitingApproval():
		status = "WAITING_APPROVAL"
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: channel,
		LabOrderID: strings.TrimSpace(entry.LabOrderID),
		PatientID:  strings.TrimSpace(entry.PatientRef),
		Payload:    payload, Status: status,
		ActorUserID: sess.UserID, ActorLogin: sess.Login,
	})
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	if status != "PENDING" {
		_ = s.db.MarkOutboxWaiting(context.Background(), id, status, status, now.Add(30*time.Second))
	}
	s.auditEvent("manual_result_queued", map[string]string{
		"labOrderId": entry.LabOrderID,
		"patientRef": entry.PatientRef,
		"actor":      sess.Login,
		"at":         now.Format(time.RFC3339),
	})
	return ActionResult{OK: true, Code: "queued"}
}
