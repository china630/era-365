package app

import (
	"bytes"
	"context"
	"strconv"
	"testing"

	"era/desktop-shell/print"
	fbprint "era/fnb-desktop/internal/print"
)

func openPayService(t *testing.T) (*Service, *print.FakeSpooler) {
	t.Helper()
	spool := &print.FakeSpooler{Printers: []string{"Adisyon"}}
	svc := openFloorService(t, spool)
	svc.offline = false
	svc.localPrinter = "Adisyon"
	svc.localWidth = 80
	pin := 0
	svc.policy.Printers = []PrinterView{{ID: "p1", Name: "Adisyon", WidthMm: 80, DrawerPin: &pin}}
	svc.policy.FiscalRoute = "DIRECT"
	svc.policy.Switches = map[string]string{
		"payments.bankRefFieldsEnabled": "false",
		"payments.allowedSplitCombos":   "ALL",
		"fiscal.cashlessEntryMode":      "MANUAL_TENDER",
	}
	svc.permissions = append(svc.permissions, "api:tickets.pay", "api:tickets.closed_tender_change", "api:tickets.transfer_paid_to_room", "api:tickets.card_refund", "api:tickets.payment_override", "api:tickets.room_charge")
	svc.profile = "MANAGER"
	return svc, spool
}

func openPaidCheck(t *testing.T, svc *Service) string {
	t.Helper()
	ctx := context.Background()
	id, err := svc.OpenTable(ctx, "tb1", 2)
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.AddLine(ctx, id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1); err != nil {
		t.Fatal(err)
	}
	return id
}

func TestSplitPayPrintsReceiptAndDrawer(t *testing.T) {
	svc, spool := openPayService(t)
	id := openPaidCheck(t, svc)
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	cash := 30.0
	cardA := total - 50
	if cardA < 1 {
		cash = total
	}
	lines := `[{"method":"CASH","amount":` + ftoa(cash) + `,"cashTendered":` + ftoa(cash) + `}`
	if total > cash {
		lines += `,{"method":"CARD","amount":` + ftoa(total-cash) + `}`
	}
	lines += `]`
	if _, err := svc.PayAndClose(context.Background(), id, lines); err != nil {
		t.Fatal(err)
	}
	written := spool.Writes["Adisyon"]
	if len(written) == 0 {
		t.Fatal("receipt was not printed")
	}
	last := written[len(written)-1]
	if !bytes.Contains(last, fbprint.DrawerKick(0)) {
		t.Fatal("cash payment must kick the drawer")
	}
	if bytes.Contains(last, []byte("FISKAL")) {
		t.Fatal("fiscal receipt must stay on the cash register")
	}
	closed := svc.ListClosedChecks()
	if len(closed) != 1 || len(closed[0].Payments) == 0 {
		t.Fatalf("%+v", closed)
	}
}

func TestCardRRNHiddenUnlessEnabled(t *testing.T) {
	svc, _ := openPayService(t)
	id := openPaidCheck(t, svc)
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	if _, err := svc.PayAndClose(context.Background(), id, `[{"method":"CARD","amount":`+ftoa(total)+`,"rrn":"ABC123ABC123"}]`); err != nil {
		t.Fatal(err)
	}
	if svc.ListClosedChecks()[0].Payments[0].RRN != "" {
		t.Fatal("RRN must stay empty when bank ref fields are off")
	}
}

func TestECRDirectOffersManualTender(t *testing.T) {
	svc, _ := openPayService(t)
	svc.policy.Switches["fiscal.cashlessEntryMode"] = "ECR_DIRECT"
	id := openPaidCheck(t, svc)
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	_, err := svc.PayAndClose(context.Background(), id, `[{"method":"CARD","amount":`+ftoa(total)+`}]`)
	if err == nil || err.Error() != "terminal_driver_missing" {
		t.Fatalf("got %v", err)
	}
	hint, herr := svc.PrepareCard(total)
	if hint != "manual_fallback" || herr == nil {
		t.Fatalf("%s %v", hint, herr)
	}
}

func TestRoomChargeOfflineAndSignature(t *testing.T) {
	svc, _ := openPayService(t)
	id := openPaidCheck(t, svc)
	svc.offline = true
	if err := svc.RoomCharge(context.Background(), id, "res", "201", "Guest", "png", false); err == nil || err.Error() != "offline_forbidden" {
		t.Fatalf("offline %v", err)
	}
	svc.offline = false
	if err := svc.RoomCharge(context.Background(), id, "res", "201", "Guest", "", false); err == nil || err.Error() != "signature_required" {
		t.Fatalf("signature %v", err)
	}
	if err := svc.RoomCharge(context.Background(), id, "res", "201", "Guest", "", true); err != nil {
		t.Fatal(err)
	}
}

func TestClosedCheckNeedsRightPinAndReason(t *testing.T) {
	svc, spool := openPayService(t)
	id := openPaidCheck(t, svc)
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	if _, err := svc.PayAndClose(context.Background(), id, `[{"method":"CASH","amount":`+ftoa(total)+`,"cashTendered":`+ftoa(total)+`}]`); err != nil {
		t.Fatal(err)
	}
	svc.profile = "CASHIER"
	svc.permissions = []string{"api:tickets.pay"}
	if err := svc.ChangeTender(context.Background(), id, `[{"method":"CARD","amount":1}]`, "2468", "wrong"); err == nil {
		t.Fatal("expected forbidden")
	}
	svc.profile = "MANAGER"
	svc.permissions = append(svc.permissions, "api:tickets.payment_override")
	payID := svc.ListClosedChecks()[0].Payments[0].ID
	if _, err := svc.RefundClosed(context.Background(), id, payID, "CASH", "2468", "guest left"); err != nil {
		t.Fatal(err)
	}
	if len(spool.Writes["Adisyon"]) < 2 {
		t.Fatal("refund slip missing")
	}
}

func TestNotConfiguredDoesNotBlockClose(t *testing.T) {
	svc, _ := openPayService(t)
	svc.policy.FiscalRoute = "NOT_CONFIGURED"
	id := openPaidCheck(t, svc)
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	if _, err := svc.PayAndClose(context.Background(), id, `[{"method":"CASH","amount":`+ftoa(total)+`}]`); err != nil {
		t.Fatal(err)
	}
	if svc.ListClosedChecks()[0].FiscalStatus != "NOT_CONFIGURED" {
		t.Fatal(svc.ListClosedChecks()[0].FiscalStatus)
	}
	if svc.Snapshot().ShiftFiscalNote != "NOT_CONFIGURED" {
		t.Fatal("shift report line missing")
	}
}

func TestRefundWithoutPrinterAsks(t *testing.T) {
	svc, _ := openPayService(t)
	svc.localPrinter = ""
	id := openPaidCheck(t, svc)
	svc.localPrinter = "Adisyon"
	svc.mu.Lock()
	total := svc.ticketLocked(id).TotalAzn
	svc.mu.Unlock()
	if _, err := svc.PayAndClose(context.Background(), id, `[{"method":"CARD","amount":`+ftoa(total)+`}]`); err != nil {
		t.Fatal(err)
	}
	svc.localPrinter = ""
	payID := svc.ListClosedChecks()[0].Payments[0].ID
	_, err := svc.RefundClosed(context.Background(), id, payID, "CASH", "2468", "card to cash")
	if err == nil || err.Error() != "printer_unbound" {
		t.Fatalf("got %v", err)
	}
}

func ftoa(v float64) string {
	return strconv.FormatFloat(v, 'f', 2, 64)
}
