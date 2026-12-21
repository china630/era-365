// Package pay checks desktop tender rules. The server stays the source of truth.
package pay

import (
	"errors"
	"strings"
)

// Line is one tender the cashier entered.
type Line struct {
	Method       string
	Amount       float64
	CashTendered float64
	RRN          string
	AuthCode     string
}

func round2(v float64) float64 {
	return float64(int(v*100+0.5)) / 100
}

// Change is cash tendered minus the cash amount. Card never produces change.
func Change(lines []Line) float64 {
	var change float64
	for _, line := range lines {
		if strings.EqualFold(line.Method, "CASH") && line.CashTendered > 0 {
			change += line.CashTendered - line.Amount
		}
	}
	if change < 0 {
		return 0
	}
	return round2(change)
}

// ComboKey is the sorted unique method set, for allowedSplitCombos.
func ComboKey(lines []Line) string {
	seen := map[string]bool{}
	var keys []string
	for _, line := range lines {
		method := strings.ToUpper(strings.TrimSpace(line.Method))
		if method == "" || seen[method] {
			continue
		}
		seen[method] = true
		keys = append(keys, method)
	}
	rank := func(method string) int {
		switch method {
		case "CASH":
			return 0
		case "CARD":
			return 1
		default:
			return 2
		}
	}
	for i := 0; i < len(keys); i++ {
		for j := i + 1; j < len(keys); j++ {
			if rank(keys[j]) < rank(keys[i]) || (rank(keys[j]) == rank(keys[i]) && keys[j] < keys[i]) {
				keys[i], keys[j] = keys[j], keys[i]
			}
		}
	}
	return strings.Join(keys, "+")
}

// AllowCombo enforces payments.allowedSplitCombos. ALL permits every mix.
func AllowCombo(allowed string, lines []Line) error {
	allowed = strings.TrimSpace(allowed)
	if allowed == "" || strings.EqualFold(allowed, "ALL") {
		return nil
	}
	key := ComboKey(lines)
	for _, part := range strings.Split(allowed, ",") {
		if strings.EqualFold(strings.TrimSpace(part), key) {
			return nil
		}
	}
	return errors.New("split_not_allowed")
}

// Validate checks amounts, cash change, and that card lines have no required RRN.
func Validate(total float64, lines []Line, allowed string) error {
	if len(lines) == 0 {
		return errors.New("no_tenders")
	}
	var paid float64
	for _, line := range lines {
		if line.Amount <= 0 {
			return errors.New("amount_required")
		}
		if strings.EqualFold(line.Method, "CASH") && line.CashTendered > 0 && line.CashTendered+0.001 < line.Amount {
			return errors.New("cash_short")
		}
		paid += line.Amount
	}
	if round2(paid)+0.001 < round2(total) {
		return errors.New("underpaid")
	}
	return AllowCombo(allowed, lines)
}

// FiscalTenders maps cash and card lines to fiscal names. Two card rows stay two card tenders.
func FiscalTenders(lines []Line) []string {
	var out []string
	for _, line := range lines {
		switch strings.ToUpper(line.Method) {
		case "CASH":
			out = append(out, "nağd")
		case "CARD":
			out = append(out, "kart")
		}
	}
	return out
}
