package outbox

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"

	"era/lab-connector/internal/core/store"
)

func TestWorkerMarksClosedOrderAndNeverResends(t *testing.T) {
	var hits int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"accepted":0,"duplicates":1,"ids":["raw1"],"results":[` +
			`{"id":"raw1","distState":"STORED","status":"CLOSED","orderClosed":true,"orderStatus":"PUBLISHED"}]}`))
	}))
	defer srv.Close()

	db, err := store.Open(filepath.Join(t.TempDir(), "c.db"), make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	if err := db.EnqueueOutboxV2(ctx, store.EnqueueArgs{
		ID: "row1", IdempotencyKey: "k1", Channel: "machine", PatientID: "P-002729",
		Payload: map[string]any{"schema": "raw-results", "lines": []map[string]any{{"valueRaw": "5.1"}}},
	}); err != nil {
		t.Fatal(err)
	}
	w := NewWorker(db, SenderDeps{
		MachineTok:      func() (string, string) { return "tok", srv.URL },
		APIBase:         func() string { return srv.URL },
		ConnectorActive: func() bool { return true },
	})
	w.tick(ctx)
	w.tick(ctx)
	w.tick(ctx)
	if got := atomic.LoadInt32(&hits); got != 1 {
		t.Fatalf("server hit %d times, want 1 (closed row must not be resent)", got)
	}
	rows, err := db.ListOutbox(ctx, 10)
	if err != nil || len(rows) != 1 {
		t.Fatalf("rows=%d err=%v", len(rows), err)
	}
	if rows[0].Status != store.OutboxStatusClosedOrder || rows[0].ServerHeldReason != "PUBLISHED" {
		t.Fatalf("unexpected row %+v", rows[0])
	}
}
