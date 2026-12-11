package archive

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestPurge(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "old.log")
	keep := filepath.Join(dir, "new.log")
	if err := os.WriteFile(old, []byte("a"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(keep, []byte("b"), 0o600); err != nil {
		t.Fatal(err)
	}
	past := time.Now().AddDate(0, 0, -40)
	if err := os.Chtimes(old, past, past); err != nil {
		t.Fatal(err)
	}
	n, err := PurgeOlderThan(dir, 30, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("removed %d", n)
	}
	if _, err := os.Stat(keep); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(old); !os.IsNotExist(err) {
		t.Fatal("old file still present")
	}
}
