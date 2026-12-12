package app

import (
	"context"
	"crypto/rand"
	"path/filepath"
	"testing"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/labmap"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"
)

func TestUnmatchedSummaryMatchesListUnmatched(t *testing.T) {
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
	now := time.Now().UTC().Format(time.RFC3339Nano)
	if err := eng.Packets().Save(capture.PacketMeta{
		ID: "pkt-stored", Device: "finecare", Listener: "finecare-tcp",
		ReceivedAt: now, IDStatus: "bad", IDReason: "no_id", PatientRaw: "1", Complete: true,
	}, []byte("MSH|stored")); err != nil {
		t.Fatal(err)
	}
	if err := eng.Packets().Save(capture.PacketMeta{
		ID: "pkt-unknown", Device: "finecare", Listener: "finecare-tcp",
		ReceivedAt: now, IDStatus: "ok", PatientRaw: "P-000111", Complete: true,
	}, []byte("MSH|unknown")); err != nil {
		t.Fatal(err)
	}
	repo := unmatched.NewRepo(db.SQL())
	if err := repo.Upsert(context.Background(), unmatched.UpsertInput{
		ID: "pkt-stored", PacketID: "pkt-stored", Device: "finecare-tcp",
		ReceivedAt: time.Now().UTC(), PidRaw: "1", Reason: "no_id",
	}); err != nil {
		t.Fatal(err)
	}
	sqlSum, err := repo.Summary(context.Background(), unmatched.Policy{HighlightHours: 24})
	if err != nil {
		t.Fatal(err)
	}
	if sqlSum.Open != 1 {
		t.Fatalf("sql open %d", sqlSum.Open)
	}
	rs := capture.NewResultsStore(filepath.Join(dir, "results"), labmap.New(""))
	if err := rs.Save("pkt-unknown", []capture.ResultLine{
		{PacketID: "pkt-unknown", UnknownTest: true, IDStatus: "ok", RawName: "Total IgE", PatientRaw: "P-000111", ReceivedAt: now},
		{PacketID: "pkt-unknown", ERACode: "TSH", IDStatus: "ok", ReceivedAt: now},
		{PacketID: "pkt-unknown", ERACode: "FT3", IDStatus: "ok", ReceivedAt: now},
		{PacketID: "pkt-unknown", ERACode: "FT4", IDStatus: "ok", ReceivedAt: now},
		{PacketID: "pkt-unknown", ERACode: "TT3", IDStatus: "ok", ReceivedAt: now},
		{PacketID: "pkt-unknown", ERACode: "TT4", IDStatus: "ok", ReceivedAt: now},
	}); err != nil {
		t.Fatal(err)
	}
	s := &ConnectorService{dataRoot: dir, exeDir: dir, db: db, engine: eng, results: rs}
	page := s.ListUnmatched()
	sum := s.UnmatchedSummary()
	if sum.Open != page.Total || sum.Open != len(page.Items) {
		t.Fatalf("summary open %d list %d items %d", sum.Open, page.Total, len(page.Items))
	}
	if sum.Open != sqlSum.Open+1 {
		t.Fatalf("summary %d want sql %d plus the unknown_test row", sum.Open, sqlSum.Open)
	}
	var sawUnknown bool
	for _, row := range page.Items {
		if row.Reason == "unknown_test" && row.PacketID == "pkt-unknown" {
			sawUnknown = true
			if row.SentCount != 5 || row.RemainingCount != 1 {
				t.Fatalf("counts sent %d remaining %d", row.SentCount, row.RemainingCount)
			}
		}
	}
	if !sawUnknown {
		t.Fatal("unknown_test row missing from ListUnmatched")
	}
}
