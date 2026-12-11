package logx

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRotate(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "diag.log")
	r, err := OpenRotating(path, 8)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.Write([]byte("12345678")); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Write([]byte("abcdef")); err != nil {
		t.Fatal(err)
	}
	if err := r.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path + ".1"); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(b) != "abcdef" {
		t.Fatalf("current %q", b)
	}
}
