package print

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestFakeSpoolerTestPage(t *testing.T) {
	spool := &FakeSpooler{Printers: []string{"Adisyon"}}
	drv := &SpoolerDriver{Spool: spool, Name: "Adisyon"}
	q := NewQueue()
	payload := TestPage(80, "CP857")
	job, err := q.Submit(context.Background(), "job-1", payload, drv)
	if err != nil {
		t.Fatal(err)
	}
	if job.Status != StatusDone {
		t.Fatalf("status %s", job.Status)
	}
	if len(spool.Writes["Adisyon"]) != 1 {
		t.Fatalf("writes %#v", spool.Writes)
	}
	again, err := q.Submit(context.Background(), "job-1", []byte("second"), drv)
	if err != nil {
		t.Fatal(err)
	}
	if again.Status != StatusDone {
		t.Fatalf("status %s", again.Status)
	}
	if len(spool.Writes["Adisyon"]) != 1 {
		t.Fatal("duplicate print")
	}
	raw := string(spool.Writes["Adisyon"][0])
	if !contains(raw, "BITMAP:U+0259") {
		t.Fatalf("missing bitmap fallback for schwa: %q", raw)
	}
}

func TestTCPAndStubs(t *testing.T) {
	addr, got, stop, err := ListenTCP()
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	payload := TestPage(58, "UTF-8")
	drv := &TCPDriver{Address: addr}
	q := NewQueue()
	if _, err := q.Submit(context.Background(), "tcp-1", payload, drv); err != nil {
		t.Fatal(err)
	}
	select {
	case buf := <-got:
		if string(buf) != string(payload) {
			t.Fatalf("tcp %q", buf)
		}
		if !contains(string(buf), "əğıöüşç") {
			t.Fatalf("utf-8 letters missing %q", buf)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("tcp timeout")
	}
	for _, kind := range []string{"COM", "BLUETOOTH"} {
		_, err := q.Submit(context.Background(), kind, []byte{1}, StubDriver{Kind: kind})
		if !errors.Is(err, ErrNotImplemented) {
			t.Fatalf("%s %v", kind, err)
		}
	}
}

func TestUnknownDoesNotAutoRetry(t *testing.T) {
	spool := &FakeSpooler{}
	drv := &SpoolerDriver{Spool: spool, Name: "USB"}
	drv.MarkBroken()
	q := NewQueue()
	job, err := q.Submit(context.Background(), "mid", []byte("half"), drv)
	if !errors.Is(err, ErrUnknown) {
		t.Fatalf("err %v", err)
	}
	if job.Status != StatusUnknown {
		t.Fatalf("status %s", job.Status)
	}
	if len(spool.Writes) != 0 {
		t.Fatal("unknown job must not be recorded as a successful write")
	}
}

func contains(s, part string) bool {
	return len(s) >= len(part) && (s == part || len(part) == 0 || (len(s) > 0 && (stringIndex(s, part) >= 0)))
}

func stringIndex(s, part string) int {
	for i := 0; i+len(part) <= len(s); i++ {
		if s[i:i+len(part)] == part {
			return i
		}
	}
	return -1
}
