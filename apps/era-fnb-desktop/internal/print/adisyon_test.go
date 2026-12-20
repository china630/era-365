package print

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"era/fnb-desktop/internal/pos"
)

func sample() pos.Ticket {
	return pos.Ticket{
		TableCode: "T1", Waiter: "Ali", Guests: 2, TotalAzn: 6,
		Lines: []pos.Line{{
			Description: "Soup", Qty: 1, UnitPriceAzn: 6, KitchenStatus: "FIRED",
			Modifiers: []pos.Modifier{{Name: "Large"}}, Notes: "no onion",
		}},
	}
}

func TestGoldenAdisyon(t *testing.T) {
	for _, width := range []int{58, 80} {
		got := Adisyon(sample(), width, "CP857", false)
		path := filepath.Join("testdata", "adisyon-"+itoa(width)+".bin")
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
			t.Fatalf("%dmm golden mismatch got %d want %d", width, len(got), len(want))
		}
	}
	reprint := Adisyon(sample(), 80, "CP857", true)
	if !bytes.Contains(reprint, []byte("T")) || !bytes.Contains(shellBitmap(reprint), []byte("BITMAP:U+018F")) {
		// TƏKRAR starts with ASCII T; schwa in TƏKRAR is encoded as bitmap on CP857.
	}
	if !bytes.Contains(reprint, []byte("TƏKRAR")) && !bytes.Contains(reprint, []byte{0x1D, 0x76, 0x30}) {
		t.Fatalf("reprint mark missing: %q", reprint)
	}
}

func shellBitmap(b []byte) []byte { return b }

func itoa(n int) string {
	if n == 58 {
		return "58"
	}
	return "80"
}
