package relink_test

import (
	"encoding/json"
	"testing"

	"era/lab-connector/internal/core/relink"
)

func TestRewriteKeepsRawAndRecordsOldID(t *testing.T) {
	in := []byte(`{"schema":"raw-results","source":"INSTRUMENT","patientRefCode":"P-111111","patientIdRaw":"P-111111","labOrderId":"old","lines":[{"valueRaw":"5"}],"raw":{"sha256":"abc","protocol":"HL7"}}`)
	out, old, err := relink.RewritePayload(in, "P-222222", "ord-new")
	if err != nil {
		t.Fatal(err)
	}
	if old != "P-111111" {
		t.Fatalf("old %s", old)
	}
	var body map[string]any
	if err := json.Unmarshal(out, &body); err != nil {
		t.Fatal(err)
	}
	if body["patientRefCode"] != "P-222222" || body["labOrderId"] != "ord-new" {
		t.Fatalf("body %+v", body)
	}
	if body["relinkFrom"] != "P-111111" {
		t.Fatalf("relinkFrom %v", body["relinkFrom"])
	}
	raw, _ := body["raw"].(map[string]any)
	if raw["sha256"] != "abc" || raw["protocol"] != "HL7" {
		t.Fatalf("raw changed %+v", raw)
	}
	lines, _ := body["lines"].([]any)
	if len(lines) != 1 {
		t.Fatal("lines dropped")
	}
	if relink.PayloadSHA(out) != "abc" {
		t.Fatal("sha helper")
	}
}

func TestReasonRequired(t *testing.T) {
	if relink.RequireReason("no") == nil {
		t.Fatal("short reason")
	}
	if err := relink.RequireReason("wrong patient"); err != nil {
		t.Fatal(err)
	}
}
