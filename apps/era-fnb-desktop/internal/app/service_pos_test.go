package app

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"era/desktop-shell/print"
	"era/fnb-desktop/internal/config"
	"era/fnb-desktop/internal/pos"
)

func openFloorService(t *testing.T, spool print.Spooler) *Service {
	t.Helper()
	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	if err := config.Save(settingsPath, config.Default()); err != nil {
		t.Fatal(err)
	}
	svc, err := Open(Options{Root: root, Settings: settingsPath, Spool: spool, NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.Close)
	raw := `{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":4},{"id":"tb2","hallId":"h1","code":"T2","name":"T2","seats":2}],"categories":[{"id":"c1","name":"Food","items":[{"id":"i1","name":"Soup","plu":"S1","priceAzn":5,"modifierGroups":[{"id":"g1","name":"Size","minSelect":1,"maxSelect":1,"required":true,"modifiers":[{"id":"m1","name":"Large","priceDeltaAzn":1}]}]}]}]}`
	cat, floor, err := pos.LoadCatalog(raw)
	if err != nil {
		t.Fatal(err)
	}
	svc.catalog = cat
	svc.floor = floor
	svc.offline = true
	svc.permissions = []string{"api:tickets.open", "api:tickets.void", "api:tickets.discount", "api:tickets.move"}
	return svc
}

func TestOfflineTicketOutboxOrder(t *testing.T) {
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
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
	pending, err := svc.out.Pending(svc.now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if len(pending) != 3 {
		t.Fatalf("pending %d", len(pending))
	}
	if pending[0].Kind != "ticket.open" || pending[1].Kind != "ticket.addLine" || pending[2].Kind != "ticket.fireCourse" {
		t.Fatalf("order %#v", pending)
	}
	ids := map[string]int{}
	for _, item := range pending {
		ids[item.ClientOpID]++
		if ids[item.ClientOpID] != 1 {
			t.Fatal("duplicate clientOpId")
		}
	}
}

func TestPrecheckPrintRules(t *testing.T) {
	spool := &print.FakeSpooler{Printers: []string{"Adisyon"}}
	svc := openFloorService(t, spool)
	id, err := svc.OpenTable(context.Background(), "tb1", 2)
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.PrintPrecheck(context.Background(), id, "", false); err == nil || err.Error() != "printer_unbound" {
		t.Fatalf("unbound %v", err)
	}
	svc.BindLocalPrinter("Adisyon", 80)
	job, err := svc.PrintPrecheck(context.Background(), id, "", false)
	if err != nil || job.Status != "DONE" {
		t.Fatalf("print %+v %v", job, err)
	}
	again, err := svc.printQ.Submit(context.Background(), job.ClientPrintJobID, []byte("nope"), &print.SpoolerDriver{Spool: spool, Name: "Adisyon"})
	if err != nil || again.Status != "DONE" {
		t.Fatal(err)
	}
	if len(spool.Writes["Adisyon"]) != 1 {
		t.Fatalf("writes %d", len(spool.Writes["Adisyon"]))
	}
	reprint, err := svc.PrintPrecheck(context.Background(), id, "", true)
	if err != nil || reprint.ClientPrintJobID == job.ClientPrintJobID {
		t.Fatalf("reprint %+v %v", reprint, err)
	}
	if len(spool.Writes["Adisyon"]) != 2 {
		t.Fatal("reprint missing")
	}
	raw := string(spool.Writes["Adisyon"][1])
	if !containsBitmap(raw) {
		t.Fatalf("TƏKRAR encoding missing: %q", raw)
	}
}

func TestUsbUnplugIsUnknown(t *testing.T) {
	spool := &print.FakeSpooler{Printers: []string{"Adisyon"}, FailWith: print.ErrUnknown}
	svc := openFloorService(t, spool)
	id, _ := svc.OpenTable(context.Background(), "tb1", 1)
	_ = svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1)
	svc.BindLocalPrinter("Adisyon", 58)
	job, err := svc.PrintPrecheck(context.Background(), id, "", false)
	if !errors.Is(err, print.ErrUnknown) || job.Status != "UNKNOWN" {
		t.Fatalf("%+v %v", job, err)
	}
	if len(svc.ListPrintJobs()) != 1 || svc.ListPrintJobs()[0].Status != "UNKNOWN" {
		t.Fatal("job lost")
	}
}

func TestUnknownPrintSurvivesRestart(t *testing.T) {
	root := t.TempDir()
	settingsPath := filepath.Join(root, "settings.yaml")
	if err := config.Save(settingsPath, config.Default()); err != nil {
		t.Fatal(err)
	}
	spool := &print.FakeSpooler{Printers: []string{"Adisyon"}, FailWith: print.ErrUnknown}
	svc, err := Open(Options{Root: root, Settings: settingsPath, Spool: spool, NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	raw := `{"halls":[{"id":"h1","name":"Main"}],"tables":[{"id":"tb1","hallId":"h1","code":"T1","name":"T1","seats":4}],"categories":[{"id":"c1","name":"Food","items":[{"id":"i1","name":"Soup","plu":"S1","priceAzn":5,"modifierGroups":[{"id":"g1","name":"Size","minSelect":1,"maxSelect":1,"required":true,"modifiers":[{"id":"m1","name":"Large","priceDeltaAzn":1}]}]}]}]}`
	cat, floor, err := pos.LoadCatalog(raw)
	if err != nil {
		t.Fatal(err)
	}
	svc.catalog = cat
	svc.floor = floor
	svc.offline = true
	svc.permissions = []string{"api:tickets.open"}
	id, err := svc.OpenTable(context.Background(), "tb1", 1)
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.AddLine(context.Background(), id, "S1", 1, 0, `[{"modifierId":"m1","name":"Large","priceDeltaAzn":1,"qty":1}]`, "", 1, 1); err != nil {
		t.Fatal(err)
	}
	svc.BindLocalPrinter("Adisyon", 80)
	if _, err := svc.PrintPrecheck(context.Background(), id, "", false); !errors.Is(err, print.ErrUnknown) {
		t.Fatalf("print %v", err)
	}
	svc.Close()
	again, err := Open(Options{Root: root, Settings: settingsPath, Spool: spool, NoBackground: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(again.Close)
	jobs := again.ListPrintJobs()
	if len(jobs) != 1 || jobs[0].Status != "UNKNOWN" {
		t.Fatalf("jobs %#v", jobs)
	}
	if !again.Snapshot().PrintUnknown {
		t.Fatal("statusbar lost UNKNOWN")
	}
}

func TestTableConflictIsRecorded(t *testing.T) {
	svc := openFloorService(t, &print.FakeSpooler{Printers: []string{"Adisyon"}})
	pos.RecordConflict(&svc.floor, "tb1", `{"ticket":"local"}`, `{"code":"TABLE_CONFLICT"}`, "op-1")
	got := svc.GetFloor()
	if len(got.Conflicts) != 1 || got.Conflicts[0].TableID != "tb1" {
		t.Fatalf("conflicts %#v", got.Conflicts)
	}
}

func containsBitmap(raw string) bool {
	return len(raw) > 0 && (stringIndex(raw, "\x1dv0") >= 0 || stringIndex(raw, "TƏKRAR") >= 0)
}

func stringIndex(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
