package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/ordermatch"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/rules"
	"era/lab-connector/internal/core/store"
)

// handleCapturedResults runs match → auto/manual/hold after a new result set is saved.
func (s *ConnectorService) handleCapturedResults(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine) {
	if meta.Dup || len(lines) == 0 {
		return
	}
	usable := make([]capture.ResultLine, 0, len(lines))
	for _, ln := range lines {
		if ln.Dup || ln.Ignored || ln.UnknownTest || ln.ERACode == "" || ln.Value == "" {
			continue
		}
		usable = append(usable, ln)
	}
	if len(usable) == 0 {
		return
	}

	pid := meta.PatientIDCanon
	if pid == "" && len(usable) > 0 {
		pid = usable[0].PatientID
	}
	canon, st := patientid.Normalize(pid)
	if st != patientid.OK {
		s.holdUnmatched(meta, wire, usable, "", "bad_id")
		return
	}

	deviceID, sendMode := s.listenerSendForDevice(meta.Device)
	eff := rules.EffectiveSendMode(sendMode.server, sendMode.local)
	if eff == rules.CaptureOnly {
		return
	}

	analytes := make([]string, 0, len(usable))
	for _, ln := range usable {
		analytes = append(analytes, ln.ERACode)
	}

	candidates, err := s.fetchMatchCandidates(canon)
	if err != nil {
		// Offline / no session — keep local; auto will wait until orders available.
		return
	}
	decision := ordermatch.MatchPatientID(canon, candidates, analytes)
	exactOnly := true
	s.mu.RLock()
	exactOnly = s.settings.ERA.ExactMatchOnly
	s.mu.RUnlock()
	if exactOnly && decision.Reason == "ok" {
		// Already unambiguous from MatchPatientID; keep.
	}

	switch decision.Reason {
	case "ok":
		if eff == rules.TechReview {
			// Manual: values stay local for OrderWorkflow prefill; no outbox yet.
			return
		}
		// AUTO_SEND
		s.enqueueAutoResults(meta, wire, usable, decision.OrderID, deviceID, canon)
	case "no_order", "ambiguous_order", "not_collected", "bad_id":
		s.holdUnmatched(meta, wire, usable, decision.OrderID, decision.Reason)
	default:
		s.holdUnmatched(meta, wire, usable, "", decision.Reason)
	}
}

type sendModes struct {
	server, local string
}

func (s *ConnectorService) listenerSendForDevice(device string) (eraDeviceID string, modes sendModes) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	dev := strings.ToLower(strings.TrimSpace(device))
	for _, l := range s.captureCfg.Listeners {
		if strings.EqualFold(l.Device, device) || strings.EqualFold(l.Name, device) ||
			(dev != "" && strings.Contains(strings.ToLower(l.Device), dev)) {
			return l.EraDeviceID, sendModes{server: l.ServerSendMode, local: l.LocalSendMode}
		}
	}
	return "", sendModes{}
}

func (s *ConnectorService) fetchMatchCandidates(canon string) ([]ordermatch.CandidateOrder, error) {
	tok := s.sessionJWT()
	ref := patientid.DisplayP(canon)
	var raw []byte
	if tok != "" && !s.IsOffline() {
		client := eraapi.NewStaffClient(s.apiBase(), tok)
		ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
		defer cancel()
		page, err := client.ListLabOrders(ctx, eraapi.LabOrdersFilter{
			Q: ref, PageSize: 100, Unclassified: true, Kinds: "lab_panel",
		})
		if err != nil {
			return nil, err
		}
		raw = page.Data
	} else if err := s.ensureStore(); err == nil && s.db != nil {
		plain, _, err := s.db.LoadLabOrdersPage(context.Background())
		if err != nil || len(plain) == 0 {
			return nil, err
		}
		var page struct {
			Data json.RawMessage `json:"data"`
		}
		if json.Unmarshal(plain, &page) != nil {
			return nil, err
		}
		raw = page.Data
	} else {
		return nil, context.Canceled
	}
	return parseCandidateOrders(raw, ref), nil
}

