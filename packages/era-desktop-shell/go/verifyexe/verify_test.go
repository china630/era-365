package verifyexe

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestVerifyUsesExpectedVersion(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "main.go")
	body := "package main\nvar Version = \"0.1.0\"\nvar icon = \"ICON\"\nfunc main() { println(Version, icon) }\n"
	if err := os.WriteFile(src, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	exe := filepath.Join(dir, "tiny.exe")
	cmd := exec.Command("go", "build", "-o", exe, "-ldflags", "-H windowsgui", src)
	cmd.Env = append(os.Environ(), "GOOS=windows", "GOARCH=amd64", "CGO_ENABLED=0")
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("build: %v\n%s", err, out)
	}
	if _, err := Verify(exe, "9.9.9"); err == nil {
		t.Fatal("wrong version must fail")
	}
	info, err := Verify(exe, "0.1.0")
	if err != nil {
		t.Fatal(err)
	}
	if info.Version != "0.1.0" || info.Subsystem != "GUI" {
		t.Fatalf("%+v", info)
	}
}

func TestEmptyVersion(t *testing.T) {
	if _, err := Verify("missing.exe", ""); err == nil {
		t.Fatal("expected error")
	}
}
