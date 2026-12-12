package capture

import (
	"crypto/rand"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/store"
)

func testCipher(t *testing.T) *store.Cipher {
	t.Helper()
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		t.Fatal(err)
	}
	c, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestUpdateMetaDoesNotWipeSize(t *testing.T) {
	dir := t.TempDir()
	ps, err := NewPacketStore(dir, testCipher(t))
	if err != nil {
		t.Fatal(err)
	}
	raw := []byte("hello-frame")
	meta := PacketMeta{ID: "pkt-size", Device: "finecare", Listener: "finecare-tcp"}
	if err := ps.Save(meta, raw); err != nil {
		t.Fatal(err)
	}
	stored, ok := ps.GetMeta("pkt-size")
	if !ok || stored.Size != len(raw) {
		t.Fatalf("saved size %+v ok=%v", stored.Size, ok)
	}
	stored.Size = 0
	stored.AckSent = true
	if err := ps.UpdateMeta(stored); err != nil {
		t.Fatal(err)
	}
	again, _ := ps.GetMeta("pkt-size")
	if again.Size != len(raw) || !again.AckSent {
		t.Fatalf("size wiped: %+v", again)
	}
}

func TestGetPacketDetailFallsBackToRawLength(t *testing.T) {
	dir := t.TempDir()
	cipher := testCipher(t)
	ps, err := NewPacketStore(dir, cipher)
	if err != nil {
		t.Fatal(err)
	}
	raw := []byte("stored-bytes")
	meta := PacketMeta{ID: "old-pkt", Device: "mindray", Encoding: "latin1"}
	if err := ps.Save(meta, raw); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "old-pkt.meta.json")
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var onDisk PacketMeta
	if err := json.Unmarshal(b, &onDisk); err != nil {
		t.Fatal(err)
	}
	onDisk.Size = 0
	rewritten, err := json.MarshalIndent(onDisk, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, rewritten, 0o600); err != nil {
		t.Fatal(err)
	}
	eng, err := NewEngine(Config{}, dir, filepath.Join(dir, "export"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	got, _, err := eng.GetPacketDetail("old-pkt")
	if err != nil {
		t.Fatal(err)
	}
	if got.Size != len(raw) {
		t.Fatalf("detail size %d want %d", got.Size, len(raw))
	}
}
