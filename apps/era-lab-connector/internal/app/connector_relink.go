package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/relink"
	"era/lab-connector/internal/core/servicepin"
)

func (s *ConnectorService) requireMovePIN(pin string) ActionResult {
	s.mu.RLock()
	stored := s.settings.Service.ServicePIN
	guard := s.pinGuard
	s.mu.RUnlock()
	if stored == "" {
		return ActionResult{OK: true}
	}
	if pin == "" {
		return ActionResult{OK: false, Code: "pin_required"}
	}
	if guard == nil {
		return ActionResult{OK: false, Code: "pin_required"}
	}
	if err := guard.Check(stored, pin); err != nil {
		code := "pin_wrong"
		if errors.Is(err, servicepin.ErrPINRequired) || errors.Is(err, servicepin.ErrNoPINSet) {
			code = "pin_required"
		}
		return ActionResult{OK: false, Code: code}
	}
	return ActionResult{OK: true}
}

// RelinkIncomingJSON fixes a wrong matched ID on an incoming packet before it is sent.
func (s *ConnectorService) RelinkIncomingJSON(packetID, newID, labOrderID, reason, pin string) ActionResult {
	if pinRes := s.requireMovePIN(pin); !pinRes.OK {
		return pinRes
	}
	if err := relink.RequireReason(reason); err != nil {
		return ActionResult{OK: false, Code: "reason_required"}
	}
	canon, st := patientid.Normalize(newID)
	if st != patientid.OK {
		return ActionResult{OK: false, Code: "bad_id"}
	}
	if err := s.ensureStore(); err != nil || s.db == nil {
		return ActionResult{OK: false, Code: "store"}
	}
	display := patientid.DisplayP(canon)
	e := s.eng()
	var meta capture.PacketMeta
	var raw []byte
	var sha string
	if e != nil {
		var ok bool
		meta, ok = e.Packets().GetMeta(strings.TrimSpace(packetID))
		if ok {
			b, err := e.Packets().ReadRaw(meta.ID)
			if err == nil {
				raw = b
				sum := sha256.Sum256(b)
				sha = hex.EncodeToString(sum[:])
			}
		}
	}
	ctx := context.Background()
	rows, err := s.db.ListOutbox(ctx, 400)
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	rewritten := 0
	delivered := 0
	var oldID string
	for _, row := range rows {
		plain, err := s.db.DecryptOutboxPayload(row.PayloadCipher)
		if err != nil {
			continue
		}
		match := sha != "" && relink.PayloadSHA(plain) == sha
		if !match && packetID != "" && strings.Contains(string(plain), packetID) {
			match = true
		}
		if !match {
			continue
		}
		if row.Channel == "inbox" || row.Channel == "defer_match" || row.Channel == "held" {
			continue
		}
		if row.Status == "DELIVERED" || row.Status == "DELIVERED_PARTIAL" {
			delivered++
			continue
		}
		next, prev, err := relink.RewritePayload(plain, display, labOrderID)
		if err != nil {
			return ActionResult{OK: false, Code: "bad_json"}
		}
		if oldID == "" {
			oldID = prev
		}
		var body map[string]any
		if json.Unmarshal(next, &body) != nil {
			return ActionResult{OK: false, Code: "bad_json"}
		}
		ok, err := s.db.ReplaceOutboxPayload(ctx, row.ID, body, labOrderID, canon)
		if err != nil {
			return ActionResult{OK: false, Message: err.Error()}
		}
		if ok {
			rewritten++
		}
	}
	if e != nil && meta.ID != "" {
		prev := meta.PatientIDCanon
		if prev == "" {
			prev = meta.PatientRaw
		}
		if oldID == "" {
			oldID = patientid.DisplayP(prev)
		}
		meta.PatientIDCanon = canon
		meta.PatientRaw = display
		meta.IDStatus = "ok"
		meta.IDReason = ""
		meta.Notes.PatientID = display
		_ = e.Packets().UpdateMeta(meta)
		s.mu.RLock()
		rs := s.results
		s.mu.RUnlock()
		if rs != nil {
			if lines, ok := rs.Get(meta.ID); ok {
				for i := range lines {
					lines[i].PatientID = canon
					lines[i].PatientRaw = display
				}
				_ = rs.Save(meta.ID, lines)
			}
		}
	}
	if rewritten == 0 && delivered > 0 {
		return ActionResult{OK: false, Code: "already_sent", Message: oldID}
	}
	if rewritten == 0 && len(raw) > 0 && meta.ID != "" {
		s.mu.RLock()
		rs, mapper := s.results, s.mapper
		s.mu.RUnlock()
		var lines []capture.ResultLine
		ok := false
		if rs != nil {
			lines, ok = rs.Get(meta.ID)
		}
		if !ok && mapper != nil {
			lines = s.extractResults(meta, raw, capture.Encoding(meta.Encoding), mapper)
		}
		for i := range lines {
			lines[i].PatientID = canon
			lines[i].PatientRaw = display
		}
		if len(lines) > 0 {
			s.enqueueRawResults(meta, raw, lines, strings.TrimSpace(labOrderID), canon, "")
		}
	}
	actor := reviewActor(s)
	s.auditEvent("patient_relinked", map[string]string{
		"packetId": packetID,
		"oldId":    oldID,
		"newId":    display,
		"reason":   strings.TrimSpace(reason),
		"actor":    actor,
		"at":       time.Now().UTC().Format(time.RFC3339),
	})
	return ActionResult{OK: true, Code: "relinked", Message: display}
}

