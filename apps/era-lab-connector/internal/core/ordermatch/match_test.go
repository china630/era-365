package ordermatch_test

import (
	"testing"
	"time"

	"era/lab-connector/internal/core/ordermatch"
)

func TestMatchOneCandidate(t *testing.T) {
	now := time.Now()
	d := ordermatch.MatchPatientID("002683", []ordermatch.CandidateOrder{{
		ID: "o1", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: now, Analytes: []string{"WBC", "RBC"},
	}}, []string{"WBC"})
	if d.Reason != "ok" || d.OrderID != "o1" {
		t.Fatalf("%+v", d)
	}
}

func TestMatchNone(t *testing.T) {
	d := ordermatch.MatchPatientID("002683", nil, []string{"WBC"})
	if d.Reason != "no_order" {
		t.Fatal(d.Reason)
	}
}

func TestMatchOrderedOnly(t *testing.T) {
	d := ordermatch.MatchPatientID("P-002683", []ordermatch.CandidateOrder{{
		ID: "o1", RefCode: "P-002683", Status: "ORDERED", Analytes: []string{"WBC"},
	}}, []string{"WBC"})
	if d.Reason != "not_collected" {
		t.Fatal(d.Reason)
	}
}

func TestMatchAmbiguous(t *testing.T) {
	ts := time.Unix(1700000000, 0).UTC()
	d := ordermatch.MatchPatientID("002683", []ordermatch.CandidateOrder{
		{ID: "a", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: ts, Analytes: []string{"WBC"}},
		{ID: "b", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: ts, Analytes: []string{"WBC"}},
	}, []string{"WBC"})
	if d.Reason != "ambiguous_order" {
		t.Fatal(d.Reason)
	}
}
