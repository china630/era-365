package manualentry

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
)

// Line is one hand-entered analyte. Units and options come from the ERA catalog.
type Line struct {
	AnalyteCode string `json:"analyteCode"`
	Value       string `json:"value"`
	Unit        string `json:"unit,omitempty"`
	RefMin      string `json:"refMin,omitempty"`
	RefMax      string `json:"refMax,omitempty"`
}

// Entry is a manual result set for one order or patient.
type Entry struct {
	LabOrderID string `json:"labOrderId"`
	PatientRef string `json:"patientRef"`
	Barcode    string `json:"barcode"`
	Lines      []Line `json:"lines"`
}

var (
	ErrNoLines    = errors.New("no_lines")
	ErrNoCode     = errors.New("no_code")
	ErrEmptyValue = errors.New("empty_value")
)

// Validate rejects a save that has no filled analyte.
func Validate(e Entry) error {
	if len(Filled(e)) == 0 {
		for _, ln := range e.Lines {
			if strings.TrimSpace(ln.AnalyteCode) == "" && strings.TrimSpace(ln.Value) != "" {
				return ErrNoCode
			}
		}
		return ErrNoLines
	}
	return nil
}

// Filled returns lines that have both a code and a value.
func Filled(e Entry) []Line {
	out := make([]Line, 0, len(e.Lines))
	for _, ln := range e.Lines {
		code := strings.TrimSpace(ln.AnalyteCode)
		val := strings.TrimSpace(ln.Value)
		if code == "" || val == "" {
			continue
		}
		ln.AnalyteCode = code
		ln.Value = val
		out = append(out, ln)
	}
	return out
}

// IdempotencyKey is stable for the same order, staff user, and values.
func IdempotencyKey(orderID, userID string, lines []Line) string {
	pairs := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		pairs = append(pairs, map[string]any{"code": ln.AnalyteCode, "value": ln.Value})
	}
	return outbox.ManualIdempotencyKey(orderID, userID, outbox.SortedCodeValues(pairs))
}

// RawPayload is the same raw-results body analyzer rows use, with source MANUAL.
func RawPayload(e Entry, actorUserID, connectorID, idem string, now time.Time) map[string]any {
	lines := Filled(e)
	ref := strings.TrimSpace(e.PatientRef)
	if canon, st := patientid.Normalize(ref); st == patientid.OK {
		ref = patientid.DisplayP(canon)
	}
	rawLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		row := map[string]any{
			"deviceCode":  ln.AnalyteCode,
			"analyteCode": ln.AnalyteCode,
			"valueRaw":    ln.Value,
			"unitRaw":     strings.TrimSpace(ln.Unit),
			"observedAt":  now.UTC().Format(time.RFC3339),
		}
		if strings.TrimSpace(ln.RefMin) != "" || strings.TrimSpace(ln.RefMax) != "" {
			row["refRaw"] = strings.TrimSpace(ln.RefMin) + "-" + strings.TrimSpace(ln.RefMax)
		}
		rawLines = append(rawLines, row)
	}
	sum := sha256.Sum256([]byte(idem))
	body := map[string]any{
		"schema":          "raw-results",
		"source":          "MANUAL",
		"protocol":        "MANUAL",
		"deviceName":      "manual",
		"idempotencyKey":  idem,
		"receivedAt":      now.UTC().Format(time.RFC3339),
		"enteredByUserId": actorUserID,
		"patientRefCode":  ref,
		"patientIdRaw":    ref,
		"sampleKey":       strings.TrimSpace(e.Barcode),
		"lines":           rawLines,
		"raw": map[string]any{
			"sha256":   hex.EncodeToString(sum[:]),
			"protocol": "MANUAL",
		},
	}
	if connectorID != "" {
		body["connectorId"] = connectorID
	}
	if strings.TrimSpace(e.LabOrderID) != "" {
		body["labOrderId"] = strings.TrimSpace(e.LabOrderID)
	}
	return body
}