func parseCandidateOrders(data json.RawMessage, wantRef string) []ordermatch.CandidateOrder {
	var rows []struct {
		ID         string `json:"id"`
		Status     string `json:"status"`
		UpdatedAt  string `json:"updatedAt"`
		OrderedAt  string `json:"orderedAt"`
		PatientRef struct {
			RefCode string `json:"refCode"`
		} `json:"patientRef"`
		Items []struct {
			DiagnosticService struct {
				Code string `json:"code"`
			} `json:"diagnosticService"`
			Code string `json:"code"`
		} `json:"items"`
	}
	if json.Unmarshal(data, &rows) != nil {
		return nil
	}
	out := make([]ordermatch.CandidateOrder, 0, len(rows))
	for _, r := range rows {
		ref := r.PatientRef.RefCode
		if wantRef != "" && !strings.EqualFold(ref, wantRef) {
			continue
		}
		analytes := make([]string, 0, len(r.Items))
		for _, it := range r.Items {
			c := it.DiagnosticService.Code
			if c == "" {
				c = it.Code
			}
			if c != "" {
				analytes = append(analytes, c)
			}
		}
		ts := r.UpdatedAt
		if ts == "" {
			ts = r.OrderedAt
		}
		t, _ := time.Parse(time.RFC3339, ts)
		if t.IsZero() {
			t, _ = time.Parse(time.RFC3339Nano, ts)
		}
		out = append(out, ordermatch.CandidateOrder{
			ID: r.ID, RefCode: ref, Status: r.Status, UpdatedAt: t, Analytes: analytes,
		})
	}
	return out
}

func (s *ConnectorService) enqueueAutoResults(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, labOrderID, deviceID, canon string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	rawSHA := sha256Hex(wire)
	payloadLines := make([]map[string]any, 0, len(lines))
	staffLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		payloadLines = append(payloadLines, map[string]any{
			"deviceCode":  ln.RawCode,
			"analyteCode": ln.ERACode,
			"value":       ln.Value,
			"unit":        ln.Units,
			"flag":        ln.Flag,
		})
		staffLines = append(staffLines, map[string]any{
			"code":  ln.ERACode,
			"value": ln.Value,
			"unit":  ln.Units,
			"flag":  ln.Flag,
		})
	}
	sorted := outbox.SortedCodeValues(staffLines)
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, sorted)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}

	channel := "machine"
	var payload any
	if deviceID != "" && connID != "" {
		payload = map[string]any{
			"idempotencyKey": key,
			"deviceId":       deviceID,
			"kind":           "patient",
			"receivedAt":     time.Now().UTC().Format(time.RFC3339),
			"patientRefCode": patientid.DisplayP(canon),
			"match": map[string]any{
				"labOrderId": labOrderID,
				"method":     "MANUAL",
			},
			"lines": payloadLines,
			"raw": map[string]any{
				"sha256": rawSHA,
			},
		}
	} else {
		channel = "staff"
		payload = map[string]any{
			"labOrderId": labOrderID,
			"lines":      staffLines,
		}
	}

	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: channel,
		LabOrderID: labOrderID, DeviceID: deviceID, PatientID: canon,
		Payload: payload,
	})
	if err != nil {
		return
	}
	s.auditEvent("results_auto_queued", map[string]string{
		"labOrderId": labOrderID, "deviceId": deviceID, "idempotencyKey": key,
		"patientRef": patientid.DisplayP(canon), "channel": channel,
	})
}

func (s *ConnectorService) holdUnmatched(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, labOrderID, reason string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	deviceID, _ := s.listenerSendForDevice(meta.Device)
	rawSHA := sha256Hex(wire)
	staffLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		staffLines = append(staffLines, map[string]any{"code": ln.ERACode, "value": ln.Value})
	}
	sorted := outbox.SortedCodeValues(staffLines)
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, "HELD:"+reason, sorted)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	payload := map[string]any{
		"reason": reason, "packetId": meta.ID, "device": meta.Device,
		"patientId": meta.PatientIDCanon, "labOrderId": labOrderID,
	}
	_ = s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "held",
		LabOrderID: labOrderID, DeviceID: deviceID, PatientID: meta.PatientIDCanon,
		Payload: payload, Status: "HELD", ServerState: "UNMATCHED", HeldReason: reason,
	})
	s.auditEvent("results_held", map[string]string{
		"reason": reason, "deviceId": deviceID, "patientRef": patientid.DisplayP(meta.PatientIDCanon),
		"labOrderId": labOrderID, "idempotencyKey": key,
	})
}

func sha256Hex(b []byte) string {
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:])
}