// RelinkOutboxJSON rewrites one unsent queue row. The raw frame stays in the payload.
func (s *ConnectorService) RelinkOutboxJSON(outboxID, newID, labOrderID, reason, pin string) ActionResult {
	if pinRes := s.requireMovePIN(pin); !pinRes.OK {
		return pinRes
	}
	if err := relink.RequireReason(reason); err != nil {
		return ActionResult{OK: false, Code: "reason_required"}
	}
	canon, st := patientid.Normalize(newID)
	if st != patientid.OK {
		return ActionResult{OK: false, Code: "bad_id"}
	}
	if err := s.ensureStore(); err != nil || s.db == nil {
		return ActionResult{OK: false, Code: "store"}
	}
	rows, err := s.db.ListOutbox(context.Background(), 400)
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	display := patientid.DisplayP(canon)
	for _, row := range rows {
		if row.ID != outboxID {
			continue
		}
		if row.Status == "DELIVERED" || row.Status == "DELIVERED_PARTIAL" {
			return ActionResult{OK: false, Code: "already_sent"}
		}
		plain, err := s.db.DecryptOutboxPayload(row.PayloadCipher)
		if err != nil {
			return ActionResult{OK: false, Code: "decrypt"}
		}
		next, oldID, err := relink.RewritePayload(plain, display, labOrderID)
		if err != nil {
			return ActionResult{OK: false, Code: "bad_json"}
		}
		var body map[string]any
		if json.Unmarshal(next, &body) != nil {
			return ActionResult{OK: false, Code: "bad_json"}
		}
		ok, err := s.db.ReplaceOutboxPayload(context.Background(), row.ID, body, labOrderID, canon)
		if err != nil || !ok {
			return ActionResult{OK: false, Code: "not_updated"}
		}
		s.auditEvent("patient_relinked", map[string]string{
			"outboxId": row.ID,
			"oldId":    oldID,
			"newId":    display,
			"reason":   strings.TrimSpace(reason),
			"actor":    reviewActor(s),
			"at":       time.Now().UTC().Format(time.RFC3339),
		})
		return ActionResult{OK: true, Code: "relinked", Message: display}
	}
	return ActionResult{OK: false, Code: "not_found"}
}

// MoveSentResultJSON recalls a result already on the ERA board and sends it to the right patient.
func (s *ConnectorService) MoveSentResultJSON(rawResultID, newRef, labOrderID, reason, pin string) ActionResult {
	if pinRes := s.requireMovePIN(pin); !pinRes.OK {
		return pinRes
	}
	if err := relink.RequireReason(reason); err != nil {
		return ActionResult{OK: false, Code: "reason_required"}
	}
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	canon, st := patientid.Normalize(newRef)
	if st != patientid.OK {
		return ActionResult{OK: false, Code: "bad_id"}
	}
	body := map[string]any{
		"patientRefCode": patientid.DisplayP(canon),
		"reason":         strings.TrimSpace(reason),
		"idempotencyKey": "move-" + rawResultID + "-" + canon,
	}
	if strings.TrimSpace(labOrderID) != "" {
		body["labOrderId"] = strings.TrimSpace(labOrderID)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	raw, err := client.MoveRawResult(ctx, rawResultID, body)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("result_recalled", map[string]string{
		"rawResultId": rawResultID,
		"newId":       patientid.DisplayP(canon),
		"reason":      strings.TrimSpace(reason),
		"actor":       reviewActor(s),
		"at":          time.Now().UTC().Format(time.RFC3339),
	})
	return ActionResult{OK: true, Code: "recalled", Message: string(raw)}
}

// MoveResultToUnmatchedJSON marks a board result as the wrong sample without deleting it.
func (s *ConnectorService) MoveResultToUnmatchedJSON(rawResultID, reason, pin string) ActionResult {
	if pinRes := s.requireMovePIN(pin); !pinRes.OK {
		return pinRes
	}
	if err := relink.RequireReason(reason); err != nil {
		return ActionResult{OK: false, Code: "reason_required"}
	}
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_, err := client.UnmatchRawResult(ctx, rawResultID, map[string]any{
		"reason": strings.TrimSpace(reason),
		"code":   "wrong_sample",
	})
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("result_to_unmatched", map[string]string{
		"rawResultId": rawResultID,
		"reason":      strings.TrimSpace(reason),
		"code":        "wrong_sample",
		"actor":       reviewActor(s),
		"at":          time.Now().UTC().Format(time.RFC3339),
	})
	return ActionResult{OK: true}
}
