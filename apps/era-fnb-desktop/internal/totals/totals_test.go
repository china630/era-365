package totals

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestSharedFixtures(t *testing.T) {
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("caller")
	}
	dir := filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", "..", "..", "packages", "era-contracts", "fixtures", "fnb-totals"))
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, entry := range entries {
		if filepath.Ext(entry.Name()) != ".json" {
			continue
		}
		n++
		raw, err := os.ReadFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			t.Fatal(err)
		}
		var fixture struct {
			DiscountPercent float64 `json:"discountPercent"`
			Lines           []Line  `json:"lines"`
			SubtotalAzn     float64 `json:"subtotalAzn"`
			TotalAzn        float64 `json:"totalAzn"`
		}
		if err := json.Unmarshal(raw, &fixture); err != nil {
			t.Fatal(err)
		}
		got := Compute(fixture.Lines, fixture.DiscountPercent)
		if got.SubtotalAzn != fixture.SubtotalAzn || got.TotalAzn != fixture.TotalAzn {
			t.Fatalf("%s got %+v want subtotal %v total %v", entry.Name(), got, fixture.SubtotalAzn, fixture.TotalAzn)
		}
	}
	if n < 5 {
		t.Fatalf("fixtures %d", n)
	}
}
