package print

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"era/fnb-desktop/internal/pay"
)

func TestGoldenReceiptRefundAndDrawer(t *testing.T) {
	ticket := sample()
	ticket.TotalAzn = 100
	lines := []pay.Line{
		{Method: "CASH", Amount: 30, CashTendered: 40},
		{Method: "CARD", Amount: 50},
		{Method: "CARD", Amount: 20},
	}
	pin := 0
	cases := []struct {
		name string
		got  []byte
	}{
		{"receipt-80.bin", PaymentReceipt(ticket, lines, 80, "CP857", false)},
		{"receipt-58.bin", PaymentReceipt(ticket, lines, 58, "CP857", false)},
		{"refund-80.bin", RefundSlip(ticket, "CASH", 50, 80, "CP857", false)},
		{"drawer-kick.bin", DrawerKick(0)},
		{"receipt-drawer-80.bin", PaymentReceiptWithDrawer(ticket, lines, 80, "CP857", &pin)},
	}
	for _, tc := range cases {
		path := filepath.Join("testdata", tc.name)
		if os.Getenv("UPDATE_GOLDEN") == "1" {
			if err := os.MkdirAll("testdata", 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, tc.got, 0o644); err != nil {
				t.Fatal(err)
			}
		}
		want, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(tc.got, want) {
			t.Fatalf("%s golden mismatch got %d want %d", tc.name, len(tc.got), len(want))
		}
	}
	if bytes.Contains(PaymentReceipt(ticket, lines, 80, "CP857", false), []byte("FISKAL")) {
		t.Fatal("desktop must not print a fiscal receipt")
	}
}
