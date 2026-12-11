package paths

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolvePortable(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "portable.flag"), []byte("1\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	l, err := Resolve(dir, "ERADesktop")
	if err != nil {
		t.Fatal(err)
	}
	if !l.Portable {
		t.Fatal("expected portable")
	}
	if l.Root != dir {
		t.Fatalf("root %s", l.Root)
	}
	if _, err := os.Stat(l.Data); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(l.Logs); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(l.Archive); err != nil {
		t.Fatal(err)
	}
	if filepath.Base(l.Settings) != "settings.yaml" {
		t.Fatalf("settings %s", l.Settings)
	}
}

func TestResolveUserDir(t *testing.T) {
	dir := t.TempDir()
	l, err := Resolve(dir, "ERADesktopTest")
	if err != nil {
		t.Fatal(err)
	}
	if l.Portable {
		t.Fatal("flag missing, not portable")
	}
	if filepath.Base(l.Root) != "ERADesktopTest" {
		t.Fatalf("root %s", l.Root)
	}
}
