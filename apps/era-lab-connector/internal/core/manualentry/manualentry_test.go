package manualentry_test

import (
	"testing"
	"time"

	"era/lab-connector/internal/core/manualentry"
)

func TestValidateRequiresAValue(t *testing.T) {
	err := manualentry.Validate(manualentry.Entry{
		Lines: []manualentry.Line{{AnalyteCode: "PH"}},
	})
	if err != manualentry.ErrNoLines {
		t.Fatalf("got %v", err)
	}
	err = manualentry.Validate(manualentry.Entry{
		Lines: []manualentry.Line{{Value: "5"}},
	})
	if err != manualentry.ErrNoCode {
		t.Fatalf("got %v", err)
	}
}

func TestRawPayloadMarksManualAndKeepsStaff(t *testing.T) {
	now := time.Date(2026, 12, 7, 8, 0, 0, 0, time.UTC)
	e := manualentry.Entry{
		LabOrderID: "ord-1",
		PatientRef: "123456",
		Barcode:    "0000123455",
		Lines: []manualentry.Line{
			{AnalyteCode: "PH", Value: "6.0", Unit: "", RefMin: "5", RefMax: "7"},
			{AnalyteCode: "COLOR", Value: ""},
		},
	}
	if err := manualentry.Validate(e); err != nil {
		t.Fatal(err)
	}
	lines := manualentry.Filled(e)
	key := manualentry.IdempotencyKey("ord-1", "user-1", lines)
	body := manualentry.RawPayload(e, "user-1", "conn-1", key, now)
	if body["source"] != "MANUAL" || body["protocol"] != "MANUAL" {
		t.Fatalf("source/protocol %+v", body)
	}
	if body["enteredByUserId"] != "user-1" {
		t.Fatalf("actor %v", body["enteredByUserId"])
	}
	if body["patientRefCode"] != "P-123456" {
		t.Fatalf("ref %v", body["patientRefCode"])
	}
	rawLines, _ := body["lines"].([]map[string]any)
	if len(rawLines) != 1 || rawLines[0]["analyteCode"] != "PH" || rawLines[0]["valueRaw"] != "6.0" {
		t.Fatalf("lines %+v", rawLines)
	}
	raw, _ := body["raw"].(map[string]any)
	if raw["sha256"] == "" {
		t.Fatal("raw sha missing")
	}
	again := manualentry.IdempotencyKey("ord-1", "user-1", lines)
	if again != key {
		t.Fatal("idempotency changed")
	}
	other := manualentry.IdempotencyKey("ord-1", "user-2", lines)
	if other == key {
		t.Fatal("different staff must not share the key")
	}
}
