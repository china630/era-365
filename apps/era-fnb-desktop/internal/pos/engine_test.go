package pos

import (
	"testing"
	"time"
)

func sampleCatalog() Catalog {
	raw := `{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":4,"posX":0,"posY":0}],"categories":[{"id":"c1","name":"Food","items":[{"id":"i1","name":"Soup","plu":"S1","priceAzn":5,"modifierGroups":[{"id":"g1","name":"Size","minSelect":1,"maxSelect":1,"required":true,"modifiers":[{"id":"m1","name":"Large","priceDeltaAzn":1}]}]}]}]}`
	cat, _, err := LoadCatalog(raw)
	if err != nil {
		panic(err)
	}
	return cat
}

func TestRequiredModifierAndOfflineOrder(t *testing.T) {
	cat := sampleCatalog()
	_, floor, err := LoadCatalog(`{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":4}],"categories":[]}`)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	if _, err := OpenTicket(&floor, "t1", "tb1", "Ali", 2, now, true); err != nil {
		t.Fatal(err)
	}
	if floor.Tables[0].Status != "OFFLINE_BLOCK" {
		t.Fatalf("status %s", floor.Tables[0].Status)
	}
	if _, err := AddLine(&floor, cat, "t1", "l1", "S1", 1, nil, nil, "", 1, 1); err == nil {
		t.Fatal("required modifier must block")
	}
	if _, err := AddLine(&floor, cat, "t1", "l1", "S1", 1, nil, []Modifier{{ModifierID: "m1", Name: "Large", PriceDeltaAzn: 1, Qty: 1}}, "no onion", 1, 1); err != nil {
		t.Fatal(err)
	}
	if floor.Tickets[0].TotalAzn != 6 {
		t.Fatalf("total %v", floor.Tickets[0].TotalAzn)
	}
	if _, err := Fire(&floor, "t1", 1); err != nil {
		t.Fatal(err)
	}
	if _, err := VoidLine(&floor, "t1", "l1", "", true); err == nil || err.Error() != "void_reason_required" {
		t.Fatalf("void %v", err)
	}
	if _, err := VoidLine(&floor, "t1", "l1", "wrong dish", false); err == nil || err.Error() != "void_forbidden" {
		t.Fatalf("right %v", err)
	}
	if _, err := Discount(&floor, "t1", 10, false); err == nil {
		t.Fatal("discount right")
	}
}

func TestFireCourseZeroSkipsHoldButSendsOthers(t *testing.T) {
	cat := sampleCatalog()
	_, floor, _ := LoadCatalog(`{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":2}],"categories":[]}`)
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	_, _ = OpenTicket(&floor, "t1", "tb1", "Ali", 1, now, false)
	_, _ = AddLine(&floor, cat, "t1", "hold", "S1", 1, nil, []Modifier{{ModifierID: "m1", Name: "Large", PriceDeltaAzn: 1, Qty: 1}}, "", 0, 0)
	_, err := AddLine(&floor, cat, "t1", "send", "S1", 1, nil, []Modifier{{ModifierID: "m1", Name: "Large", PriceDeltaAzn: 1, Qty: 1}}, "", 1, 1)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Fire(&floor, "t1", 0); err != nil {
		t.Fatal(err)
	}
	if floor.Tickets[0].Lines[0].KitchenStatus != "NEW" {
		t.Fatalf("hold status %s", floor.Tickets[0].Lines[0].KitchenStatus)
	}
	if floor.Tickets[0].Lines[1].KitchenStatus != "FIRED" {
		t.Fatalf("send status %s", floor.Tickets[0].Lines[1].KitchenStatus)
	}
}

func TestHoldCourseIsNotFired(t *testing.T) {
	cat := sampleCatalog()
	_, floor, _ := LoadCatalog(`{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":2}],"categories":[]}`)
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	_, _ = OpenTicket(&floor, "t1", "tb1", "Ali", 1, now, false)
	_, err := AddLine(&floor, cat, "t1", "l1", "S1", 1, nil, []Modifier{{ModifierID: "m1", Name: "Large", PriceDeltaAzn: 1, Qty: 1}}, "", 0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Fire(&floor, "t1", 0); err == nil {
		t.Fatal("held course must stay")
	}
}
