package app

import (
	"context"
	"testing"
	"time"

	"era/desktop-shell/print"
)

func kitchenPolicy(svc *Service, host string, port int) {
	svc.policy.Printers = []PrinterView{
		{ID: "usb1", Name: "Adisyon", Kind: "USB", WidthMm: 80, CodePage: "CP857", Status: "ready"},
		{ID: "kit1", Name: "Kitchen", Kind: "NETWORK", WidthMm: 80, CodePage: "CP857", Host: host, Port: port, Status: "ready"},
	}
	svc.policy.DefaultKitchenPrinterID = "kit1"
	svc.policy.KitchenRoutes = []fbRoute{
		{DocumentType: "KITCHEN_TICKET", Station: "MAIN", PrinterID: "kit1", Copies: 1},
	}
	svc.localPrinter = "Adisyon"
}

func TestPilotThreeTerminalsPrintKitchenOverTCP(t *testing.T) {
	addr, got, stop, err := print.ListenTCPN(3)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addr)
	for i := 0; i < 3; i++ {
		svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
		kitchenPolicy(svc, host, port)
		id, err := svc.OpenTable(context.Background(), "tb1", 2)
		if err != nil {
			t.Fatal(err)
		}
		if err := svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "ə", 1, 1); err != nil {
			t.Fatal(err)
		}
		if err := svc.FireCourse(context.Background(), id, 1); err != nil {
			t.Fatal(err)
		}
	}
	for i := 0; i < 3; i++ {
		select {
		case buf := <-got:
			if len(buf) == 0 {
				t.Fatal("empty kitchen ticket")
			}
		case <-time.After(3 * time.Second):
			t.Fatal("kitchen tcp timeout")
		}
	}
}

func TestKitchenDownKeepsTicketAndRelayFallback(t *testing.T) {
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	svc.policy.PrintRelayDeviceID = "relay-1"
	id, err := svc.OpenTable(context.Background(), "tb1", 2)
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1); err != nil {
		t.Fatal(err)
	}
	if err := svc.FireCourse(context.Background(), id, 1); err != nil {
		t.Fatal(err)
	}
	if svc.Snapshot().KitchenAlert == "" {
		t.Fatal("kitchen down must raise an alert")
	}
	jobs := svc.ListPrintJobs()
	found := false
	for _, job := range jobs {
		if job.DocumentType == "KITCHEN_TICKET" && job.Status == "ERROR" {
			found = true
		}
	}
	if !found {
		t.Fatalf("ticket must stay in the queue: %#v", jobs)
	}
	pending, _ := svc.out.Pending(time.Now())
	relayed := false
	for _, item := range pending {
		if item.Kind == "print.relay" {
			relayed = true
		}
	}
	if !relayed && len(svc.PendingRelay()) == 0 {
		t.Fatal("relay fallback must keep the kitchen ticket")
	}
	if err := svc.SendPrintJobToKds(jobs[len(jobs)-1].ClientPrintJobID); err != nil {
		t.Fatal(err)
	}
}

func TestKitchenIdempotentAndReprintMark(t *testing.T) {
	addr, got, stop, err := print.ListenTCPN(2)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addr)
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, host, port)
	id, _ := svc.OpenTable(context.Background(), "tb1", 2)
	_ = svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	if err := svc.FireCourse(context.Background(), id, 1); err != nil {
		t.Fatal(err)
	}
	select {
	case <-got:
	case <-time.After(3 * time.Second):
		t.Fatal("first ticket missing")
	}
	jobs := svc.ListPrintJobs()
	if len(jobs) == 0 {
		t.Fatal("no jobs")
	}
	same := jobs[len(jobs)-1]
	drv := &print.TCPDriver{Address: addr}
	again, err := svc.printHub.Queue(same.PrinterID).Submit(context.Background(), same.ClientPrintJobID, []byte("dup"), drv)
	if err != nil {
		t.Fatal(err)
	}
	if again.Status != print.StatusDone {
		t.Fatalf("replay status %s", again.Status)
	}
	if err := svc.ReprintKitchen(context.Background(), id); err != nil {
		t.Fatal(err)
	}
	select {
	case buf := <-got:
		if !containsBytes(buf, []byte("T")) {
			t.Fatalf("reprint payload %q", buf)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("reprint missing")
	}
}

