package app

import (
	"context"
	"crypto/rand"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"
)

func TestAssignIDKeepsManualIDWhenServerOrdersFail(t *testing.T) {
	patientid.SetMinSignificant(3)
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	db, err := store.Open(filepath.Join(dir, "connector.db"), key)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	eng, err := capture.NewEngine(capture.Config{}, filepath.Join(dir, "packets"), filepath.Join(dir, "export"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	raw := []byte("MSH|^~\\&|Finecare|FS||^^|20261207120000||ORU^R01|1|P|2.4\rOBR|1||1\r")
	meta := capture.PacketMeta{
		ID: "pkt-keep", Device: "finecare", Listener: "finecare-tcp",
		ReceivedAt: time.Now().UTC().Format(time.RFC3339Nano),
		IDStatus:   "bad", PatientRaw: "1", Complete: true,
	}
	if err := eng.Packets().Save(meta, raw); err != nil {
		t.Fatal(err)
	}
	s := &ConnectorService{dataRoot: dir, exeDir: dir, db: db, engine: eng}
	res := s.AssignID("pkt-keep", "2721")
	if res.OK {
		t.Fatalf("expected server/order failure, got %+v", res)
	}
	stored, err := unmatched.NewRepo(db.SQL()).Get(context.Background(), "pkt-keep")
	if err != nil {
		t.Fatal(err)
	}
	if stored.PidCurrent != "002721" {
		t.Fatalf("manual id overwritten or missing: %s", stored.PidCurrent)
	}
	page := s.ListUnmatched()
	for _, row := range page.Items {
		if row.PacketID == "pkt-keep" && row.PatientRaw != "P-002721" {
			t.Fatalf("list showed %q", row.PatientRaw)
		}
	}
}

func TestAssignIDPacketOutboxAndMissing(t *testing.T) {
	patientid.SetMinSignificant(3)
	dir := t.TempDir()
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	db, err := store.Open(filepath.Join(dir, "connector.db"), key)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	page := []byte(`{"data":[{"id":"ord-1","status":"COLLECTED","patientRef":{"refCode":"P-002721"},"items":[{"id":"li-1","diagnosticService":{"code":"LAB-PSA"}}]}]}`)
	if err := db.CacheLabOrdersPage(context.Background(), page); err != nil {
		t.Fatal(err)
	}
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	eng, err := capture.NewEngine(capture.Config{}, filepath.Join(dir, "packets"), filepath.Join(dir, "export"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	raw := []byte("MSH|^~\\&|QIAnalyzer|FS114||^^|20261207104658||ORU^R01|1041|P|2.4\rOBR|1|F20918308|1\rOBX|1|NM|PSA|PSA|1.9|ng/mL||||F\r")
	meta := capture.PacketMeta{
		ID: "pkt-bad", Device: "finecare", Listener: "finecare-tcp",
		ReceivedAt: time.Now().UTC().Format(time.RFC3339Nano),
		IDStatus:   "bad", IDReason: "bad_format", PatientRaw: "1", Complete: true, Protocol: "hl7",
	}
	if err := eng.Packets().Save(meta, raw); err != nil {
		t.Fatal(err)
	}
	if err := db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: "ob-held", IdempotencyKey: "ob-held-key", Channel: "held",
		DeviceID: "finecare", PatientID: "2", Status: "HELD", HeldReason: "no_id",
		Payload: map[string]any{"device": "finecare", "reason": "no_id", "packetId": "ob-held"},
	}); err != nil {
		t.Fatal(err)
	}

	s := &ConnectorService{dataRoot: dir, exeDir: dir, db: db, engine: eng}
	pkt := s.AssignID("pkt-bad", "2721")
	if !pkt.OK || pkt.Code != "sent" {
		t.Fatalf("packet assign %+v", pkt)
	}
	if strings.Contains(strings.ToLower(pkt.Message), "sql") || strings.Contains(pkt.Message, "no rows") {
		t.Fatalf("leaked driver text %q", pkt.Message)
	}
	stored, err := unmatched.NewRepo(db.SQL()).Get(context.Background(), "pkt-bad")
	if err != nil {
		t.Fatal(err)
	}
	if stored.PidCurrent != "002721" {
		t.Fatalf("pid %s", stored.PidCurrent)
	}
	updated, ok := eng.Packets().GetMeta("pkt-bad")
	if !ok || updated.IDStatus != "ok" || updated.PatientIDCanon != "002721" {
		t.Fatalf("packet meta %+v ok=%v", updated, ok)
	}

	ob := s.AssignID("ob-held", "2721")
	if !ob.OK || ob.Code != "sent" {
		t.Fatalf("outbox assign %+v", ob)
	}
	held, err := db.ListOutboxByStatus(context.Background(), "HELD", 20)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range held {
		if row.ID == "ob-held" {
			t.Fatal("held row still listed after assign")
		}
	}

	missing := s.AssignID("no-such-row", "2721")
	if missing.OK || missing.Code != "not_found" {
		t.Fatalf("missing %+v", missing)
	}
	if strings.Contains(strings.ToLower(missing.Message), "sql") || strings.Contains(missing.Message, "no rows") {
		t.Fatalf("unfriendly %q", missing.Message)
	}
}
