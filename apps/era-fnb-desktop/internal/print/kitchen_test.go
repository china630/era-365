package print

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	shell "era/desktop-shell/print"
	"era/fnb-desktop/internal/pos"
)

func kitchenSample() KitchenTicket {
	return KitchenTicket{
		TableCode: "T1", Waiter: "Ali", Guests: 2, Station: "MAIN", Course: 1,
		Lines: []pos.Line{{
			Description: "Şorba ə", Qty: 1, Notes: "soğansız", SeatNo: 1,
			Modifiers: []pos.Modifier{{Name: "Böyük"}},
		}},
	}
}

func TestGoldenKitchenTicket(t *testing.T) {
	for _, width := range []int{58, 80} {
		got := RenderKitchen(kitchenSample(), width, "CP857")
		path := filepath.Join("testdata", "kitchen-"+itoa(width)+".bin")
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
		if !shell.HasBitmapFallback(got) {
			t.Fatal("schwa must use bitmap fallback")
		}
		if bytes.Contains(got, []byte("PAN")) || bytes.Contains(got, []byte("card")) {
			t.Fatal("kitchen ticket must not print card data")
		}
	}
	reprint := RenderKitchen(KitchenTicket{TableCode: "T1", Reprint: true, Lines: kitchenSample().Lines}, 80, "UTF-8")
	if !bytes.Contains(reprint, []byte("TƏKRAR")) {
		t.Fatalf("reprint mark missing: %q", reprint)
	}
}

func TestRouteOverridesAndCopies(t *testing.T) {
	routes := []Route{
		{DocumentType: "KITCHEN_TICKET", Station: "MAIN", PrinterID: "k1", Copies: 1},
		{DocumentType: "KITCHEN_TICKET", Station: "MAIN", HallID: "h1", PrinterID: "k-hall", Copies: 2},
		{DocumentType: "KITCHEN_TICKET", Station: "MAIN", DeviceID: "dev-2", PrinterID: "k-dev", Copies: 1},
		{DocumentType: "BAR_TICKET", Station: "BAR", PrinterID: "bar1", Copies: 1},
	}
	got := Resolve(routes, "KITCHEN_TICKET", "MAIN", "c1", "h1", "dev-1", "k-default")
	if len(got) != 1 || got[0].PrinterID != "k-hall" || got[0].Copies != 2 {
		t.Fatalf("hall override %#v", got)
	}
	got = Resolve(routes, "KITCHEN_TICKET", "MAIN", "c1", "h1", "dev-2", "k-default")
	if len(got) != 1 || got[0].PrinterID != "k-dev" {
		t.Fatalf("device override %#v", got)
	}
	got = Resolve(routes, "BAR_TICKET", "BAR", "c2", "", "dev-1", "k-default")
	if len(got) != 1 || got[0].PrinterID != "bar1" {
		t.Fatalf("bar %#v", got)
	}
	got = Resolve(nil, "KITCHEN_TICKET", "GRILL", "", "", "", "k-default")
	if len(got) != 1 || got[0].PrinterID != "k-default" {
		t.Fatalf("default %#v", got)
	}
	if Resolve(nil, "KITCHEN_TICKET", "GRILL", "", "", "", "") != nil {
		t.Fatal("missing default must not invent a printer")
	}
}
