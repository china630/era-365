package app

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"era/lab-connector/internal/core/eraapi"
)

func TestWaitingStatusForFetchErr(t *testing.T) {
	s := &ConnectorService{}
	if s.waitingStatusForFetchErr(eraapi.ErrUnauthorized) != "WAITING_SESSION" {
		t.Fatal("want session")
	}
	if s.waitingStatusForFetchErr(eraapi.ErrNetwork) != "WAITING_SESSION" {
		t.Fatal("no jwt => session wait")
	}
	if s.waitingStatusForFetchErr(errors.New("other")) != "WAITING_SESSION" {
		t.Fatal("no jwt default session")
	}
	if s.waitingStatusForFetchErr(context.Canceled) != "WAITING_SESSION" {
		t.Fatal("canceled session when no jwt")
	}
}

func TestParseCandidateOrdersItemCreatedAt(t *testing.T) {
	raw := json.RawMessage(`[{
		"id":"ord-1",
		"status":"COLLECTED",
		"patientRef":{"refCode":"P-123456"},
		"items":[{
			"id":"line-9",
			"createdAt":"2026-01-15T10:00:00Z",
			"diagnosticService":{"code":"LAB-CBC","analytes":[{"code":"WBC"}]}
		}]
	}]`)
	got := parseCandidateOrders(raw, "P-123456")
	if len(got) != 1 {
		t.Fatalf("len=%d", len(got))
	}
	if len(got[0].Items) != 1 || got[0].Items[0].ID != "line-9" {
		t.Fatalf("items %+v", got[0].Items)
	}
	want := time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)
	if !got[0].Items[0].CreatedAt.Equal(want) {
		t.Fatalf("createdAt=%v want %v", got[0].Items[0].CreatedAt, want)
	}
}
