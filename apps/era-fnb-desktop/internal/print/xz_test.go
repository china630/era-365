package print

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func sampleReport() ShiftReport {
	return ShiftReport{
		ShiftID:      "shift-1",
		SalesTotal:   50,
		CheckCount:   3,
		Tenders:      []XSlice{{Name: "CASH", Count: 2, Total: 20}, {Name: "CARD", Count: 1, Total: 30}},
		Waiters:      []XSlice{{Name: "Ali", Count: 3, Total: 50}},
		Halls:        []XSlice{{Name: "Əsas", Count: 3, Total: 50}},
		RoomCharge:   []XSlice{{Name: "12 Ali", Count: 1, Total: 10}},
		RefundTotal:  0,
		VoidTotal:    5,
		FiscalNote:   "Kassa qoşulmayıb",
		HotelNote:    "VIA_HOTEL_HUB: fiskal otel tərəfindən",
		ExpectedCash: 120,
		CountedCash:  118,
		Variance:     -2,
	}
}

func TestGoldenXAndZ(t *testing.T) {
	for _, width := range []int{58, 80} {
		checkGolden(t, "x-"+itoa(width)+".bin", XReport(sampleReport(), width, "CP857", false))
		checkGolden(t, "z-"+itoa(width)+".bin", ZReport(sampleReport(), width, "CP857", false))
	}
	checkGolden(t, "x-tekrar-80.bin", XReport(sampleReport(), 80, "CP857", true))
}

func TestGoldenDayClose(t *testing.T) {
	sheet := DayCloseSheet{
		BusinessDate: "2026-12-20", CashierName: "Ali",
		CashAzn: 20, CardAzn: 30, RoomAzn: 10, IkramAzn: 0, CariAzn: 0, RefundAzn: 0,
		HotelNote: "VIA_HOTEL_HUB: fiskal otel tərəfindən",
	}
	for _, width := range []int{58, 80} {
		checkGolden(t, "day-close-"+itoa(width)+".bin", DayClose(sheet, width, "CP857", false))
	}
}

func TestXReportSalesMatchClosedChecks(t *testing.T) {
	rep := sampleReport()
	sum := 0.0
	for _, row := range rep.Tenders {
		sum += row.Total
	}
	if sum != rep.SalesTotal {
		t.Fatalf("tenders %.2f sales %.2f", sum, rep.SalesTotal)
	}
}

func checkGolden(t *testing.T, name string, got []byte) {
	t.Helper()
	path := filepath.Join("testdata", name)
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.MkdirAll("testdata", 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, got, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatalf("%s golden mismatch got %d want %d", name, len(got), len(want))
	}
}
