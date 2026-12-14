package capture_test

import (
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestListUnmatchedSkipsControlPackets(t *testing.T) {
	metas := []capture.PacketMeta{
		{ID: "c1", ReceivedAt: "2026-12-03T08:00:00Z", Device: "mythic", IDReason: capture.ReasonControl, Kind: "connect"},
		{ID: "p1", ReceivedAt: "2026-12-03T09:00:00Z", Device: "mythic", IDStatus: "absent", IDReason: "no_id", PatientRaw: ""},
	}
	page := capture.ListUnmatched(nil, metas)
	if len(page.Items) != 1 || page.Items[0].PacketID != "p1" {
		t.Fatalf("%+v", page.Items)
	}
}

func TestListUnmatchedKeepsFullyUnrecognisedPatient(t *testing.T) {
	lines := []capture.ResultLine{
		{PacketID: "only-unknown", UnknownTest: true, IDStatus: "ok", RawName: "GRA", PatientRaw: "P-000111", ReceivedAt: "2026-12-07T08:00:00Z"},
		{PacketID: "only-unknown", UnknownTest: true, IDStatus: "ok", RawName: "PCT", PatientRaw: "P-000111", ReceivedAt: "2026-12-07T08:00:00Z"},
	}
	metas := []capture.PacketMeta{{
		ID: "only-unknown", ReceivedAt: "2026-12-07T08:00:00Z", Device: "mythic", Listener: "mythic-18-tcp",
		IDStatus: "ok", PatientRaw: "P-000111", Notes: capture.OperatorNotes{SampleID: "002767"},
	}}
	page := capture.ListUnmatched(lines, metas)
	if len(page.Items) != 1 {
		t.Fatalf("want the unrecognised sample on Uyğunsuz, got %+v", page.Items)
	}
	row := page.Items[0]
	if row.Reason != "unknown_test" || row.SampleKey != "002767" || row.RawName != "GRA,PCT" && row.RawName != "PCT,GRA" {
		t.Fatalf("%+v", row)
	}
}

func TestSampleKeyPrefersNoteThenSampleRef(t *testing.T) {
	note := capture.PacketMeta{Notes: capture.OperatorNotes{SampleID: "002767"}, SampleRef: "SID-9"}
	if note.SampleKey() != "002767" {
		t.Fatalf("note %q", note.SampleKey())
	}
	ref := capture.PacketMeta{SampleRef: "SID-9"}
	if ref.SampleKey() != "SID-9" {
		t.Fatalf("ref %q", ref.SampleKey())
	}
	lines := []capture.ResultLine{
		{PacketID: "sid", UnknownTest: true, IDStatus: "ok", RawName: "GRA", PatientRaw: "P-000111", SampleRef: "SID-9", ReceivedAt: "2026-12-07T08:00:00Z"},
	}
	metas := []capture.PacketMeta{{
		ID: "sid", ReceivedAt: "2026-12-07T08:00:00Z", Device: "mythic", IDStatus: "ok", PatientRaw: "P-000111", SampleRef: "SID-9",
	}}
	page := capture.ListUnmatched(lines, metas)
	if len(page.Items) != 1 || page.Items[0].SampleKey != "SID-9" {
		t.Fatalf("%+v", page.Items)
	}
}

func TestListUnmatchedSurfacesCRCBadEvenWhenIDOk(t *testing.T) {
	metas := []capture.PacketMeta{
		{ID: "ok1", ReceivedAt: "2026-12-03T10:00:00Z", Device: "mythic", IDStatus: "ok", PatientRaw: "002615"},
		{ID: "bad1", ReceivedAt: "2026-12-03T10:01:00Z", Device: "mythic", Listener: "mythic-1", IDStatus: "ok", PatientRaw: "002616", CRC: "crc_bad"},
	}
	page := capture.ListUnmatched(nil, metas)
	if len(page.Items) != 1 {
		t.Fatalf("want 1 row got %+v", page.Items)
	}
	if page.Items[0].PacketID != "bad1" || page.Items[0].Reason != "crc_bad" || page.Items[0].Device != "mythic-1" {
		t.Fatalf("%+v", page.Items[0])
	}
}
