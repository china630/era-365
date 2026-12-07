package store_test

import (
	"context"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/store"
)

func TestCountOutboxPendingExcludesHeld(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	db, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	for _, st := range []string{"PENDING", "SENDING", "HELD", "WAITING_SESSION"} {
		if err := db.EnqueueOutboxV2(ctx, store.EnqueueArgs{
			ID: st, IdempotencyKey: "k-" + st, Status: st, PatientID: "P-1",
			Payload: map[string]string{"n": st},
		}); err != nil {
			t.Fatal(err)
		}
	}
	n, err := db.CountOutboxPending(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n != 3 {
		t.Fatalf("pending count=%d want 3 (PENDING+SENDING+WAITING_SESSION, no HELD)", n)
	}
}

func TestMarkOutboxClosedOrderIsFinal(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	db, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	if err := db.EnqueueOutboxV2(ctx, store.EnqueueArgs{
		ID: "r1", IdempotencyKey: "k-r1", Status: "SENDING", PatientID: "P-1",
		Payload: map[string]string{"n": "r1"},
	}); err != nil {
		t.Fatal(err)
	}
	if err := db.MarkOutboxClosedOrder(ctx, "r1", "PUBLISHED"); err != nil {
		t.Fatal(err)
	}
	if n, _ := db.CountOutboxPending(ctx); n != 0 {
		t.Fatalf("pending=%d want 0", n)
	}
	if n, _ := db.CountOutboxAttention(ctx); n != 0 {
		t.Fatalf("attention=%d want 0", n)
	}
	due, err := db.ClaimDueOutbox(ctx, 10)
	if err != nil || len(due) != 0 {
		t.Fatalf("closed row must not be claimed: %v %d", err, len(due))
	}
	if err := db.RetryOutbox(ctx, "r1"); err != nil {
		t.Fatal(err)
	}
	rows, err := db.ListOutbox(ctx, 10)
	if err != nil || len(rows) != 1 {
		t.Fatalf("rows=%d err=%v", len(rows), err)
	}
	r := rows[0]
	if r.Status != store.OutboxStatusClosedOrder || r.ServerState != "CLOSED" || r.ServerHeldReason != "PUBLISHED" {
		t.Fatalf("unexpected row %+v", r)
	}
	if !store.IsOutboxSent(r.Status) {
		t.Fatal("closed row counts as sent")
	}
	ok, err := db.ReplaceOutboxPayload(ctx, "r1", map[string]string{"n": "x"}, "", "")
	if err != nil || ok {
		t.Fatalf("closed row payload must stay untouched: ok=%v err=%v", ok, err)
	}
}
