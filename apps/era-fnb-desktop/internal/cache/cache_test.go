package cache

import (
	"path/filepath"
	"testing"
	"time"
)

func TestPutGetEmpty(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "c.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	_, _, ok, err := s.Get("printers")
	if err != nil || ok {
		t.Fatalf("empty ok=%v err=%v", ok, err)
	}
	now := time.Date(2026, 12, 11, 10, 0, 0, 0, time.UTC)
	if err := s.Put("policy", `{"printers":[]}`, now); err != nil {
		t.Fatal(err)
	}
	val, at, ok, err := s.Get("policy")
	if err != nil || !ok || val != `{"printers":[]}` || at == "" {
		t.Fatalf("%s %s %v %v", val, at, ok, err)
	}
}
