package update_test

import (
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/update"
)

func TestVerifyWithKeyHappyAndBadSig(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	path := filepath.Join(dir, "x.exe")
	payload := []byte("fake-binary-v046")
	if err := os.WriteFile(path, payload, 0o600); err != nil {
		t.Fatal(err)
	}
	sum, _, err := update.FileSHA256(path)
	if err != nil {
		t.Fatal(err)
	}
	version := "0.4.6"
	msg := []byte(sum + "|" + version)
	sigB64 := base64.StdEncoding.EncodeToString(ed25519.Sign(priv, msg))
	if err := update.VerifyWithKey(pub, sum, version, sigB64); err != nil {
		t.Fatal(err)
	}
	if err := update.VerifyWithKey(pub, sum, version, base64.StdEncoding.EncodeToString([]byte("nope"))); err == nil {
		t.Fatal("expected bad signature")
	}
	if err := update.VerifyWithKey(pub, sum+"ab", version, sigB64); err == nil {
		t.Fatal("expected sha mismatch vs signature")
	}
}

func TestVerifyFileRejectsBadSignatureAgainstEmbeddedKey(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "x.exe")
	if err := os.WriteFile(path, []byte("payload"), 0o600); err != nil {
		t.Fatal(err)
	}
	sum, size, err := update.FileSHA256(path)
	if err != nil {
		t.Fatal(err)
	}
	err = update.VerifyFile(path, sum, size, "0.4.6", base64.StdEncoding.EncodeToString([]byte("short")))
	if err == nil {
		t.Fatal("expected verify failure")
	}
}

func TestEmbeddedPublicKeyMatchesDocsTestdata(t *testing.T) {
	block, _ := pem.Decode(update.PublicKeyPEM())
	if block == nil {
		t.Fatal("invalid embedded pem")
	}
	pubAny, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := pubAny.(ed25519.PublicKey); !ok {
		t.Fatal("not ed25519")
	}
	got := sha256.Sum256(update.PublicKeyPEM())
	wantPath := filepath.Join("..", "..", "..", "..", "..", "docs", "testdata", "lis-update-ed25519-public.pem")
	wantBytes, err := os.ReadFile(wantPath)
	if err != nil {
		t.Fatal(err)
	}
	want := sha256.Sum256(wantBytes)
	if got != want {
		t.Fatalf("embedded pem sha256=%x want %x", got, want)
	}
	wantHex := "57a06cabac53e5682603a2a7aceb769ba6f3a13af1060fd793a114b69a90ae2a"
	if hex.EncodeToString(got[:]) != wantHex {
		t.Fatalf("sha=%s want %s", hex.EncodeToString(got[:]), wantHex)
	}
}
