package outbox

import (
	"path/filepath"
	"testing"
	"time"
)

func TestOrderIdempotencyRestartBackoff(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "q.db")
	q, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 11, 9, 0, 0, 0, time.UTC)
	if _, err := q.Enqueue("a", "ping", "{}", now); err != nil {
		t.Fatal(err)
	}
	if _, err := q.Enqueue("b", "ping", "{}", now.Add(time.Millisecond)); err != nil {
		t.Fatal(err)
	}
	again, err := q.Enqueue("a", "ping", "{\"x\":1}", now)
	if err != nil {
		t.Fatal(err)
	}
	if again.Payload != "{}" {
		t.Fatalf("idempotent payload changed: %s", again.Payload)
	}
	pending, err := q.Pending(now.Add(2 * time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 2 || pending[0].ClientOpID != "a" || pending[1].ClientOpID != "b" {
		t.Fatalf("order %+v", pending)
	}
	due := now.Add(time.Second)
	if err := q.MarkRetry("a", "network", due); err != nil {
		t.Fatal(err)
	}
	ready, err := q.Pending(due)
	if err != nil {
		t.Fatal(err)
	}
	if len(ready) != 1 || ready[0].ClientOpID != "b" {
		t.Fatalf("backoff still ready: %+v", ready)
	}
	later, err := q.Pending(now.Add(2 * time.Second))
	if err != nil {
		t.Fatal(err)
	}
	if len(later) != 2 {
		t.Fatalf("after backoff %+v", later)
	}
	if err := q.Close(); err != nil {
		t.Fatal(err)
	}
	q2, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer q2.Close()
	n, err := q2.CountPending()
	if err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Fatalf("restart lost rows: %d", n)
	}
	if err := q2.RetryAll(now); err != nil {
		t.Fatal(err)
	}
	if err := q2.MarkDone("a"); err != nil {
		t.Fatal(err)
	}
	n, err = q2.CountPending()
	if err != nil || n != 1 {
		t.Fatalf("pending %d %v", n, err)
	}
}
