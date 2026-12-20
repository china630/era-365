// Package totals computes ticket amounts the same way as the POS server.
package totals

import "math"

// Line is one check row. Modifier deltas are already inside UnitPriceAzn.
type Line struct {
	Qty           int     `json:"qty"`
	UnitPriceAzn  float64 `json:"unitPriceAzn"`
	KitchenStatus string  `json:"kitchenStatus"`
	LineOp        string  `json:"lineOp"`
}

// Result is the qəpik-rounded ticket total.
type Result struct {
	SubtotalAzn float64 `json:"subtotalAzn"`
	TotalAzn    float64 `json:"totalAzn"`
}

func billable(line Line) bool {
	if line.KitchenStatus == "VOID" {
		return false
	}
	op := line.LineOp
	if op == "" {
		op = "NONE"
	}
	return op == "NONE"
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

// Compute matches era-fnb-pos recalculateTicketTotals.
func Compute(lines []Line, discountPercent float64) Result {
	subtotal := 0.0
	for _, line := range lines {
		if !billable(line) {
			continue
		}
		subtotal += float64(line.Qty) * line.UnitPriceAzn
	}
	pct := discountPercent
	if pct < 0 {
		pct = 0
	}
	if pct > 100 {
		pct = 100
	}
	subtotal = round2(subtotal)
	return Result{SubtotalAzn: subtotal, TotalAzn: round2(subtotal * (1 - pct/100))}
}
