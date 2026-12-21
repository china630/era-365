package pay

import "testing"

func TestSplitCashAndTwoCards(t *testing.T) {
	lines := []Line{
		{Method: "CASH", Amount: 30, CashTendered: 30},
		{Method: "CARD", Amount: 50},
		{Method: "CARD", Amount: 20},
	}
	if err := Validate(100, lines, "ALL"); err != nil {
		t.Fatal(err)
	}
	if Change(lines) != 0 {
		t.Fatalf("change %v", Change(lines))
	}
	got := FiscalTenders(lines)
	if len(got) != 3 || got[0] != "nağd" || got[1] != "kart" || got[2] != "kart" {
		t.Fatalf("%v", got)
	}
}

func TestChangeOnlyFromCash(t *testing.T) {
	lines := []Line{
		{Method: "CASH", Amount: 30, CashTendered: 50},
		{Method: "CARD", Amount: 70, CashTendered: 100},
	}
	if Change(lines) != 20 {
		t.Fatalf("change %v", Change(lines))
	}
}

func TestSplitComboGuard(t *testing.T) {
	lines := []Line{{Method: "CASH", Amount: 10}, {Method: "CARD", Amount: 10}}
	if err := AllowCombo("CASH+CARD", lines); err != nil {
		t.Fatal(err)
	}
	if err := AllowCombo("CASH", lines); err == nil {
		t.Fatal("expected split_not_allowed")
	}
}