func TestKdsShowsFiredLine(t *testing.T) {
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	id, _ := svc.OpenTable(context.Background(), "tb1", 2)
	_ = svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	_ = svc.FireCourse(context.Background(), id, 1)
	rows := svc.ListKds()
	if len(rows) != 1 || rows[0].KitchenStatus != "FIRED" {
		t.Fatalf("kds %#v", rows)
	}
	if err := svc.BumpKds(context.Background(), rows[0].LineID, "IN_PREP"); err != nil {
		t.Fatal(err)
	}
	if err := svc.BumpKds(context.Background(), rows[0].LineID, "DONE"); err != nil {
		t.Fatal(err)
	}
	if err := svc.BumpKds(context.Background(), rows[0].LineID, "SERVED"); err != nil {
		t.Fatal(err)
	}
	if len(svc.ListKds()) != 0 {
		t.Fatal("served line must leave the board")
	}
}

func TestKitchenQueueDrainsWhenPrinterReturns(t *testing.T) {
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, "127.0.0.1", 1)
	id, _ := svc.OpenTable(context.Background(), "tb1", 2)
	_ = svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	if err := svc.FireCourse(context.Background(), id, 1); err != nil {
		t.Fatal(err)
	}
	if svc.Snapshot().KitchenAlert == "" {
		t.Fatal("kitchen down must raise an alert")
	}
	addr, got, stop, err := print.ListenTCP()
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addr)
	svc.policy.Printers[1].Host = host
	svc.policy.Printers[1].Port = port
	svc.drainErrorPrintJobs(context.Background())
	select {
	case buf := <-got:
		if len(buf) == 0 {
			t.Fatal("empty reprint")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("queue must drain in order when the kitchen printer returns")
	}
	if svc.Snapshot().KitchenAlert != "" {
		t.Fatal("alert must clear after the queue drains")
	}
}

func TestServerOwnedKitchenPrintSkipsLocalLAN(t *testing.T) {
	addr, got, stop, err := print.ListenTCP()
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addr)
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, host, port)
	svc.policy.ServerOwnedKitchenPrint = true
	id, _ := svc.OpenTable(context.Background(), "tb1", 2)
	if err := svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1); err != nil {
		t.Fatal(err)
	}
	if err := svc.FireUnsentItems(context.Background(), id); err != nil {
		t.Fatal(err)
	}
	select {
	case <-got:
		t.Fatal("server-owned kitchen print must not open a local TCP kitchen job")
	case <-time.After(200 * time.Millisecond):
	}
	id2, _ := svc.OpenTable(context.Background(), "tb2", 2)
	_ = svc.AddLine(context.Background(), id2, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	if err := svc.FireCourse(context.Background(), id2, 1); err != nil {
		t.Fatal(err)
	}
	select {
	case <-got:
		t.Fatal("FireCourse must also skip local print when server-owned")
	case <-time.After(200 * time.Millisecond):
	}
}

func TestNoLocalPrinterStillPrintsKitchen(t *testing.T) {
	addr, got, stop, err := print.ListenTCP()
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	host, port := splitAddr(t, addr)
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	kitchenPolicy(svc, host, port)
	svc.localPrinter = ""
	id, _ := svc.OpenTable(context.Background(), "tb1", 2)
	_ = svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	if err := svc.FireCourse(context.Background(), id, 1); err != nil {
		t.Fatal(err)
	}
	select {
	case buf := <-got:
		if len(buf) == 0 {
			t.Fatal("empty")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("kitchen must print without a local USB printer")
	}
	if _, err := svc.PrintPrecheck(context.Background(), id, "", false); err == nil || err.Error() != "printer_unbound" {
		t.Fatalf("adisyon still needs the unbound dialog, got %v", err)
	}
}

func splitAddr(t *testing.T, addr string) (string, int) {
	t.Helper()
	host, portStr, ok := cutAddr(addr)
	if !ok {
		t.Fatalf("addr %s", addr)
	}
	port := 0
	for _, c := range portStr {
		port = port*10 + int(c-'0')
	}
	return host, port
}

func cutAddr(addr string) (string, string, bool) {
	for i := len(addr) - 1; i >= 0; i-- {
		if addr[i] == ':' {
			return addr[:i], addr[i+1:], true
		}
	}
	return "", "", false
}

func containsBytes(b, part []byte) bool {
	return len(b) >= len(part) && (string(b) == string(part) || indexOf(b, part) >= 0)
}

func indexOf(b, part []byte) int {
	for i := 0; i+len(part) <= len(b); i++ {
		ok := true
		for j := range part {
			if b[i+j] != part[j] {
				ok = false
				break
			}
		}
		if ok {
			return i
		}
	}
	return -1
}
